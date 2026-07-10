from flask import request, jsonify
from flask_cors import cross_origin
import json
import math
import os

from lib.auth import admin_required

def load(app):
  def _safe_int(value, default):
    try:
      return int(value)
    except Exception:
      return default

  def _map_sort_column(sort_by: str) -> str:
    mapping = {
      "bangla":          "w.bangla",
      "banglish":        "w.banglish",
      # legacy aliases kept so old bookmarks still work
      "bengali":         "w.bangla",
      "transliteration": "w.banglish",
      "english":         "w.english",
      "correct_count":   "correct_count",
      "wrong_count":     "wrong_count",
    }
    return mapping.get(sort_by, "w.bangla")

  @app.route('/api/words', methods=['GET'])
  @cross_origin()
  def get_words():
    try:
      cursor = app.db.cursor()

      page     = max(1, _safe_int(request.args.get("page", 1), 1))
      per_page = max(1, _safe_int(request.args.get("per_page", 100), 100))
      offset   = (page - 1) * per_page

      sort_by = request.args.get("sort_by", "bangla")
      order   = request.args.get("order", "asc").lower()
      if order not in ["asc", "desc"]:
        order = "asc"
      sort_column = _map_sort_column(sort_by)

      cursor.execute("SELECT COUNT(*) as cnt FROM words")
      total       = cursor.fetchone()["cnt"]
      total_pages = math.ceil(total / per_page) if per_page else 1

      cursor.execute(f'''
        SELECT
          w.id,
          w.bangla,
          w.banglish,
          w.english,
          w.part_of_speech,
          w.grammar_tags,
          COALESCE(r.correct_count, 0) AS correct_count,
          COALESCE(r.wrong_count,   0) AS wrong_count
        FROM words w
        LEFT JOIN word_reviews r ON w.id = r.word_id
        ORDER BY {sort_column} {order}
        LIMIT ? OFFSET ?
      ''', (per_page, offset))

      words = cursor.fetchall()
      items = []
      for word in words:
        items.append({
          "id":           word["id"],
          "bangla":       word["bangla"],
          "banglish":     word["banglish"],
          "english":      word["english"],
          "part_of_speech": word["part_of_speech"],
          "grammar_tags": json.loads(word["grammar_tags"]) if word["grammar_tags"] else [],
          "correct_count": word["correct_count"],
          "wrong_count":   word["wrong_count"],
        })

      return jsonify({
        "pagination": {
          "page":        page,
          "per_page":    per_page,
          "total":       total,
          "total_pages": total_pages,
        },
        "items": items,
      })

    except Exception as e:
      return jsonify({"error": str(e)}), 500

  @app.route('/api/words/<int:word_id>', methods=['GET'])
  @cross_origin()
  def get_word(word_id):
    try:
      cursor = app.db.cursor()

      cursor.execute('''
        SELECT
          w.id, w.bangla, w.banglish, w.english,
          w.part_of_speech, w.grammar_tags, w.audio_url, w.phonetic_hint,
          COALESCE(r.correct_count, 0) AS correct_count,
          COALESCE(r.wrong_count,   0) AS wrong_count,
          GROUP_CONCAT(DISTINCT g.id || '::' || g.name) as groups
        FROM words w
        LEFT JOIN word_reviews r  ON w.id = r.word_id
        LEFT JOIN word_groups wg  ON w.id = wg.word_id
        LEFT JOIN groups g        ON wg.group_id = g.id
        WHERE w.id = ?
        GROUP BY w.id
      ''', (word_id,))

      word = cursor.fetchone()
      if not word:
        return jsonify({"error": "Word not found"}), 404

      groups = []
      if word["groups"]:
        for part in word["groups"].split(','):
          gid, gname = part.split('::')
          groups.append({"id": int(gid), "name": gname})

      return jsonify({
        "id":             word["id"],
        "bangla":         word["bangla"],
        "banglish":       word["banglish"],
        "english":        word["english"],
        "part_of_speech": word["part_of_speech"],
        "grammar_tags":   json.loads(word["grammar_tags"]) if word["grammar_tags"] else [],
        "audio_url":      word["audio_url"],
        "phonetic_hint":  word["phonetic_hint"],
        "correct_count":  word["correct_count"],
        "wrong_count":    word["wrong_count"],
        "groups":         groups,
      })

    except Exception as e:
      return jsonify({"error": str(e)}), 500

  # Dev helper: wipe vocab and re-import conversational seed
  @app.route('/api/admin/reset_bangla_vocab', methods=['POST'])
  @cross_origin(supports_credentials=True)
  @admin_required
  def reset_bangla_vocab():
    try:
      if os.getenv("FLASK_ENV") not in {"development", "dev"}:
        return jsonify({"error": "Not allowed"}), 403
      if (request.args.get("confirm") or "").strip().lower() != "yes":
        return jsonify({"error": "Add ?confirm=yes"}), 400

      cursor = app.db.cursor()
      cursor.execute("DELETE FROM word_review_items")
      cursor.execute("DELETE FROM word_reviews")
      cursor.execute("DELETE FROM word_groups")
      cursor.execute("DELETE FROM words")
      cursor.execute("DELETE FROM groups")
      app.db.commit()

      rel_seed = "seed/data_bangla_conversational.json"
      try:
        app.db.import_word_json(cursor=cursor, group_name="Basic Bangla Vocabulary", data_json_path=rel_seed)
      except Exception as exc:
        return jsonify({"error": "Failed to import seed words", "details": str(exc)}), 500

      return jsonify({"status": "success"})
    except Exception as e:
      return jsonify({"error": str(e)}), 500
