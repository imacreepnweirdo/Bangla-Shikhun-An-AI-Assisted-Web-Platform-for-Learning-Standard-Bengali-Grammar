from flask import request, jsonify
from flask_cors import cross_origin
import json
import math
import os
import re

def load(app):
  @app.route('/api/groups', methods=['GET'])
  @cross_origin()
  def get_groups():
    try:
      cursor = app.db.cursor()

      page     = max(1, int(request.args.get('page', 1)))
      per_page = max(1, int(request.args.get('per_page', 100)))
      offset   = (page - 1) * per_page
      sort_by  = request.args.get('sort_by', 'name')
      order    = request.args.get('order', 'asc').lower()
      if order not in ['asc', 'desc']:
        order = 'asc'

      valid_columns = {'name': 'name', 'words_count': 'words_count'}
      sort_column   = valid_columns.get(sort_by, 'name')

      cursor.execute('SELECT COUNT(*) as cnt FROM groups')
      total       = cursor.fetchone()['cnt']
      total_pages = math.ceil(total / per_page) if per_page else 1

      cursor.execute(f'''
        SELECT id, name, words_count FROM groups
        ORDER BY {sort_column} {order}
        LIMIT ? OFFSET ?
      ''', (per_page, offset))

      groups = cursor.fetchall()
      items  = [{"id": g["id"], "name": g["name"], "words_count": g["words_count"]} for g in groups]

      return jsonify({
        "pagination": {"page": page, "per_page": per_page, "total": total, "total_pages": total_pages},
        "items": items,
      })
    except Exception as e:
      return jsonify({"error": str(e)}), 500

  @app.route('/api/groups/<int:id>', methods=['GET'])
  @cross_origin()
  def get_group(id):
    try:
      cursor = app.db.cursor()
      cursor.execute('SELECT id, name, words_count FROM groups WHERE id = ?', (id,))
      group = cursor.fetchone()
      if not group:
        return jsonify({"error": "Group not found"}), 404
      return jsonify({"id": group["id"], "name": group["name"], "words_count": group["words_count"]})
    except Exception as e:
      return jsonify({"error": str(e)}), 500

  @app.route('/api/grammar_lessons/<int:id>', methods=['GET'])
  @cross_origin()
  def get_grammar_lesson(id):
    try:
      cursor = app.db.cursor()
      cursor.execute('SELECT id, name, words_count FROM groups WHERE id = ?', (id,))
      group = cursor.fetchone()
      if not group:
        return jsonify({"error": "Group not found"}), 404

      lesson_file    = os.path.join(app.config.get('SEED_DIR', os.path.join(app.root_path, 'seed')), 'grammar_lessons_corrected.json')
      lesson_payload = None

      if os.path.isfile(lesson_file):
        with open(lesson_file, 'r', encoding='utf-8') as f:
          try:
            lessons = json.load(f)
            for item in lessons:
              if item.get('group_name') == group['name']:
                lesson_payload = item
                break
          except json.JSONDecodeError as exc:
            return jsonify({"error": "Failed to parse lesson metadata", "details": str(exc)}), 500

      display_name = re.sub(r'^Grammar Lesson \d+:\s*', '', group['name']) if group['name'] else group['name']

      terms    = []
      practice = []
      source_files = []
      objective    = None
      title        = None

      if lesson_payload:
        title        = lesson_payload.get('title')
        objective    = lesson_payload.get('objective')
        source_files = lesson_payload.get('source_files', []) or []
        practice     = lesson_payload.get('practice', []) or []
        for term in lesson_payload.get('key_terms', []):
          terms.append({
            'bangla':         term.get('bangla') or term.get('bengali') or term.get('word') or term.get('term'),
            'banglish':       term.get('banglish') or term.get('transliteration'),
            'english':        term.get('english'),
            'part_of_speech': term.get('part_of_speech'),
            'grammar_tags':   term.get('grammar_tags') or term.get('tags') or [],
          })
      else:
        cursor.execute('''
          SELECT w.id, w.bangla, w.banglish, w.english, w.part_of_speech,
                 COALESCE(w.grammar_tags, '[]') as grammar_tags
          FROM words w
          JOIN word_groups wg ON w.id = wg.word_id
          WHERE wg.group_id = ?
          ORDER BY w.id
        ''', (id,))
        for term in cursor.fetchall():
          try:
            tags = json.loads(term['grammar_tags'] or '[]')
          except Exception:
            tags = []
          terms.append({
            'bangla':         term['bangla'],
            'banglish':       term['banglish'],
            'english':        term['english'],
            'part_of_speech': term['part_of_speech'],
            'grammar_tags':   tags,
          })

      return jsonify({
        'group': {
          'id':           group['id'],
          'name':         display_name,
          'title':        title or display_name,
          'objective':    objective or 'Practice the lesson terms and review your understanding.',
          'words_count':  group['words_count'],
          'source_files': source_files,
        },
        'terms':    terms,
        'practice': practice,
      })
    except Exception as e:
      return jsonify({"error": str(e)}), 500

  @app.route('/api/groups/<int:id>/words', methods=['GET'])
  @cross_origin()
  def get_group_words(id):
    try:
      cursor = app.db.cursor()

      page     = int(request.args.get('page', 1))
      per_page = int(request.args.get('per_page', 100))
      offset   = (page - 1) * per_page
      sort_by  = request.args.get('sort_by', 'bangla')
      order    = request.args.get('order', 'asc')

      valid_columns = {
        'bangla':          'w.bangla',
        'banglish':        'w.banglish',
        'bengali':         'w.bangla',      # legacy alias
        'transliteration': 'w.banglish',   # legacy alias
        'english':         'w.english',
        'correct_count':   'correct_count',
        'wrong_count':     'wrong_count',
      }
      sort_column = valid_columns.get(sort_by, 'w.bangla')
      if order not in ['asc', 'desc']:
        order = 'asc'

      cursor.execute('SELECT name FROM groups WHERE id = ?', (id,))
      if not cursor.fetchone():
        return jsonify({"error": "Group not found"}), 404

      cursor.execute(f'''
        SELECT
          w.id, w.bangla, w.banglish, w.english,
          w.part_of_speech, w.grammar_tags,
          COALESCE(wr.correct_count, 0) as correct_count,
          COALESCE(wr.wrong_count,   0) as wrong_count
        FROM words w
        JOIN word_groups wg ON w.id = wg.word_id
        LEFT JOIN word_reviews wr ON w.id = wr.word_id
        WHERE wg.group_id = ?
        ORDER BY {sort_column} {order}
        LIMIT ? OFFSET ?
      ''', (id, per_page, offset))
      words = cursor.fetchall()

      cursor.execute('SELECT COUNT(*) FROM word_groups WHERE group_id = ?', (id,))
      total       = cursor.fetchone()[0]
      total_pages = math.ceil(total / per_page) if per_page else 1

      return jsonify({
        "pagination": {"page": page, "per_page": per_page, "total": total, "total_pages": total_pages},
        "items": [{
          "id":             word["id"],
          "bangla":         word["bangla"],
          "banglish":       word["banglish"],
          "english":        word["english"],
          "part_of_speech": word["part_of_speech"],
          "grammar_tags":   json.loads(word["grammar_tags"]) if word["grammar_tags"] else [],
          "correct_count":  word["correct_count"],
          "wrong_count":    word["wrong_count"],
        } for word in words],
      })
    except Exception as e:
      return jsonify({"error": str(e)}), 500

  @app.route('/api/groups/<int:id>/study_sessions', methods=['GET'])
  @cross_origin()
  def get_group_study_sessions(id):
    try:
      cursor = app.db.cursor()

      page     = int(request.args.get('page', 1))
      per_page = int(request.args.get('per_page', 100))
      offset   = (page - 1) * per_page
      sort_by  = request.args.get('sort_by', 'created_at')
      order    = request.args.get('order', 'desc')

      sort_mapping = {
        'startTime':        'created_at',
        'endTime':          'last_activity_time',
        'activityName':     'a.name',
        'groupName':        'g.name',
        'reviewItemsCount': 'review_count',
      }
      sort_column = sort_mapping.get(sort_by, 'created_at')

      cursor.execute('SELECT COUNT(*) FROM study_sessions WHERE group_id = ?', (id,))
      total       = cursor.fetchone()[0]
      total_pages = math.ceil(total / per_page) if per_page else 1

      cursor.execute(f'''
        SELECT
          s.id, s.group_id, s.study_activity_id,
          s.created_at as start_time,
          (SELECT MAX(created_at) FROM word_review_items WHERE study_session_id = s.id) as last_activity_time,
          a.name as activity_name,
          g.name as group_name,
          (SELECT COUNT(*) FROM word_review_items WHERE study_session_id = s.id) as review_count
        FROM study_sessions s
        JOIN study_activities a ON s.study_activity_id = a.id
        JOIN groups g ON s.group_id = g.id
        WHERE s.group_id = ?
        ORDER BY {sort_column} {order}
        LIMIT ? OFFSET ?
      ''', (id, per_page, offset))
      sessions = cursor.fetchall()

      sessions_data = []
      for session in sessions:
        end_time = session["last_activity_time"]
        if not end_time:
          end_time = cursor.execute('SELECT datetime(?, "+30 minutes")', (session["start_time"],)).fetchone()[0]
        sessions_data.append({
          "id":                session["id"],
          "group_id":          session["group_id"],
          "group_name":        session["group_name"],
          "study_activity_id": session["study_activity_id"],
          "activity_name":     session["activity_name"],
          "start_time":        session["start_time"],
          "end_time":          end_time,
          "review_items_count": session["review_count"],
        })

      return jsonify({
        "pagination": {"page": page, "per_page": per_page, "total": total, "total_pages": total_pages},
        "items": sessions_data,
      })
    except Exception as e:
      return jsonify({"error": str(e)}), 500
