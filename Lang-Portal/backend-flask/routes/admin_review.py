from __future__ import annotations

import json
from datetime import datetime, timezone
from typing import Any, Dict

from flask import jsonify, request
from flask_cors import cross_origin

from lib.auth import admin_required


def _parse_json_field(value: Any) -> Any:
    if value is None:
        return None
    if isinstance(value, (dict, list)):
        return value
    try:
        return json.loads(value)
    except Exception:
        return value


def _normalize_text(value: Any) -> str:
    if value is None:
        return ""
    return str(value).strip()


def _recalculate_generation_batch_counts(cursor, batch_id: int) -> None:
    cursor.execute('SELECT COUNT(*) AS total FROM practice_items WHERE generation_batch_id = ?', (batch_id,))
    generated = cursor.fetchone()['total']

    cursor.execute("SELECT COUNT(*) AS cnt FROM practice_items WHERE generation_batch_id = ? AND status = 'published'", (batch_id,))
    published = cursor.fetchone()['cnt']

    cursor.execute("SELECT COUNT(*) AS cnt FROM practice_items WHERE generation_batch_id = ? AND status = 'pending_review'", (batch_id,))
    pending_review = cursor.fetchone()['cnt']

    cursor.execute("SELECT COUNT(*) AS cnt FROM practice_items WHERE generation_batch_id = ? AND status = 'rejected'", (batch_id,))
    rejected = cursor.fetchone()['cnt']

    cursor.execute('''
        SELECT COUNT(*) AS cnt
        FROM practice_items
        WHERE generation_batch_id = ? AND duplicate_of IS NOT NULL
    ''', (batch_id,))
    duplicate = cursor.fetchone()['cnt']

    counts = {
        'generated': generated,
        'valid': max(0, generated - rejected),
        'duplicate': duplicate,
        'pending_review': pending_review,
        'published': published,
        'rejected': rejected,
    }

    cursor.execute('''
        UPDATE generation_batches
        SET counts_json = ?
        WHERE id = ?
    ''', (json.dumps(counts, ensure_ascii=False), batch_id))


def load(app):
    @app.route('/api/admin/review/queue', methods=['GET'])
    @cross_origin()
    @admin_required
    def review_queue():
        try:
            cursor = app.db.cursor()
            cursor.execute('''
                SELECT pi.*, gb.requested_by, gb.track_id, gb.unit_id, gb.model,
                       gb.prompt, gb.target_level, gb.target_count, gb.counts_json,
                       gb.status AS batch_status
                FROM practice_items pi
                LEFT JOIN generation_batches gb ON gb.id = pi.generation_batch_id
                WHERE pi.status = 'pending_review'
                ORDER BY pi.created_at DESC
            ''')
            items = []
            for row in cursor.fetchall():
                payload = None
                try:
                    payload = json.loads(row['payload_json']) if row['payload_json'] else None
                except Exception:
                    payload = None
                batch_counts = None
                try:
                    batch_counts = json.loads(row['counts_json']) if row['counts_json'] else None
                except Exception:
                    batch_counts = None
                items.append({
                    'id': row['id'],
                    'item_type': row['item_type'],
                    'question': row['question'],
                    'payload': payload,
                    'level': row['level'],
                    'topic_id': row['topic_id'],
                    'lesson_id': row['lesson_id'],
                    'difficulty': row['difficulty'],
                    'duplicate_of': row['duplicate_of'],
                    'validation_notes': json.loads(row['validation_notes']) if row['validation_notes'] else [],
                    'generation_batch_id': row['generation_batch_id'],
                    'created_at': row['created_at'],
                    'source': row['source'],
                    'batch': {
                        'batch_id': row['generation_batch_id'],
                        'requested_by': row['requested_by'],
                        'track_id': row['track_id'],
                        'unit_id': row['unit_id'],
                        'model': row['model'],
                        'prompt': row['prompt'],
                        'target_level': row['target_level'],
                        'target_count': row['target_count'],
                        'status': row['batch_status'],
                        'counts': batch_counts,
                    } if row['generation_batch_id'] else None,
                })
            return jsonify({'items': items})
        except Exception as exc:
            return jsonify({'error': str(exc)}), 500

    @app.route('/api/admin/generation-batches', methods=['GET'])
    @cross_origin()
    @admin_required
    def generation_batches():
        try:
            cursor = app.db.cursor()
            cursor.execute('''
                SELECT gb.*, u.name AS requested_by_name, u.email AS requested_by_email
                FROM generation_batches gb
                LEFT JOIN users u ON u.id = gb.requested_by
                ORDER BY gb.created_at DESC
            ''')
            batches = []
            for row in cursor.fetchall():
                counts = None
                try:
                    counts = json.loads(row['counts_json']) if row['counts_json'] else None
                except Exception:
                    counts = None
                batches.append({
                    'id': row['id'],
                    'requested_by': {
                        'id': row['requested_by'],
                        'name': row['requested_by_name'],
                        'email': row['requested_by_email'],
                    },
                    'track_id': row['track_id'],
                    'unit_id': row['unit_id'],
                    'topic_id': row['topic_id'],
                    'item_type': row['item_type'],
                    'target_level': row['target_level'],
                    'target_count': row['target_count'],
                    'model': row['model'],
                    'prompt': row['prompt'],
                    'raw_response': row['raw_response'],
                    'status': row['status'],
                    'counts': counts,
                    'created_at': row['created_at'],
                    'completed_at': row['completed_at'],
                })
            return jsonify({'batches': batches})
        except Exception as exc:
            return jsonify({'error': str(exc)}), 500

    @app.route('/api/admin/review/<int:item_id>', methods=['POST'])
    @cross_origin()
    @admin_required
    def review_item(item_id: int):
        try:
            payload = request.get_json(silent=True) or {}
            action = payload.get('action')
            reason = payload.get('reason')
            edits = payload.get('edits') or {}
            publish_after_edit = bool(payload.get('publish'))

            if action not in {'approve', 'edit', 'reject'}:
                return jsonify({'error': 'action must be approve, edit, or reject'}), 400

            cursor = app.db.cursor()
            cursor.execute('SELECT * FROM practice_items WHERE id = ?', (item_id,))
            item = cursor.fetchone()
            if not item:
                return jsonify({'error': 'item not found'}), 404

            previous_status = item['status']
            new_status = previous_status
            updated_values: Dict[str, Any] = {}

            if action == 'approve':
                new_status = 'published'
                updated_values['status'] = 'published'
                updated_values['reviewed_by'] = request.current_user['id']
                updated_values['review_notes'] = reason
                updated_values['published_at'] = datetime.now(timezone.utc).isoformat()
            elif action == 'reject':
                new_status = 'rejected'
                updated_values['status'] = 'rejected'
                updated_values['reviewed_by'] = request.current_user['id']
                updated_values['review_notes'] = reason
            elif action == 'edit':
                if publish_after_edit:
                    new_status = 'published'
                    updated_values['status'] = 'published'
                    updated_values['published_at'] = datetime.now(timezone.utc).isoformat()
                    updated_values['reviewed_by'] = request.current_user['id']
                else:
                    new_status = 'pending_review'
                    updated_values['status'] = 'pending_review'
                if reason is not None:
                    updated_values['review_notes'] = reason

            if 'question' in edits:
                updated_values['question'] = _normalize_text(edits['question'])
            if 'payload' in edits:
                updated_values['payload_json'] = json.dumps(_parse_json_field(edits['payload']), ensure_ascii=False)
            if 'level' in edits:
                updated_values['level'] = int(edits['level'])
            if 'difficulty' in edits:
                updated_values['difficulty'] = _normalize_text(edits['difficulty'])
            if 'topic_id' in edits:
                updated_values['topic_id'] = int(edits['topic_id'])
            if 'lesson_id' in edits:
                updated_values['lesson_id'] = int(edits['lesson_id'])

            set_clause = ', '.join(f"{key} = ?" for key in updated_values.keys())
            params = list(updated_values.values())
            params.append(item_id)
            if set_clause:
                cursor.execute(f'UPDATE practice_items SET {set_clause} WHERE id = ?', params)

            cursor.execute('''
                INSERT INTO content_reviews
                    (practice_item_id, reviewer_id, action, reason, previous_status, new_status)
                VALUES (?, ?, ?, ?, ?, ?)
            ''', (
                item_id,
                request.current_user['id'],
                action,
                reason,
                previous_status,
                new_status,
            ))

            if item['generation_batch_id']:
                _recalculate_generation_batch_counts(cursor, item['generation_batch_id'])

            app.db.commit()
            return jsonify({'success': True, 'new_status': new_status})
        except Exception as exc:
            return jsonify({'error': str(exc)}), 500
