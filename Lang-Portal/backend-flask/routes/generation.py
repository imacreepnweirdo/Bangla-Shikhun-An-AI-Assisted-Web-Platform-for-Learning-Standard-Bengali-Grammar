from __future__ import annotations

import json
from datetime import datetime, timezone
from typing import Any, Dict, Iterable, List, Optional

from flask import jsonify, request
from flask_cors import cross_origin

from lib.auth import admin_required
from lib.generative_client import generate_text_via_client
from lib.pipeline.validator import validate_practice_item, ValidationResult
from lib.pipeline.dedup import build_topic_duplicate_index, detect_duplicate
from lib.pipeline.difficulty import analyze_difficulty
from rag import GrammarDocument


ITEM_TYPE_MAP = {
    "mcq": "mcq",
    "fill": "fill",
    "error": "error",
    "tf": "tf",
    "tapword": "tapword",
}


def _load_topic_context(cursor, topic_id: int, max_docs: int = 4) -> list[GrammarDocument]:
    cursor.execute('SELECT title FROM grammar_topics WHERE id = ?', (topic_id,))
    topic_row = cursor.fetchone()
    topic_title = topic_row['title'] if topic_row else 'Grammar'

    cursor.execute('''
        SELECT question, payload_json FROM practice_items
        WHERE topic_id = ? AND status = 'published'
        ORDER BY published_at DESC LIMIT ?
    ''', (topic_id, max_docs))
    docs: list[GrammarDocument] = []
    for i, row in enumerate(cursor.fetchall()):
        text = str(row['question'] or '') + ' ' + str(row['payload_json'] or '')
        docs.append(GrammarDocument(
            doc_id=f"published_{i}",
            text=text,
            topic=topic_title,
            source="published",
        ))
    return docs


def _load_lesson_context(cursor, lesson_id: int, max_docs: int = 6) -> list[GrammarDocument]:
    """Context for lesson-targeted generation: the lesson's own reading sections
    plus its already-published practice items, so Gemini produces *additional*
    practice for that existing lesson rather than new curriculum."""
    cursor.execute('SELECT title FROM lessons WHERE id = ?', (lesson_id,))
    lesson_row = cursor.fetchone()
    lesson_title = lesson_row['title'] if lesson_row else 'Lesson'

    docs: list[GrammarDocument] = []
    cursor.execute('''
        SELECT section_type, title, body, items_json
        FROM lesson_sections WHERE lesson_id = ? ORDER BY sort_order LIMIT ?
    ''', (lesson_id, max_docs))
    for i, row in enumerate(cursor.fetchall()):
        parts = [str(row['title'] or ''), str(row['body'] or ''), str(row['items_json'] or '')]
        text = ' '.join(p for p in parts if p).strip()
        if not text:
            continue
        docs.append(GrammarDocument(
            doc_id=f"lesson_section_{i}",
            text=text,
            topic=lesson_title,
            source="lesson_section",
        ))

    cursor.execute('''
        SELECT question, payload_json FROM practice_items
        WHERE lesson_id = ? AND status = 'published'
        ORDER BY published_at DESC LIMIT ?
    ''', (lesson_id, max_docs))
    for i, row in enumerate(cursor.fetchall()):
        text = str(row['question'] or '') + ' ' + str(row['payload_json'] or '')
        docs.append(GrammarDocument(
            doc_id=f"lesson_published_{i}",
            text=text,
            topic=lesson_title,
            source="published",
        ))
    return docs


def _build_generation_prompt(
    topic_title: str,
    exercise_type: str,
    level: int,
    context_docs: list[GrammarDocument],
    lesson_title: Optional[str] = None,
) -> str:
    # Use the existing lesson/topic context and ask Gemini to stay within that topic.
    context_lines = [f"- {doc.text}" for doc in context_docs]
    context_block = "\n".join(context_lines)

    type_instructions = {
        "mcq": (
            "একটি বাংলা ব্যাকরণিক বহুনির্বাচনী প্রশ্ন (MCQ) তৈরি করো। "
            "প্রশ্নটি শুধু বাংলায় লিখবে। চারটি অপশন (ক, খ, গ, ঘ) দেবে। "
            "সঠিক অপশনটি 0-ভিত্তিক ইনডেক্সে দাও।"
        ),
        "fill": (
            "একটি বাংলা শূন্যস্থান পূরণের প্রশ্ন তৈরি করো। "
            "বাক্যে একটি গুরুত্বপূর্ণ শব্দ ___ দিয়ে চিহ্নিত করো। "
            "সঠিক উত্তর এবং ব্যাখ্যা দাও।"
        ),
        "error": (
            "একটি ব্যাকরণগত ভুল যুক্ত বাংলা বাক্য তৈরি করো। "
            "শিক্ষার্থীকে ভুল খুঁজে ধরতে বলো এবং সংশোধনসহ ব্যাখ্যা দাও।"
        ),
        "tf": (
            "একটি বাংলা সত্য/মিথ্যা উক্তি তৈরি করো। "
            "সঠিক উত্তর এবং ব্যাখ্যা দাও।"
        ),
        "tapword": (
            "একটি বাংলা বাক্য তৈরি করো যার কিছু শব্দ ফাঁকা থাকবে। "
            "শিক্ষার্থীকে সঠিক শব্দ পূরণ করতে বলো।"
        ),
    }
    exercise_inst = type_instructions.get(exercise_type, type_instructions["mcq"])

    lesson_line = ""
    if lesson_title:
        lesson_line = (
            f"পাঠ: {lesson_title}\n"
            "এটি একটি বিদ্যমান পাঠের জন্য *অতিরিক্ত অনুশীলন* — "
            "নতুন পাঠ, টপিক বা কারিকুলাম তৈরি কোরো না; শুধু উপরের পাঠের বিষয়বস্তুর মধ্যে থাকো।\n"
        )

    return (
        "তুমি একজন বাংলা ব্যাকরণ শিক্ষক। নিম্নলিখিত প্রসঙ্গ দেখে একটি অনুশীলনী প্রশ্ন তৈরি করো।\n\n"
        f"প্রসঙ্গ: {topic_title}\n"
        f"{lesson_line}"
        "প্রাসঙ্গিক বিষয়বস্তু:\n"
        f"{context_block or 'কোনও প্রাসঙ্গিক প্রকাশিত প্রশ্ন পাওয়া যায়নি।'}\n\n"
        f"স্তর: {level}\n"
        f"ধরন: {exercise_type}\n"
        f"{exercise_inst}\n\n"
        "পৃথক JSON আউটপুট দাও এই ফরম্যাটে (শুধু JSON, কোনো মার্কডাউন নয়):\n"
        "{\n"
        '  "item_type": "' + exercise_type + '",\n'
        '  "question": "...",\n'
        '  "payload": { ... },\n'
        '  "level": ' + str(level) + ',\n'
        '  "topic": "' + topic_title + '"\n'
        "}\n"
        "যদি বাংলা না হয়, তা পাঠ্যটি প্রত্যাখ্যান করবে।"
    )


def _parse_gemini_response(raw: str) -> dict[str, Any]:
    text = raw.strip()
    if text.startswith("```"):
        text = text.strip("`\n")
    try:
        return json.loads(text)
    except Exception:
        return {}


def _normalize_text(value: Any) -> str:
    if value is None:
        return ""
    return str(value).strip()


def _serialize_payload(item_type: str, parsed: dict[str, Any]) -> dict[str, Any]:
    payload = parsed.get("payload") or {}
    if item_type == "mcq":
        return {
            "opts": payload.get("opts", []),
            "correct": payload.get("correct"),
            "explanation": payload.get("explanation"),
        }
    if item_type == "fill":
        return {"answer": payload.get("answer"), "hint": payload.get("hint")}
    if item_type == "error":
        return {
            "errorWord": payload.get("errorWord"),
            "correctWord": payload.get("correctWord"),
            "explanation": payload.get("explanation"),
        }
    if item_type == "tf":
        return {"isTrue": bool(payload.get("isTrue")), "explanation": payload.get("explanation")}
    if item_type == "tapword":
        return {"blanks": payload.get("blanks", []), "answer": payload.get("answer")}
    return payload


def load(app):
    @app.route('/api/generate/practice', methods=['POST'])
    @cross_origin()
    @admin_required
    def generate_practice():
        """Generate additional practice items for existing curriculum.

        AI SCOPE INVARIANT (Phase 8): this endpoint must only ever write to
        `generation_batches` and `practice_items` (reviews later add
        `content_reviews`). It must never insert into `lessons`,
        `lesson_sections`, `grammar_topics`, or `units` — the curriculum is
        human-authored. Enforced by tests/test_phase8_authoring.py.
        """
        try:
            payload = request.get_json(silent=True) or {}
            topic_id = payload.get('topic_id')
            lesson_id = payload.get('lesson_id')
            item_type = payload.get('item_type')
            count = min(int(payload.get('count', 1)), 10)
            track_id = payload.get('track_id')
            unit_id = payload.get('unit_id')
            model = payload.get('model') or app.config.get('GEMINI_MODEL')

            if not (topic_id or lesson_id) or not item_type:
                return jsonify({'error': 'lesson_id (or topic_id) and item_type are required'}), 400
            if item_type not in ITEM_TYPE_MAP:
                return jsonify({'error': 'unsupported item_type'}), 400

            cursor = app.db.cursor()

            lesson_title = None
            lesson_level = None
            if lesson_id:
                # Phase 8: a lesson is the primary generation target — the topic is
                # derived from it, and Gemini only produces additional practice for
                # that existing lesson (never new curriculum).
                cursor.execute('SELECT id, topic_id, title, level FROM lessons WHERE id = ?', (lesson_id,))
                lesson_row = cursor.fetchone()
                if not lesson_row:
                    return jsonify({'error': 'lesson not found'}), 404
                topic_id = lesson_row['topic_id']
                lesson_title = lesson_row['title']
                lesson_level = lesson_row['level']

            level_raw = payload.get('level')
            level = int(level_raw) if level_raw is not None else int(lesson_level or 1)

            cursor.execute('SELECT key, title FROM grammar_topics WHERE id = ?', (topic_id,))
            topic_row = cursor.fetchone()
            if not topic_row:
                return jsonify({'error': 'topic not found'}), 404

            topic_title = topic_row['title']
            if lesson_id:
                context_docs = _load_lesson_context(cursor, lesson_id)
                if not context_docs:
                    context_docs = _load_topic_context(cursor, topic_id)
            else:
                context_docs = _load_topic_context(cursor, topic_id)
            prompt = _build_generation_prompt(topic_title, item_type, level, context_docs, lesson_title)

            try:
                raw_response = generate_text_via_client(
                    api_key=app.config.get('GEMINI_API_KEY'),
                    model=model,
                    prompt=prompt,
                    temperature=0.2,
                    max_output_tokens=512,
                )
            except Exception as exc:
                return jsonify({
                    'status': 'unavailable',
                    'reason': 'gemini_unavailable',
                    'error': str(exc),
                }), 200

            cursor.execute('''
                INSERT INTO generation_batches
                    (requested_by, track_id, unit_id, topic_id, lesson_id, item_type, target_level,
                     target_count, model, prompt, raw_response, status, counts_json)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'running', ?)
            ''', (
                request.current_user['id'], track_id, unit_id, topic_id, lesson_id, item_type,
                level, count, model, prompt, raw_response, json.dumps({
                    'generated': 0,
                    'valid': 0,
                    'duplicate': 0,
                    'pending_review': 0,
                    'published': 0,
                    'rejected': 0,
                }),
            ))
            batch_id = cursor.lastrowid

            parsed = _parse_gemini_response(raw_response)
            if isinstance(parsed, list):
                candidates = parsed
            elif isinstance(parsed, dict):
                candidates = parsed.get('items') or parsed.get('exercises') or []
            else:
                candidates = []
            if not isinstance(candidates, list):
                candidates = [candidates]

            existing_texts = []
            cursor.execute('''
                SELECT question FROM practice_items
                WHERE topic_id = ? AND status = 'published'
            ''', (topic_id,))
            existing_texts = [row['question'] for row in cursor.fetchall() if row['question']]
            duplicate_index = build_topic_duplicate_index(existing_texts, [str(c.get('question') or '') for c in candidates])

            counts = {'generated': 0, 'valid': 0, 'duplicate': 0, 'pending_review': 0, 'published': 0, 'rejected': 0}
            items_processed: List[Dict[str, Any]] = []

            for candidate in candidates[:count]:
                counts['generated'] += 1
                raw_question = _normalize_text(candidate.get('question'))
                item_payload = _serialize_payload(item_type, candidate)
                validation = validate_practice_item(item_type, raw_question, item_payload, level)
                status = 'pending_review' if validation.valid else 'rejected'
                if validation.valid:
                    counts['valid'] += 1
                else:
                    counts['rejected'] += 1

                duplicate_of = detect_duplicate(duplicate_index, raw_question)
                if duplicate_of is not None:
                    status = 'rejected'
                    counts['duplicate'] += 1
                    validation.add_note('Duplicate of existing published item.')

                difficulty_info = analyze_difficulty(raw_question, item_payload, level)

                cursor.execute('''
                    INSERT INTO practice_items
                      (item_type, topic_id, lesson_id, level, question, payload_json,
                       source, status, difficulty, duplicate_of, validation_notes,
                       generation_batch_id, created_at)
                    VALUES (?, ?, ?, ?, ?, ?, 'ai_generated', ?, ?, ?, ?, ?, ?)
                ''', (
                    item_type,
                    topic_id,
                    lesson_id,
                    difficulty_info['level'],
                    raw_question,
                    json.dumps(item_payload, ensure_ascii=False),
                    status,
                    difficulty_info['difficulty'],
                    duplicate_of,
                    json.dumps(validation.notes, ensure_ascii=False),
                    batch_id,
                    datetime.now(timezone.utc).isoformat(),
                ))

                if status == 'pending_review':
                    counts['pending_review'] += 1
                items_processed.append({
                    'question': raw_question,
                    'status': status,
                    'validation_notes': validation.notes,
                    'duplicate_of': duplicate_of,
                    'difficulty': difficulty_info['difficulty'],
                    'level': difficulty_info['level'],
                })

            cursor.execute('''
                UPDATE generation_batches
                SET status = 'completed', completed_at = ?, counts_json = ?
                WHERE id = ?
            ''', (datetime.now(timezone.utc).isoformat(), json.dumps(counts), batch_id))
            app.db.commit()

            return jsonify({
                'batch_id': batch_id,
                'status': 'completed',
                'counts': counts,
                'items': items_processed,
            })
        except Exception as exc:
            return jsonify({'error': str(exc)}), 500
