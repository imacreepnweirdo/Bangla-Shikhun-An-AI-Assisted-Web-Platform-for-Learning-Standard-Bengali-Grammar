"""
learning.py — Routes for Grammar Quiz, Vocabulary Flashcards,
Sentence Construction, Pronunciation Guide, and Progress Tracking.
"""
from __future__ import annotations

import json
import logging
import random
from datetime import datetime, date

from flask import jsonify, request, current_app
from flask_cors import cross_origin

logger = logging.getLogger(__name__)

# ── DB migration helpers ──────────────────────────────────────────────────────

def _ensure_tables(app):
    """Create new tables if they don't exist yet (idempotent)."""
    cursor = app.db.cursor()
    cursor.executescript("""
        CREATE TABLE IF NOT EXISTS quiz_scores (
            id          INTEGER PRIMARY KEY AUTOINCREMENT,
            topic       TEXT    NOT NULL,
            score       INTEGER NOT NULL,
            total       INTEGER NOT NULL,
            created_at  TEXT    NOT NULL DEFAULT (datetime('now'))
        );

        CREATE TABLE IF NOT EXISTS study_streaks (
            id          INTEGER PRIMARY KEY AUTOINCREMENT,
            activity    TEXT    NOT NULL DEFAULT 'general',
            streak_date TEXT    NOT NULL,
            created_at  TEXT    NOT NULL DEFAULT (datetime('now')),
            UNIQUE(activity, streak_date)
        );
    """)
    app.db.commit()


# ── Quiz helpers ──────────────────────────────────────────────────────────────

def _load_grammar_chunks(app, topic: str | None, n: int = 5) -> list[dict]:
    """Pull n random grammar entries from the seed JSON for quiz generation."""
    import os, pathlib

    # Try to locate grammar_dataset_corrected.json
    candidates = [
        os.environ.get("GRAMMAR_JSON_PATH", ""),
        str(pathlib.Path(__file__).resolve().parent.parent.parent
            / "Bangla_Grammar_dataset" / "grammar_dataset_corrected.json"),
        str(pathlib.Path(__file__).resolve().parent / "seed" / "grammar_dataset_corrected.json"),
    ]
    data: list[dict] = []
    for path in candidates:
        if path and os.path.exists(path):
            try:
                with open(path, encoding="utf-8") as fh:
                    raw = json.load(fh)
                data = raw if isinstance(raw, list) else raw.get("data", [])
                break
            except Exception:
                continue

    if not data:
        return []

    if topic:
        filtered = [d for d in data if topic.lower() in str(d).lower()]
        data = filtered if filtered else data

    random.shuffle(data)
    return data[:n]


def _call_gemini(app, prompt: str) -> str:
    """Call Gemini directly via google-genai SDK (avoids import ambiguity)."""
    from google import genai
    from google.genai import types as genai_types

    # Prefer current_app inside a request context; fall back to the app closure
    try:
        cfg = current_app.config
    except RuntimeError:
        cfg = app.config

    api_key = cfg.get("GEMINI_API_KEY", "")
    if not api_key:
        raise RuntimeError("Gemini API key is not configured. Add it in Settings.")

    model   = cfg.get("GEMINI_MODEL") or "gemini-2.5-flash"
    max_tok = int(cfg.get("GEMINI_MAX_OUTPUT_TOKENS") or 2048)

    client   = genai.Client(api_key=api_key)
    response = client.models.generate_content(
        model=model,
        contents=prompt,
        config=genai_types.GenerateContentConfig(
            temperature=0.4,
            max_output_tokens=max_tok,
        ),
    )

    # Extract text — handles Gemini 2.5 thinking-model responses
    if getattr(response, "text", None):
        return str(response.text)
    for candidate in getattr(response, "candidates", []):
        content = getattr(candidate, "content", None)
        if not content:
            continue
        for part in getattr(content, "parts", []):
            if not getattr(part, "thought", False):
                text = getattr(part, "text", None)
                if text:
                    return str(text)

    raise RuntimeError("Gemini returned an empty response. Check token limits.")


# ─────────────────────────────────────────────────────────────────────────────

def load(app):
    with app.app_context():
        _ensure_tables(app)

    # ── 1. Grammar Quiz ───────────────────────────────────────────────────────

    @app.route("/api/quiz/generate", methods=["GET"])
    @cross_origin()
    def quiz_generate():
        """Generate 5 MCQ questions from the grammar corpus via Gemini."""
        topic = request.args.get("topic", "").strip() or None
        count = min(int(request.args.get("count", 5)), 10)

        chunks = _load_grammar_chunks(app, topic, n=count * 2)

        if not chunks:
            # Fallback: hard-coded Bengali grammar questions
            fallback = [
                {
                    "question": "বাংলা ভাষায় 'সন্ধি' বলতে কী বোঝায়?",
                    "options": ["দুটি শব্দের মিলন", "দুটি ধ্বনির মিলন", "দুটি বাক্যের মিলন", "দুটি অক্ষরের মিলন"],
                    "answer": 1,
                    "explanation": "সন্ধি হল দুটি সন্নিহিত ধ্বনির মিলন বা সংযোগ।"
                },
                {
                    "question": "কারক কত প্রকার?",
                    "options": ["৪ প্রকার", "৫ প্রকার", "৬ প্রকার", "৭ প্রকার"],
                    "answer": 2,
                    "explanation": "বাংলা ব্যাকরণে কারক ৬ প্রকার: কর্তা, কর্ম, করণ, সম্প্রদান, অপাদান ও অধিকরণ।"
                },
                {
                    "question": "সমাস কত প্রকার?",
                    "options": ["৪ প্রকার", "৫ প্রকার", "৬ প্রকার", "৮ প্রকার"],
                    "answer": 2,
                    "explanation": "সমাস ৬ প্রকার: দ্বন্দ্ব, কর্মধারয়, তৎপুরুষ, বহুব্রীহি, দ্বিগু ও অব্যয়ীভাব।"
                },
                {
                    "question": "'রাজপুত্র' শব্দটি কোন সমাসের উদাহরণ?",
                    "options": ["দ্বন্দ্ব সমাস", "কর্মধারয় সমাস", "তৎপুরুষ সমাস", "বহুব্রীহি সমাস"],
                    "answer": 2,
                    "explanation": "'রাজপুত্র' = রাজার পুত্র — এটি তৎপুরুষ সমাসের উদাহরণ।"
                },
                {
                    "question": "ক্রিয়ার কাল কত প্রকার?",
                    "options": ["২ প্রকার", "৩ প্রকার", "৪ প্রকার", "৫ প্রকার"],
                    "answer": 1,
                    "explanation": "ক্রিয়ার কাল তিন প্রকার: বর্তমান, অতীত ও ভবিষ্যৎ।"
                },
            ]
            return jsonify({"questions": fallback[:count], "source": "fallback"})

        # Ask Gemini to produce MCQs in JSON
        context_text = "\n\n".join(
            str(c.get("question", "")) + "\n" + str(c.get("answer", ""))
            if isinstance(c, dict) else str(c)
            for c in chunks
        )

        prompt = f"""You are a Bengali grammar quiz generator.
Using the grammar content below, create exactly {count} multiple-choice questions.

GRAMMAR CONTENT:
{context_text}

Respond ONLY with valid JSON (no markdown fences) in this exact format:
{{
  "questions": [
    {{
      "question": "প্রশ্নের বাংলা পাঠ",
      "options": ["বিকল্প ক", "বিকল্প খ", "বিকল্প গ", "বিকল্প ঘ"],
      "answer": 0,
      "explanation": "সঠিক উত্তরের ব্যাখ্যা"
    }}
  ]
}}

Rules:
- Write questions and options in Bengali
- "answer" is the 0-based index of the correct option
- Each question must have exactly 4 options
- Explanations should be educational and in Bengali
- Cover different topics from the content
"""
        try:
            raw = _call_gemini(app, prompt)
            # Strip any accidental markdown fences
            raw = raw.strip().lstrip("```json").lstrip("```").rstrip("```").strip()
            parsed = json.loads(raw)
            questions = parsed.get("questions", [])[:count]
            return jsonify({"questions": questions, "source": "gemini"})
        except Exception as exc:
            logger.exception("Quiz generation failed: %s", exc)
            return jsonify({"error": f"Quiz generation failed: {exc}"}), 500

    @app.route("/api/quiz/score", methods=["POST"])
    @cross_origin()
    def quiz_save_score():
        data = request.get_json(silent=True) or {}
        topic = data.get("topic", "general")
        score = int(data.get("score", 0))
        total = int(data.get("total", 0))

        cursor = app.db.cursor()
        cursor.execute(
            "INSERT INTO quiz_scores (topic, score, total) VALUES (?, ?, ?)",
            (topic, score, total)
        )
        app.db.commit()

        # Also record streak for today
        today = date.today().isoformat()
        try:
            cursor.execute(
                "INSERT OR IGNORE INTO study_streaks (activity, streak_date) VALUES (?, ?)",
                ("quiz", today)
            )
            app.db.commit()
        except Exception:
            pass

        return jsonify({"saved": True})

    # ── 2. Vocabulary Flashcards ──────────────────────────────────────────────

    @app.route("/api/flashcards", methods=["GET"])
    @cross_origin()
    def get_flashcards():
        """Return words for spaced-repetition flashcard review."""
        group_id = request.args.get("group_id")
        limit    = min(int(request.args.get("limit", 20)), 50)

        cursor = app.db.cursor()

        # Prefer least-recently-reviewed words (or never reviewed).
        # Use CASE instead of NULLS FIRST for SQLite < 3.30 compatibility.
        if group_id:
            cursor.execute("""
                SELECT w.id, w.bangla, w.banglish, w.english, w.parts,
                       MAX(wri.created_at) as last_reviewed,
                       COUNT(wri.id) as review_count,
                       COALESCE(SUM(CASE WHEN wri.correct=1 THEN 1 ELSE 0 END)*1.0/NULLIF(COUNT(wri.id),0), 0) as accuracy
                FROM words w
                JOIN word_groups wg ON w.id = wg.word_id
                LEFT JOIN word_review_items wri ON w.id = wri.word_id
                WHERE wg.group_id = ?
                GROUP BY w.id
                ORDER BY CASE WHEN MAX(wri.created_at) IS NULL THEN 0 ELSE 1 END ASC,
                         MAX(wri.created_at) ASC,
                         review_count ASC
                LIMIT ?
            """, (group_id, limit))
        else:
            cursor.execute("""
                SELECT w.id, w.bangla, w.banglish, w.english, w.parts,
                       MAX(wri.created_at) as last_reviewed,
                       COUNT(wri.id) as review_count,
                       COALESCE(SUM(CASE WHEN wri.correct=1 THEN 1 ELSE 0 END)*1.0/NULLIF(COUNT(wri.id),0), 0) as accuracy
                FROM words w
                LEFT JOIN word_review_items wri ON w.id = wri.word_id
                GROUP BY w.id
                ORDER BY CASE WHEN MAX(wri.created_at) IS NULL THEN 0 ELSE 1 END ASC,
                         MAX(wri.created_at) ASC,
                         review_count ASC
                LIMIT ?
            """, (limit,))

        rows = cursor.fetchall()

        # Also fetch available groups for the filter dropdown
        cursor.execute("SELECT id, name FROM groups ORDER BY name")
        groups = [{"id": r["id"], "name": r["name"]} for r in cursor.fetchall()]

        cards = []
        for r in rows:
            parts = {}
            try:
                parts = json.loads(r["parts"]) if r["parts"] else {}
            except Exception:
                pass
            cards.append({
                "id":            r["id"],
                "bangla":        r["bangla"],
                "english":       r["english"],
                "parts":         parts,
                "last_reviewed": r["last_reviewed"],
                "review_count":  r["review_count"],
                "accuracy":      round((r["accuracy"] or 0) * 100),
            })

        return jsonify({"cards": cards, "groups": groups})

    @app.route("/api/flashcards/review", methods=["POST"])
    @cross_origin()
    def flashcard_review():
        """Record a flashcard review result (correct/incorrect)."""
        data       = request.get_json(silent=True) or {}
        word_id    = data.get("word_id")
        correct    = bool(data.get("correct", False))

        if not word_id:
            return jsonify({"error": "word_id required"}), 400

        cursor = app.db.cursor()

        # Create a lightweight "flashcard" study session if needed
        cursor.execute("""
            SELECT id FROM study_activities WHERE name='Flashcards' LIMIT 1
        """)
        activity = cursor.fetchone()
        if not activity:
            cursor.execute("""
                INSERT INTO study_activities (name, url, description)
                VALUES ('Flashcards', '/flashcards', 'Spaced-repetition vocabulary flashcards')
            """)
            app.db.commit()
            activity_id = cursor.lastrowid
        else:
            activity_id = activity["id"]

        # Get word's group
        cursor.execute("SELECT group_id FROM word_groups WHERE word_id=? LIMIT 1", (word_id,))
        wg = cursor.fetchone()
        group_id = wg["group_id"] if wg else 1

        # Reuse today's flashcard session or create one
        today = date.today().isoformat()
        cursor.execute("""
            SELECT id FROM study_sessions
            WHERE study_activity_id=? AND group_id=? AND date(created_at)=?
            LIMIT 1
        """, (activity_id, group_id, today))
        session = cursor.fetchone()

        if not session:
            cursor.execute("""
                INSERT INTO study_sessions (study_activity_id, group_id)
                VALUES (?, ?)
            """, (activity_id, group_id))
            app.db.commit()
            session_id = cursor.lastrowid
        else:
            session_id = session["id"]

        cursor.execute("""
            INSERT INTO word_review_items (study_session_id, word_id, correct)
            VALUES (?, ?, ?)
        """, (session_id, word_id, 1 if correct else 0))
        app.db.commit()

        # Update streak
        try:
            cursor.execute(
                "INSERT OR IGNORE INTO study_streaks (activity, streak_date) VALUES (?, ?)",
                ("flashcard", today)
            )
            app.db.commit()
        except Exception:
            pass

        return jsonify({"saved": True})

    # ── 3. Sentence Construction ──────────────────────────────────────────────

    @app.route("/api/sentence-check", methods=["POST"])
    @cross_origin()
    def sentence_check():
        """Use Gemini to check a Bengali sentence for grammar errors."""
        data     = request.get_json(silent=True) or {}
        sentence = (data.get("sentence") or "").strip()

        if not sentence:
            return jsonify({"error": "sentence required"}), 400

        prompt = f"""You are an expert Bengali grammar teacher.

The student has written this Bengali sentence:
"{sentence}"

Evaluate it carefully. Respond ONLY with valid JSON (no markdown fences):
{{
  "is_correct": true or false,
  "score": <integer 0-100>,
  "corrected": "<corrected sentence in Bengali, or same if already correct>",
  "errors": [
    {{"type": "error type in Bengali (e.g. বানান, ব্যাকরণ, যতিচিহ্ন)", "detail": "explanation in Bengali", "suggestion": "suggestion in Bengali"}}
  ],
  "praise": "<one encouraging sentence in Bengali>",
  "tip": "<one Bengali grammar tip relevant to this sentence>"
}}

If the sentence is correct, "errors" should be an empty array and "is_correct" should be true.
Be encouraging and educational. The score reflects overall quality (100 = perfect).
"""
        try:
            raw = _call_gemini(app, prompt)
            raw = raw.strip().lstrip("```json").lstrip("```").rstrip("```").strip()
            result = json.loads(raw)
            return jsonify(result)
        except Exception as exc:
            logger.exception("Sentence check failed: %s", exc)
            return jsonify({"error": f"Analysis failed: {exc}"}), 500

    # ── 4. Pronunciation Guide ────────────────────────────────────────────────

    @app.route("/api/pronunciation/<int:word_id>", methods=["GET"])
    @cross_origin()
    def pronunciation_guide(word_id: int):
        """Return phonetic breakdown and pronunciation tips for a word."""
        cursor = app.db.cursor()
        cursor.execute("SELECT id, bangla, english, parts FROM words WHERE id=?", (word_id,))
        word = cursor.fetchone()
        if not word:
            return jsonify({"error": "Word not found"}), 404

        parts = {}
        try:
            parts = json.loads(word["parts"]) if word["parts"] else {}
        except Exception:
            pass

        bangla = word["bangla"]
        english = word["english"]

        prompt = f"""You are a Bengali pronunciation expert.

Word: {bangla} (meaning: {english})

Provide a detailed pronunciation guide. Respond ONLY with valid JSON (no markdown fences):
{{
  "word": "{bangla}",
  "romanized": "<IPA or simple romanization>",
  "syllables": ["syl1", "syl2"],
  "phonetic_breakdown": [
    {{"character": "ব", "sound": "b", "note": "note in Bengali, e.g. ইংরেজি 'b'-এর মতো"}}
  ],
  "tips": [
    "<pronunciation tip 1, in Bengali>",
    "<pronunciation tip 2, in Bengali>"
  ],
  "common_mistakes": "<common mispronunciation to avoid, explained in Bengali>",
  "example_sentence": "<a simple Bengali sentence using this word>",
  "example_translation": "<English translation of the example sentence>"
}}
"""
        try:
            raw = _call_gemini(app, prompt)
            raw = raw.strip().lstrip("```json").lstrip("```").rstrip("```").strip()
            result = json.loads(raw)
            result["english"] = english
            result["parts"]   = parts
            return jsonify(result)
        except Exception as exc:
            logger.exception("Pronunciation guide failed: %s", exc)
            # Fallback: return basic info without Gemini
            return jsonify({
                "word":    bangla,
                "english": english,
                "parts":   parts,
                "romanized": "",
                "syllables": [],
                "phonetic_breakdown": [],
                "tips": ["ধীরে ধীরে শব্দটি উচ্চারণ করার অনুশীলন করুন।", "স্থানীয় বক্তাদের উচ্চারণ মনোযোগ দিয়ে শুনুন।"],
                "common_mistakes": "",
                "example_sentence": "",
                "example_translation": "",
                "error": str(exc),
            })

    @app.route("/api/pronunciation/search", methods=["GET"])
    @cross_origin()
    def pronunciation_search():
        """Search words by Bengali or English term."""
        q     = (request.args.get("q") or "").strip()
        limit = min(int(request.args.get("limit", 10)), 30)

        cursor = app.db.cursor()
        if q:
            cursor.execute("""
                SELECT id, bangla, english FROM words
                WHERE bangla LIKE ? OR english LIKE ?
                ORDER BY bangla LIMIT ?
            """, (f"%{q}%", f"%{q}%", limit))
        else:
            cursor.execute("SELECT id, bangla, english FROM words ORDER BY RANDOM() LIMIT ?", (limit,))

        rows = cursor.fetchall()
        return jsonify({"words": [{"id": r["id"], "bangla": r["bangla"], "english": r["english"]} for r in rows]})


    # legacy progress route removed in Phase 4; authoritative /api/progress is now in dashboard.py
