"""
routes/content.py — Read-only content APIs for the backend content architecture
(tracks -> units -> topics -> lessons -> practice items).

All endpoints here are public GETs, matching the existing words/groups convention.
No gating logic lives here (Phase 6) — these just serve published content.
"""
import json

from flask import jsonify, request
from flask_cors import cross_origin

# CurriculumLesson.practice key <-> practice_items.item_type
PRACTICE_TYPE_TO_KEY = {
    'mcq': 'mcqs',
    'fill': 'fills',
    'error': 'errors',
    'tf': 'tfs',
    'tapword': 'tapSentences',
}


def build_lesson_payload(cursor, lesson_id):
    """Reconstructs the exact CurriculumLesson shape (id, title, titleEn, icon,
    level, reading[], items?, practice?) from lesson_sections/practice_items —
    the inverse of the Phase 2 migration. Only status='published' practice
    items are included. Returns None if the lesson doesn't exist."""
    cursor.execute(
        'SELECT id, title, title_en, icon, level FROM lessons WHERE id = ?', (lesson_id,)
    )
    lesson = cursor.fetchone()
    if not lesson:
        return None

    payload = {
        'id': lesson['id'],
        'title': lesson['title'],
        'titleEn': lesson['title_en'],
        'icon': lesson['icon'],
        'level': lesson['level'],
        'reading': [],
    }

    cursor.execute('''
        SELECT section_type, icon, title, body, items_json, table_json, payload_json
        FROM lesson_sections WHERE lesson_id = ? ORDER BY sort_order
    ''', (lesson_id,))

    items = []
    for s in cursor.fetchall():
        if s['section_type'] in ('letter_item', 'grammar_item'):
            items.append(json.loads(s['payload_json']))
            continue

        section = {'type': s['section_type'], 'icon': s['icon'], 'title': s['title']}
        if s['body'] is not None:
            section['body'] = s['body']
        if s['items_json'] is not None:
            section['items'] = json.loads(s['items_json'])
        if s['table_json'] is not None:
            section['table'] = json.loads(s['table_json'])
        payload['reading'].append(section)

    if items:
        payload['items'] = items

    cursor.execute('''
        SELECT item_type, question, payload_json FROM practice_items
        WHERE lesson_id = ? AND status = 'published'
        ORDER BY id
    ''', (lesson_id,))

    practice = {}
    for row in cursor.fetchall():
        key = PRACTICE_TYPE_TO_KEY.get(row['item_type'])
        if not key:
            continue
        extra = json.loads(row['payload_json'])

        if row['item_type'] == 'mcq':
            item = {'question': row['question'], 'opts': extra['opts'],
                    'correct': extra['correct'], 'explanation': extra['explanation']}
        elif row['item_type'] == 'fill':
            item = {'sentence': row['question'], 'answer': extra['answer']}
            if extra.get('hint') is not None:
                item['hint'] = extra['hint']
        elif row['item_type'] == 'error':
            item = {'sentence': row['question'], 'errorWord': extra['errorWord'],
                    'correctWord': extra['correctWord'], 'explanation': extra['explanation']}
        elif row['item_type'] == 'tf':
            item = {'statement': row['question'], 'isTrue': bool(extra['isTrue']),
                    'explanation': extra['explanation']}
        else:  # tapword
            item = {'sentence': row['question'], 'blanks': extra['blanks'], 'answer': extra['answer']}

        practice.setdefault(key, []).append(item)

    if practice:
        payload['practice'] = practice

    return payload


def _get_track_level_range(cursor, track_id):
    if track_id is None:
        return None
    cursor.execute('SELECT min_level, max_level FROM tracks WHERE id = ?', (track_id,))
    track = cursor.fetchone()
    if not track:
        return None
    return (track['min_level'], track['max_level'])


def _lesson_locked(level, track_range):
    if track_range is None:
        return False
    min_level, max_level = track_range
    return level < min_level or level > max_level


def load(app):
    @app.route('/api/tracks', methods=['GET'])
    @cross_origin()
    def get_tracks():
        try:
            cursor = app.db.cursor()
            cursor.execute('''
                SELECT id, key, name, name_en, description, min_level, max_level, sort_order
                FROM tracks ORDER BY sort_order
            ''')
            return jsonify([dict(r) for r in cursor.fetchall()])
        except Exception as e:
            return jsonify({"error": str(e)}), 500

    @app.route('/api/units', methods=['GET'])
    @cross_origin()
    def get_units():
        try:
            cursor = app.db.cursor()
            track_id = request.args.get('track_id', type=int)

            if track_id:
                cursor.execute('''
                    SELECT u.id, u.key, u.title, u.title_en, u.subtitle, u.icon, u.color, u.text_color, u.sort_order
                    FROM units u
                    JOIN track_units tu ON tu.unit_id = u.id
                    WHERE tu.track_id = ?
                    ORDER BY tu.sort_order
                ''', (track_id,))
            else:
                cursor.execute('''
                    SELECT id, key, title, title_en, subtitle, icon, color, text_color, sort_order
                    FROM units ORDER BY sort_order
                ''')
            return jsonify([dict(r) for r in cursor.fetchall()])
        except Exception as e:
            return jsonify({"error": str(e)}), 500

    @app.route('/api/topics', methods=['GET'])
    @cross_origin()
    def get_topics():
        try:
            cursor = app.db.cursor()
            unit_id = request.args.get('unit_id', type=int)

            if unit_id:
                cursor.execute('''
                    SELECT id, unit_id, key, title, title_en, description, sort_order
                    FROM grammar_topics WHERE unit_id = ? ORDER BY sort_order
                ''', (unit_id,))
            else:
                cursor.execute('''
                    SELECT id, unit_id, key, title, title_en, description, sort_order
                    FROM grammar_topics ORDER BY unit_id, sort_order
                ''')
            return jsonify([dict(r) for r in cursor.fetchall()])
        except Exception as e:
            return jsonify({"error": str(e)}), 500

    @app.route('/api/lessons', methods=['GET'])
    @cross_origin()
    def get_lessons():
        try:
            cursor = app.db.cursor()
            unit_id = request.args.get('unit_id', type=int)
            topic_id = request.args.get('topic_id', type=int)
            track_id = request.args.get('track_id', type=int)
            level_range = _get_track_level_range(cursor, track_id)

            query = '''
                SELECT id, title, title_en, icon, level, unit_id, topic_id, sort_order
                FROM lessons WHERE 1=1
            '''
            params = []
            if unit_id:
                query += ' AND unit_id = ?'
                params.append(unit_id)
            if topic_id:
                query += ' AND topic_id = ?'
                params.append(topic_id)
            query += ' ORDER BY sort_order'

            cursor.execute(query, params)
            lessons = []
            for r in cursor.fetchall():
                lessons.append({
                    "id": r["id"],
                    "title": r["title"],
                    "titleEn": r["title_en"],
                    "icon": r["icon"],
                    "level": r["level"],
                    "unit_id": r["unit_id"],
                    "topic_id": r["topic_id"],
                    "sort_order": r["sort_order"],
                    "locked": _lesson_locked(r["level"], level_range),
                })
            return jsonify(lessons)
        except Exception as e:
            return jsonify({"error": str(e)}), 500

    @app.route('/api/lesson/<int:lesson_id>', methods=['GET'])
    @cross_origin()
    def get_lesson(lesson_id):
        try:
            cursor = app.db.cursor()
            track_id = request.args.get('track_id', type=int)
            level_range = _get_track_level_range(cursor, track_id)
            payload = build_lesson_payload(cursor, lesson_id)
            if payload is None:
                return jsonify({"error": "Lesson not found"}), 404
            payload["locked"] = _lesson_locked(payload["level"], level_range)
            return jsonify(payload)
        except Exception as e:
            return jsonify({"error": str(e)}), 500
