"""
routes/admin_practice.py — Phase 8: manual practice-item authoring by experts.

Humans author the curriculum; these admin-only endpoints let them create and
maintain practice items directly:

  POST  /api/admin/practice-items      — create an authored item (publishes immediately)
  PATCH /api/admin/practice-items/:id  — edit / publish / archive an existing item

Human-authored content is trusted: it never enters the AI review queue.
Archiving (status='archived') is used instead of hard deletes so history and
content_reviews stay intact. Validation reuses the same lib/pipeline/validator
the AI pipeline uses.

MCQ payload contract note: learner-facing items (seed convention, consumed by
the /practice page) store `correct` as the option *string*, while the shared
validator checks an int index. These endpoints accept either form, enforce
answer-in-options, validate via the index, and store the string form.
"""
from __future__ import annotations

import json
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple

from flask import jsonify, request
from flask_cors import cross_origin

from lib.auth import admin_required
from lib.pipeline.validator import validate_practice_item

ITEM_TYPES = {'mcq', 'fill', 'tf', 'error', 'tapword'}
DIFFICULTIES = {'easy', 'medium', 'hard'}
# Statuses an admin may set directly through these endpoints.
SETTABLE_STATUSES = {'draft', 'published', 'archived'}


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _normalize_text(value: Any) -> str:
    return str(value or '').strip()


def _prepare_mcq_payload(payload: Dict[str, Any]) -> Tuple[Optional[Dict[str, Any]], Optional[Dict[str, Any]], List[str]]:
    """Returns (storage_payload, validation_payload, errors).

    Accepts `correct` as the option string or a 0-based index; enforces the
    answer-inside-options rule; stores the string form (learner contract) and
    validates with the index form (validator contract).
    """
    opts = payload.get('opts')
    if not isinstance(opts, list) or len(opts) != 4 or any(not _normalize_text(o) for o in opts):
        return None, None, ['MCQ must have exactly 4 non-empty options.']

    opts = [_normalize_text(o) for o in opts]
    correct = payload.get('correct')
    if isinstance(correct, bool):
        return None, None, ['MCQ answer must be one of the options.']
    if isinstance(correct, int):
        if not 0 <= correct < len(opts):
            return None, None, ['MCQ correct answer index must be 0..3.']
        correct_index = correct
    else:
        correct_text = _normalize_text(correct)
        if correct_text not in opts:
            return None, None, ['MCQ answer must be one of the options.']
        correct_index = opts.index(correct_text)

    explanation = _normalize_text(payload.get('explanation'))
    storage = {'opts': opts, 'correct': opts[correct_index], 'explanation': explanation}
    validation = {'opts': opts, 'correct': correct_index, 'explanation': explanation}
    return storage, validation, []


def _prepare_payload(item_type: str, payload: Any) -> Tuple[Optional[Dict[str, Any]], Optional[Dict[str, Any]], List[str]]:
    """Normalize the incoming payload for storage + validation."""
    if not isinstance(payload, dict):
        return None, None, ['Payload must be an object.']
    if item_type == 'mcq':
        return _prepare_mcq_payload(payload)
    # Other types: the validator's payload contract matches storage directly.
    return payload, payload, []


def _serialize_item(row) -> Dict[str, Any]:
    try:
        payload = json.loads(row['payload_json']) if row['payload_json'] else None
    except Exception:
        payload = None
    try:
        validation_notes = json.loads(row['validation_notes']) if row['validation_notes'] else []
    except Exception:
        validation_notes = []
    return {
        'id': row['id'],
        'item_type': row['item_type'],
        'topic_id': row['topic_id'],
        'lesson_id': row['lesson_id'],
        'level': row['level'],
        'question': row['question'],
        'payload': payload,
        'source': row['source'],
        'status': row['status'],
        'difficulty': row['difficulty'],
        'validation_notes': validation_notes,
        'reviewed_by': row['reviewed_by'],
        'review_notes': row['review_notes'],
        'created_at': row['created_at'],
        'published_at': row['published_at'],
    }


def load(app):
    @app.route('/api/admin/practice-items', methods=['GET'])
    @cross_origin()
    @admin_required
    def list_practice_items():
        """Browse all practice items (any status/source) so admins can find and
        edit or archive existing content — the UI counterpart of PATCH."""
        try:
            cursor = app.db.cursor()

            filters = []
            params: List[Any] = []
            status = _normalize_text(request.args.get('status'))
            if status:
                filters.append('pi.status = ?')
                params.append(status)
            source = _normalize_text(request.args.get('source'))
            if source:
                filters.append('pi.source = ?')
                params.append(source)
            item_type = _normalize_text(request.args.get('item_type'))
            if item_type:
                filters.append('pi.item_type = ?')
                params.append(item_type)
            lesson_id = request.args.get('lesson_id', type=int)
            if lesson_id:
                filters.append('pi.lesson_id = ?')
                params.append(lesson_id)
            q = _normalize_text(request.args.get('q'))
            if q:
                filters.append('pi.question LIKE ?')
                params.append(f'%{q}%')

            where = (' WHERE ' + ' AND '.join(filters)) if filters else ''
            limit = min(request.args.get('limit', default=50, type=int), 200)
            offset = max(request.args.get('offset', default=0, type=int), 0)

            cursor.execute(f'SELECT COUNT(*) AS total FROM practice_items pi{where}', params)
            total = cursor.fetchone()['total']

            cursor.execute(f'''
                SELECT pi.* FROM practice_items pi{where}
                ORDER BY pi.id DESC LIMIT ? OFFSET ?
            ''', params + [limit, offset])
            items = [_serialize_item(row) for row in cursor.fetchall()]

            return jsonify({'items': items, 'total': total, 'limit': limit, 'offset': offset})
        except Exception as exc:
            return jsonify({'error': str(exc)}), 500

    @app.route('/api/admin/practice-items', methods=['POST'])
    @cross_origin()
    @admin_required
    def create_practice_item():
        try:
            body = request.get_json(silent=True) or {}
            item_type = _normalize_text(body.get('item_type'))
            question = _normalize_text(body.get('question'))
            lesson_id = body.get('lesson_id')
            save_draft = bool(body.get('save_draft'))
            difficulty = _normalize_text(body.get('difficulty')) or None

            if item_type not in ITEM_TYPES:
                return jsonify({'error': 'validation_failed',
                                'notes': [f'item_type must be one of {sorted(ITEM_TYPES)}.']}), 400
            if not lesson_id:
                return jsonify({'error': 'validation_failed',
                                'notes': ['lesson_id is required — practice items belong to a lesson.']}), 400
            if difficulty and difficulty not in DIFFICULTIES:
                return jsonify({'error': 'validation_failed',
                                'notes': [f'difficulty must be one of {sorted(DIFFICULTIES)}.']}), 400

            cursor = app.db.cursor()
            cursor.execute('SELECT id, topic_id, level FROM lessons WHERE id = ?', (lesson_id,))
            lesson = cursor.fetchone()
            if not lesson:
                return jsonify({'error': 'lesson not found'}), 404

            # Level is required (drives track gating); default from the lesson.
            level_raw = body.get('level')
            level = int(level_raw) if level_raw is not None else int(lesson['level'])

            storage_payload, validation_payload, payload_errors = _prepare_payload(item_type, body.get('payload'))
            if payload_errors:
                return jsonify({'error': 'validation_failed', 'notes': payload_errors}), 400

            validation = validate_practice_item(item_type, question, validation_payload, level)
            if not validation.valid:
                return jsonify({'error': 'validation_failed', 'notes': validation.notes}), 400

            status = 'draft' if save_draft else 'published'
            now = _now_iso()
            cursor.execute('''
                INSERT INTO practice_items
                  (item_type, topic_id, lesson_id, level, question, payload_json,
                   source, status, difficulty, validation_notes, reviewed_by,
                   published_at, created_at)
                VALUES (?, ?, ?, ?, ?, ?, 'authored', ?, ?, ?, ?, ?, ?)
            ''', (
                item_type,
                lesson['topic_id'],
                lesson['id'],
                level,
                question,
                json.dumps(storage_payload, ensure_ascii=False),
                status,
                difficulty,
                json.dumps([], ensure_ascii=False),
                request.current_user['id'],
                now if status == 'published' else None,
                now,
            ))
            item_id = cursor.lastrowid
            app.db.commit()

            cursor.execute('SELECT * FROM practice_items WHERE id = ?', (item_id,))
            return jsonify({'success': True, 'item': _serialize_item(cursor.fetchone())}), 201
        except Exception as exc:
            return jsonify({'error': str(exc)}), 500

    @app.route('/api/admin/practice-items/<int:item_id>', methods=['PATCH'])
    @cross_origin()
    @admin_required
    def update_practice_item(item_id: int):
        try:
            body = request.get_json(silent=True) or {}
            cursor = app.db.cursor()
            cursor.execute('SELECT * FROM practice_items WHERE id = ?', (item_id,))
            item = cursor.fetchone()
            if not item:
                return jsonify({'error': 'item not found'}), 404

            updates: Dict[str, Any] = {}
            notes_reason = _normalize_text(body.get('review_notes')) or None

            item_type = item['item_type']
            if 'item_type' in body:
                item_type = _normalize_text(body['item_type'])
                if item_type not in ITEM_TYPES:
                    return jsonify({'error': 'validation_failed',
                                    'notes': [f'item_type must be one of {sorted(ITEM_TYPES)}.']}), 400
                updates['item_type'] = item_type

            if 'lesson_id' in body:
                cursor.execute('SELECT id, topic_id, level FROM lessons WHERE id = ?', (body['lesson_id'],))
                lesson = cursor.fetchone()
                if not lesson:
                    return jsonify({'error': 'lesson not found'}), 404
                updates['lesson_id'] = lesson['id']
                updates['topic_id'] = lesson['topic_id']

            if 'level' in body:
                updates['level'] = int(body['level'])

            if 'difficulty' in body:
                difficulty = _normalize_text(body['difficulty']) or None
                if difficulty and difficulty not in DIFFICULTIES:
                    return jsonify({'error': 'validation_failed',
                                    'notes': [f'difficulty must be one of {sorted(DIFFICULTIES)}.']}), 400
                updates['difficulty'] = difficulty

            if 'question' in body:
                updates['question'] = _normalize_text(body['question'])

            if 'payload' in body:
                storage_payload, validation_payload, payload_errors = _prepare_payload(item_type, body['payload'])
                if payload_errors:
                    return jsonify({'error': 'validation_failed', 'notes': payload_errors}), 400
                updates['payload_json'] = json.dumps(storage_payload, ensure_ascii=False)
            else:
                validation_payload = None

            new_status = None
            if 'status' in body:
                new_status = _normalize_text(body['status'])
                if new_status not in SETTABLE_STATUSES:
                    return jsonify({'error': 'validation_failed',
                                    'notes': [f'status must be one of {sorted(SETTABLE_STATUSES)}.']}), 400

            # Re-validate whenever content changes or the item is being published.
            content_changed = any(k in updates for k in ('question', 'payload_json', 'level', 'item_type'))
            publishing = new_status == 'published'
            if content_changed or publishing:
                question = updates.get('question', item['question'])
                level = updates.get('level', item['level'])
                if validation_payload is None:
                    try:
                        stored = json.loads(updates.get('payload_json', item['payload_json']) or '{}')
                    except Exception:
                        stored = {}
                    _, validation_payload, payload_errors = _prepare_payload(item_type, stored)
                    if payload_errors:
                        return jsonify({'error': 'validation_failed', 'notes': payload_errors}), 400
                validation = validate_practice_item(item_type, question, validation_payload, level)
                if not validation.valid:
                    return jsonify({'error': 'validation_failed', 'notes': validation.notes}), 400

            previous_status = item['status']
            if new_status and new_status != previous_status:
                updates['status'] = new_status
                updates['reviewed_by'] = request.current_user['id']
                if notes_reason is not None:
                    updates['review_notes'] = notes_reason
                if publishing:
                    updates['published_at'] = _now_iso()

            if not updates:
                return jsonify({'success': True, 'item': _serialize_item(item), 'changed': False})

            set_clause = ', '.join(f'{key} = ?' for key in updates.keys())
            params = list(updates.values()) + [item_id]
            cursor.execute(f'UPDATE practice_items SET {set_clause} WHERE id = ?', params)

            # Provenance (Phase 8 Part 4): editing-and-publishing an
            # ai_generated item acts as expert approval — `source` is never
            # rewritten (stays 'ai_generated'), and the same content_reviews
            # audit record the review queue writes is recorded here. Any
            # admin-driven status change on AI content is audited the same way.
            if item['source'] == 'ai_generated' and new_status and new_status != previous_status:
                cursor.execute('''
                    INSERT INTO content_reviews
                        (practice_item_id, reviewer_id, action, reason, previous_status, new_status)
                    VALUES (?, ?, 'edit', ?, ?, ?)
                ''', (
                    item_id,
                    request.current_user['id'],
                    notes_reason or 'Edited via admin practice-item endpoint',
                    previous_status,
                    new_status,
                ))
                if item['generation_batch_id']:
                    from routes.admin_review import _recalculate_generation_batch_counts
                    _recalculate_generation_batch_counts(cursor, item['generation_batch_id'])

            app.db.commit()
            cursor.execute('SELECT * FROM practice_items WHERE id = ?', (item_id,))
            return jsonify({'success': True, 'item': _serialize_item(cursor.fetchone()), 'changed': True})
        except Exception as exc:
            return jsonify({'error': str(exc)}), 500
