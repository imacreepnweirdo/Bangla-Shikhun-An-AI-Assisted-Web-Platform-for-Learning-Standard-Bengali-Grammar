from flask import jsonify, request
from flask_cors import cross_origin
import math

def load(app):
    def _activity_defaults(name: str):
        # DB only stores name/url/preview_url right now; frontend expects richer fields.
        defaults = {
            "Typing Tutor": {
                "description": "বাংলা শব্দ টাইপ করুন এবং নির্ভুলতা ও ব্যাকরণে রিয়েল-টাইম প্রতিক্রিয়া পান।",
                "release_date": "2026",
                "average_duration": 10,
                "focus": "টাইপিং ও বানান",
            },
            "Flashcards": {
                "description": "ইন্টারেক্টিভ ফ্ল্যাশকার্ড সেট দিয়ে নতুন শব্দভাণ্ডার শিখুন।",
                "release_date": "2026",
                "average_duration": 15,
                "focus": "শব্দভাণ্ডার",
            },
            "Grammar Drills": {
                "description": "বাংলা ব্যাকরণ ধারণা যেমন সমাস, সন্ধি এবং আরও অনেক কিছু অনুশীলন করুন।",
                "release_date": "2026",
                "average_duration": 12,
                "focus": "ব্যাকরণ",
            },
            "Quiz": {
                "description": "বহুনির্বাচনী এবং শূন্যস্থান পূরণের প্রশ্নের মাধ্যমে আপনার জ্ঞান পরীক্ষা করুন।",
                "release_date": "2026",
                "average_duration": 8,
                "focus": "মূল্যায়ন",
            },
            "Dictation": {
                "description": "বাংলা বাক্য শুনুন এবং আপনি যা শুনেন তা টাইপ করুন।",
                "release_date": "2026",
                "average_duration": 10,
                "focus": "শ্রবণ ও উচ্চারণ",
            },
            "সমাস বিশ্লেষণ": {
                "description": "বাংলা সমাসের সব ধরনের উদাহরণ শিখুন এবং দ্বন্দ্ব, তৎপুরুষ, কর্মধারয় ও বহুব্রীহি সমাস বুঝুন।",
                "release_date": "2026",
                "average_duration": 15,
                "focus": "সমাস ও রচনা বিশ্লেষণ",
            },
        }
        return defaults.get(name, {
            "description": "এই অধ্যয়ন কার্যক্রমের সাথে অনুশীলন করুন।",
            "release_date": "2026",
            "average_duration": 10,
            "focus": "অনুশীলন",
        })

    @app.route('/api/study_activities', methods=['GET'])
    @cross_origin()
    def get_study_activities():
        cursor = app.db.cursor()
        cursor.execute('SELECT id, name, url, preview_url FROM study_activities ORDER BY id')
        activities = cursor.fetchall()
        
        results = []
        for activity in activities:
            meta = _activity_defaults(activity['name'])
            results.append({
                "id": activity["id"],
                "name": activity["name"],
                "description": meta["description"],
                "url": activity["url"],
                "preview_url": activity["preview_url"] or "",
                "release_date": meta["release_date"],
                "average_duration": meta["average_duration"],
                "focus": meta["focus"],
            })
        return jsonify(results)

    @app.route('/api/study_activities/<int:id>', methods=['GET'])
    @cross_origin()
    def get_study_activity(id):
        cursor = app.db.cursor()
        cursor.execute('SELECT id, name, url, preview_url FROM study_activities WHERE id = ?', (id,))
        activity = cursor.fetchone()
        
        if not activity:
            return jsonify({'error': 'Activity not found'}), 404
            
        meta = _activity_defaults(activity['name'])
        return jsonify({
            "id": activity["id"],
            "name": activity["name"],
            "description": meta["description"],
            "url": activity["url"],
            "preview_url": activity["preview_url"] or "",
            "release_date": meta["release_date"],
            "average_duration": meta["average_duration"],
            "focus": meta["focus"],
        })

    @app.route('/api/study_activities/<int:id>/study_sessions', methods=['GET'])
    @cross_origin()
    def get_study_activity_sessions(id):
        cursor = app.db.cursor()
        
        # Verify activity exists
        cursor.execute('SELECT id FROM study_activities WHERE id = ?', (id,))
        if not cursor.fetchone():
            return jsonify({'error': 'Activity not found'}), 404

        # Get pagination parameters
        page = request.args.get('page', 1, type=int)
        per_page = request.args.get('per_page', 100, type=int)
        offset = (page - 1) * per_page

        # Get total count
        cursor.execute('''
            SELECT COUNT(*) as count 
            FROM study_sessions ss
            JOIN groups g ON g.id = ss.group_id
            WHERE ss.study_activity_id = ?
        ''', (id,))
        total_count = cursor.fetchone()['count']
        total_pages = math.ceil(total_count / per_page) if per_page else 1

        # Get paginated sessions
        cursor.execute('''
            SELECT 
                ss.id,
                ss.group_id,
                g.name as group_name,
                sa.name as activity_name,
                ss.created_at,
                ss.study_activity_id as activity_id,
                COUNT(wri.id) as review_items_count
            FROM study_sessions ss
            JOIN groups g ON g.id = ss.group_id
            JOIN study_activities sa ON sa.id = ss.study_activity_id
            LEFT JOIN word_review_items wri ON wri.study_session_id = ss.id
            WHERE ss.study_activity_id = ?
            GROUP BY ss.id, ss.group_id, g.name, sa.name, ss.created_at, ss.study_activity_id
            ORDER BY ss.created_at DESC
            LIMIT ? OFFSET ?
        ''', (id, per_page, offset))
        sessions = cursor.fetchall()

        return jsonify({
            "pagination": {
                "page": page,
                "per_page": per_page,
                "total": total_count,
                "total_pages": total_pages,
            },
            "items": [{
                'id': session['id'],
                'group_id': session['group_id'],
                'group_name': session['group_name'],
                'study_activity_id': session['activity_id'],
                'activity_name': session['activity_name'],
                'start_time': session['created_at'],
                'end_time': session['created_at'],  # For now, just use the same time since we don't track end time
                'review_items_count': session['review_items_count'],
                'correct_count': 0,
                'wrong_count': 0,
            } for session in sessions],
        })

    @app.route('/api/study_activities/<int:id>/launch', methods=['GET'])
    @cross_origin()
    def get_study_activity_launch_data(id):
        cursor = app.db.cursor()
        
        # Get activity details
        cursor.execute('SELECT id, name, url, preview_url FROM study_activities WHERE id = ?', (id,))
        activity = cursor.fetchone()
        
        if not activity:
            return jsonify({'error': 'Activity not found'}), 404
        
        # Get available groups
        cursor.execute('SELECT id, name FROM groups')
        groups = cursor.fetchall()
        
        meta = _activity_defaults(activity['name'])
        return jsonify({
            "activity": {
                "id": activity["id"],
                "name": activity["name"],
                "description": meta["description"],
                "url": activity["url"],
                "preview_url": activity["preview_url"] or "",
                "release_date": meta["release_date"],
                "average_duration": meta["average_duration"],
                "focus": meta["focus"],
            },
            "groups": [{
                "id": group["id"],
                "name": group["name"],
                "words_count": group.get("words_count", None),
            } for group in groups],
        })
