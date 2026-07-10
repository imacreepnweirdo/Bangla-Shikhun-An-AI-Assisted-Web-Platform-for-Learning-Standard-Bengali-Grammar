from flask import request, jsonify
from flask_cors import cross_origin
import math

from lib.auth import login_required

def load(app):
  @app.route('/api/study_sessions', methods=['POST'])
  @cross_origin()
  def create_study_session():
    try:
      cursor  = app.db.cursor()
      payload = request.get_json(silent=True) or {}
      group_id          = payload.get("group_id")
      study_activity_id = payload.get("study_activity_id")

      if not group_id or not study_activity_id:
        return jsonify({"error": "group_id and study_activity_id are required"}), 400

      cursor.execute(
        "INSERT INTO study_sessions (group_id, study_activity_id) VALUES (?, ?)",
        (group_id, study_activity_id),
      )
      app.db.commit()
      session_id = cursor.lastrowid

      cursor.execute('''
        SELECT ss.id, ss.group_id, g.name as group_name,
               ss.study_activity_id, sa.name as activity_name, ss.created_at as start_time
        FROM study_sessions ss
        JOIN groups g ON g.id = ss.group_id
        JOIN study_activities sa ON sa.id = ss.study_activity_id
        WHERE ss.id = ?
      ''', (session_id,))
      row = cursor.fetchone()

      return jsonify({
        "id":                row["id"],
        "activity_name":     row["activity_name"],
        "group_id":          row["group_id"],
        "group_name":        row["group_name"],
        "study_activity_id": row["study_activity_id"],
        "start_time":        row["start_time"],
        "end_time":          row["start_time"],
        "review_items_count": 0,
        "correct_count":     0,
        "wrong_count":       0,
      })
    except Exception as e:
      return jsonify({"error": str(e)}), 500

  @app.route('/api/study_sessions', methods=['GET'])
  @cross_origin()
  def get_study_sessions():
    try:
      cursor   = app.db.cursor()
      page     = request.args.get('page', 1, type=int)
      per_page = request.args.get('per_page', 100, type=int)
      offset   = (page - 1) * per_page

      cursor.execute('''
        SELECT COUNT(*) as count FROM study_sessions ss
        JOIN groups g ON g.id = ss.group_id
        JOIN study_activities sa ON sa.id = ss.study_activity_id
      ''')
      total_count = cursor.fetchone()['count']
      total_pages = math.ceil(total_count / per_page) if per_page else 1

      cursor.execute('''
        SELECT ss.id, ss.group_id, g.name as group_name,
               sa.id as activity_id, sa.name as activity_name, ss.created_at,
               COUNT(wri.id) as review_items_count
        FROM study_sessions ss
        JOIN groups g ON g.id = ss.group_id
        JOIN study_activities sa ON sa.id = ss.study_activity_id
        LEFT JOIN word_review_items wri ON wri.study_session_id = ss.id
        GROUP BY ss.id
        ORDER BY ss.created_at DESC
        LIMIT ? OFFSET ?
      ''', (per_page, offset))
      sessions = cursor.fetchall()

      return jsonify({
        "pagination": {"page": page, "per_page": per_page, "total": total_count, "total_pages": total_pages},
        "items": [{
          'id':                s['id'],
          'group_id':          s['group_id'],
          'group_name':        s['group_name'],
          'study_activity_id': s['activity_id'],
          'activity_name':     s['activity_name'],
          'start_time':        s['created_at'],
          'end_time':          s['created_at'],
          'review_items_count': s['review_items_count'],
          'correct_count':     0,
          'wrong_count':       0,
        } for s in sessions],
      })
    except Exception as e:
      return jsonify({"error": str(e)}), 500

  @app.route('/api/study_sessions/<int:id>', methods=['GET'])
  @cross_origin()
  def get_study_session(id):
    try:
      cursor = app.db.cursor()
      cursor.execute('''
        SELECT ss.id, ss.group_id, g.name as group_name,
               sa.id as activity_id, sa.name as activity_name, ss.created_at,
               COUNT(wri.id) as review_items_count
        FROM study_sessions ss
        JOIN groups g ON g.id = ss.group_id
        JOIN study_activities sa ON sa.id = ss.study_activity_id
        LEFT JOIN word_review_items wri ON wri.study_session_id = ss.id
        WHERE ss.id = ?
        GROUP BY ss.id
      ''', (id,))
      session = cursor.fetchone()
      if not session:
        return jsonify({"error": "Study session not found"}), 404

      cursor.execute('''
        SELECT
          COALESCE(SUM(CASE WHEN correct = 1 THEN 1 ELSE 0 END), 0) as correct_count,
          COALESCE(SUM(CASE WHEN correct = 0 THEN 1 ELSE 0 END), 0) as wrong_count,
          COUNT(*) as review_items_count
        FROM word_review_items WHERE study_session_id = ?
      ''', (id,))
      counts = cursor.fetchone()

      return jsonify({
        "id":                session["id"],
        "activity_name":     session["activity_name"],
        "group_id":          session["group_id"],
        "group_name":        session["group_name"],
        "study_activity_id": session["activity_id"],
        "start_time":        session["created_at"],
        "end_time":          session["created_at"],
        "review_items_count": counts["review_items_count"],
        "correct_count":     counts["correct_count"],
        "wrong_count":       counts["wrong_count"],
      })
    except Exception as e:
      return jsonify({"error": str(e)}), 500

  @app.route('/api/study_sessions/<int:id>/words', methods=['GET'])
  @cross_origin()
  def get_study_session_words(id):
    try:
      cursor   = app.db.cursor()
      page     = request.args.get('page', 1, type=int)
      per_page = request.args.get('per_page', 100, type=int)
      offset   = (page - 1) * per_page

      cursor.execute('SELECT id FROM study_sessions WHERE id = ?', (id,))
      if not cursor.fetchone():
        return jsonify({"error": "Study session not found"}), 404

      cursor.execute('SELECT COUNT(*) as cnt FROM word_review_items WHERE study_session_id = ?', (id,))
      total       = cursor.fetchone()['cnt']
      total_pages = math.ceil(total / per_page) if per_page else 1

      cursor.execute('''
        SELECT wri.id, wri.word_id, w.bangla, w.banglish, w.english,
               wri.correct, wri.created_at
        FROM word_review_items wri
        JOIN words w ON w.id = wri.word_id
        WHERE wri.study_session_id = ?
        ORDER BY wri.created_at DESC
        LIMIT ? OFFSET ?
      ''', (id, per_page, offset))
      rows = cursor.fetchall()

      return jsonify({
        "pagination": {"page": page, "per_page": per_page, "total": total, "total_pages": total_pages},
        "items": [{
          "id":        row["id"],
          "word_id":   row["word_id"],
          "bangla":    row["bangla"],
          "banglish":  row["banglish"],
          "english":   row["english"],
          "correct":   bool(row["correct"]),
          "timestamp": row["created_at"],
        } for row in rows],
      })
    except Exception as e:
      return jsonify({"error": str(e)}), 500

  @app.route('/api/study_sessions/<int:id>/review_items', methods=['POST'])
  @cross_origin()
  def add_review_item(id):
    try:
      cursor  = app.db.cursor()
      payload = request.get_json(silent=True) or {}
      word_id = payload.get("word_id")
      correct = payload.get("correct")

      if word_id is None or correct is None:
        return jsonify({"error": "word_id and correct are required"}), 400

      cursor.execute('SELECT id FROM study_sessions WHERE id = ?', (id,))
      if cursor.fetchone() is None:
        return jsonify({"error": "Study session not found"}), 404

      cursor.execute('SELECT id FROM words WHERE id = ?', (word_id,))
      if cursor.fetchone() is None:
        return jsonify({"error": "Word not found"}), 404

      correct_int = 1 if bool(correct) else 0
      cursor.execute(
        "INSERT INTO word_review_items (word_id, study_session_id, correct) VALUES (?, ?, ?)",
        (word_id, id, correct_int),
      )

      cursor.execute('SELECT id FROM word_reviews WHERE word_id = ?', (word_id,))
      existing = cursor.fetchone()
      if existing is None:
        cursor.execute(
          "INSERT INTO word_reviews (word_id, correct_count, wrong_count) VALUES (?, ?, ?)",
          (word_id, 1 if correct_int == 1 else 0, 1 if correct_int == 0 else 0),
        )
      else:
        if correct_int == 1:
          cursor.execute(
            "UPDATE word_reviews SET correct_count = correct_count + 1, last_reviewed = CURRENT_TIMESTAMP WHERE word_id = ?",
            (word_id,),
          )
        else:
          cursor.execute(
            "UPDATE word_reviews SET wrong_count = wrong_count + 1, last_reviewed = CURRENT_TIMESTAMP WHERE word_id = ?",
            (word_id,),
          )

      app.db.commit()
      return jsonify({"success": True})
    except Exception as e:
      return jsonify({"error": str(e)}), 500

  @app.route('/api/study_sessions/reset_history', methods=['POST'])
  @cross_origin(supports_credentials=True)
  @login_required
  def reset_study_sessions():
    try:
      cursor = app.db.cursor()
      cursor.execute('DELETE FROM word_review_items')
      cursor.execute('DELETE FROM study_sessions')
      app.db.commit()
      return jsonify({"success": True, "message": "History reset successfully"}), 200
    except Exception as e:
      return jsonify({"error": str(e)}), 500
