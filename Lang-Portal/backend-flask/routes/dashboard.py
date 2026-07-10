from flask import jsonify, request
from flask_cors import cross_origin
from datetime import datetime, timedelta
import math
import sqlite3

from lib.auth import login_required
from lib.timeutil import now_dhaka, today_dhaka


def normalize_calendar_date(value):
    if not value:
        return None
    text = str(value).strip()
    if 'T' in text:
        text = text.split('T', 1)[0]
    if ' ' in text:
        text = text.split(' ', 1)[0]
    return text


def get_track_lesson_count(cursor, user_id):
    cursor.execute('SELECT track_id FROM users WHERE id = ?', (user_id,))
    user_row = cursor.fetchone()
    if not user_row or not user_row['track_id']:
        cursor.execute('SELECT COUNT(*) as total FROM lessons')
        return cursor.fetchone()['total']

    cursor.execute('SELECT min_level, max_level FROM tracks WHERE id = ?', (user_row['track_id'],))
    track = cursor.fetchone()
    if not track:
        cursor.execute('SELECT COUNT(*) as total FROM lessons')
        return cursor.fetchone()['total']

    cursor.execute('''
        SELECT COUNT(*) as total
        FROM lessons l
        JOIN track_units tu ON l.unit_id = tu.unit_id
        WHERE tu.track_id = ?
          AND l.level BETWEEN ? AND ?
    ''', (user_row['track_id'], track['min_level'], track['max_level']))
    return cursor.fetchone()['total']


def get_weekly_activity(cursor, user_id):
    today = datetime.fromisoformat(today_dhaka()).date()
    week_start = today - timedelta(days=6)
    cursor.execute('''
        SELECT ds.session_date,
               COUNT(dpi.id) AS answered_count
        FROM daily_sessions ds
        LEFT JOIN daily_practice_items dpi
          ON dpi.daily_session_id = ds.id
         AND dpi.answered_at IS NOT NULL
        WHERE ds.user_id = ?
          AND ds.session_date >= ?
        GROUP BY ds.session_date
    ''', (user_id, week_start.isoformat()))

    rows = {row['session_date']: max(1, row['answered_count'] or 0) for row in cursor.fetchall()}
    result = []
    for i in range(7):
        day = (week_start + timedelta(days=i)).isoformat()
        result.append({
            'date': day,
            'items_answered': rows.get(day, 0),
        })
    return result


def get_due_review_count(cursor, user_id):
    now = now_dhaka().isoformat()
    cursor.execute('SELECT COUNT(*) as due FROM user_reviews WHERE user_id = ? AND next_review_at <= ?', (user_id, now))
    return cursor.fetchone()['due']


def compute_longest_run(dates):
    """Longest run of consecutive calendar days ('YYYY-MM-DD' strings) in `dates`."""
    unique_dates = sorted({datetime.fromisoformat(d).date() for d in dates if d})
    if not unique_dates:
        return 0
    longest = 1
    current = 1
    for previous_date, current_date in zip(unique_dates, unique_dates[1:]):
        if current_date - previous_date == timedelta(days=1):
            current += 1
            longest = max(longest, current)
        else:
            current = 1
    return longest


def recompute_streak(cursor, user_id):
    cursor.execute('''
        SELECT DISTINCT ds.session_date
        FROM daily_sessions ds
        WHERE ds.user_id = ?
          AND (ds.status = 'completed'
               OR EXISTS (
                   SELECT 1 FROM daily_practice_items dpi
                   WHERE dpi.daily_session_id = ds.id
                     AND dpi.answered_at IS NOT NULL
               ))
        ORDER BY ds.session_date DESC
    ''', (user_id,))
    rows = [row['session_date'] for row in cursor.fetchall()]
    if not rows:
        current_streak = 0
    else:
        today = datetime.fromisoformat(today_dhaka()).date()
        yesterday = today - timedelta(days=1)
        first_date = datetime.fromisoformat(rows[0]).date()
        if first_date not in (today, yesterday):
            current_streak = 0
        else:
            current_streak = 1
            previous_date = first_date
            for date_text in rows[1:]:
                current_date = datetime.fromisoformat(date_text).date()
                if previous_date - current_date == timedelta(days=1):
                    current_streak += 1
                    previous_date = current_date
                else:
                    break

    cursor.execute('SELECT longest_streak FROM users WHERE id = ?', (user_id,))
    longest = cursor.fetchone()['longest_streak'] or 0
    longest = max(longest, current_streak)
    last_practice_date = rows[0] if rows else None
    cursor.execute('''
        UPDATE users
        SET current_streak = ?, longest_streak = ?, last_practice_date = ?
        WHERE id = ?
    ''', (current_streak, longest, last_practice_date, user_id))
    return current_streak


def get_progress_payload(cursor, user_id):
    lessons_completed = 0
    total_xp = 0
    current_streak = 0
    longest_streak = 0
    last_practice_date = None
    progress_imported_at = None

    cursor.execute('SELECT total_xp, current_streak, longest_streak, last_practice_date, progress_imported_at FROM users WHERE id = ?', (user_id,))
    user = cursor.fetchone()
    if user:
        total_xp = user['total_xp'] or 0
        current_streak = user['current_streak'] or 0
        longest_streak = user['longest_streak'] or 0
        last_practice_date = user['last_practice_date']
        progress_imported_at = user['progress_imported_at']

    cursor.execute('SELECT lesson_id FROM user_progress WHERE user_id = ? AND status = "completed" ORDER BY lesson_id ASC', (user_id,))
    done_lessons = [row['lesson_id'] for row in cursor.fetchall()]
    lessons_completed = len(done_lessons)

    cursor.execute('''
        SELECT lesson_id, score, total, xp_earned, COALESCE(last_attempted_at, first_completed_at) as date
        FROM user_progress
        WHERE user_id = ? AND status = 'completed'
        ORDER BY date DESC
    ''', (user_id,))
    lesson_history = [{
        'lessonId': row['lesson_id'],
        'date': row['date'],
        'score': row['score'] or 0,
        'total': row['total'] or 0,
        'xp': row['xp_earned'] or 0,
    } for row in cursor.fetchall()]

    cursor.execute('SELECT DISTINCT session_date FROM daily_sessions WHERE user_id = ? AND status = "completed" ORDER BY session_date DESC', (user_id,))
    streak_dates = [row['session_date'] for row in cursor.fetchall()]

    lessons_total_in_track = get_track_lesson_count(cursor, user_id)
    due_review_count = get_due_review_count(cursor, user_id)
    weekly_activity = get_weekly_activity(cursor, user_id)

    return {
        'total_xp': total_xp,
        'current_streak': current_streak,
        'longest_streak': longest_streak,
        'last_practice_date': last_practice_date,
        'doneLessons': done_lessons,
        'lessonHistory': lesson_history,
        'streakDates': streak_dates,
        'lessons_completed': lessons_completed,
        'lessons_total_in_track': lessons_total_in_track,
        'due_review_count': due_review_count,
        'weekly_activity': weekly_activity,
        'progress_imported_at': progress_imported_at,
    }


def load(app):
    # --- Bengali frontend contract endpoints ---
    @app.route('/api/dashboard/last_study_session', methods=['GET'])
    @cross_origin()
    def last_study_session():
        try:
            cursor = app.db.cursor()
            cursor.execute('''
                SELECT
                    ss.id,
                    ss.group_id,
                    g.name as group_name,
                    sa.name as activity_name,
                    ss.created_at as start_time,
                    ss.created_at as end_time,
                    COUNT(CASE WHEN wri.correct = 1 THEN 1 END) as correct_count,
                    COUNT(CASE WHEN wri.correct = 0 THEN 1 END) as wrong_count
                FROM study_sessions ss
                JOIN study_activities sa ON ss.study_activity_id = sa.id
                JOIN groups g ON g.id = ss.group_id
                LEFT JOIN word_review_items wri ON ss.id = wri.study_session_id
                GROUP BY ss.id
                ORDER BY ss.created_at DESC
                LIMIT 1
            ''')
            row = cursor.fetchone()
            if not row:
                return jsonify(None)
            return jsonify({
                "id": row["id"],
                "group_id": row["group_id"],
                "group_name": row["group_name"],
                "start_time": row["start_time"],
                "end_time": row["end_time"],
                "activity_name": row["activity_name"],
                "correct_count": row["correct_count"],
                "wrong_count": row["wrong_count"],
            })
        except Exception as e:
            return jsonify({"error": str(e)}), 500

    @app.route('/api/dashboard/study_progress', methods=['GET'])
    @cross_origin()
    def study_progress():
        try:
            cursor = app.db.cursor()
            cursor.execute('SELECT COUNT(*) as total_words FROM words')
            total_words = cursor.fetchone()["total_words"]

            cursor.execute('SELECT COUNT(DISTINCT word_id) as studied_words FROM word_review_items')
            studied_words = cursor.fetchone()["studied_words"]

            cursor.execute('''
                SELECT COUNT(DISTINCT word_id) as studied_words_trend
                FROM word_review_items
                WHERE created_at >= datetime('now', '-30 days')
            ''')
            studied_words_trend = cursor.fetchone()["studied_words_trend"]

            return jsonify({
                "total_words": total_words,
                "studied_words": studied_words,
                "studied_words_trend": studied_words_trend,
            })
        except Exception as e:
            return jsonify({"error": str(e)}), 500

    @app.route('/api/dashboard/quick_stats', methods=['GET'])
    @cross_origin()
    def quick_stats():
        try:
            cursor = app.db.cursor()

            cursor.execute('SELECT COUNT(*) as total_study_sessions FROM study_sessions')
            total_study_sessions = cursor.fetchone()["total_study_sessions"]

            cursor.execute('''
                SELECT COUNT(DISTINCT group_id) as total_active_groups
                FROM study_sessions
                WHERE created_at >= datetime('now', '-30 days')
            ''')
            total_active_groups = cursor.fetchone()["total_active_groups"]

            cursor.execute('''
                SELECT
                  COALESCE(SUM(CASE WHEN correct = 1 THEN 1 ELSE 0 END) * 1.0 / NULLIF(COUNT(*), 0), 0) as rate
                FROM word_review_items
            ''')
            success_rate = (cursor.fetchone()["rate"] or 0) * 100.0

            cursor.execute('''
                WITH rates AS (
                    SELECT
                        COALESCE(SUM(CASE WHEN correct = 1 THEN 1 ELSE 0 END) * 1.0 / NULLIF(COUNT(*), 0), 0) as rate,
                        'last' as bucket
                    FROM word_review_items
                    WHERE created_at >= datetime('now', '-30 days')

                    UNION ALL

                    SELECT
                        COALESCE(SUM(CASE WHEN correct = 1 THEN 1 ELSE 0 END) * 1.0 / NULLIF(COUNT(*), 0), 0) as rate,
                        'prev' as bucket
                    FROM word_review_items
                    WHERE created_at < datetime('now', '-30 days')
                      AND created_at >= datetime('now', '-60 days')
                )
                SELECT
                    MAX(CASE WHEN bucket='last' THEN rate END) as last_rate,
                    MAX(CASE WHEN bucket='prev' THEN rate END) as prev_rate
                FROM rates
            ''')
            rates = cursor.fetchone()
            success_rate_trend = ((rates["last_rate"] or 0) - (rates["prev_rate"] or 0)) * 100.0

            return jsonify({
                "success_rate": success_rate,
                "success_rate_trend": success_rate_trend,
                "total_study_sessions": total_study_sessions,
                "total_active_groups": total_active_groups,
            })
        except Exception as e:
            return jsonify({"error": str(e)}), 500

    @app.route('/api/progress', methods=['GET'])
    @cross_origin(supports_credentials=True)
    @login_required
    def get_progress_dashboard():
        try:
            cursor = app.db.cursor()
            payload = get_progress_payload(cursor, request.current_user['id'])
            return jsonify(payload)
        except Exception as e:
            return jsonify({"error": str(e)}), 500

    @app.route('/api/progress/import', methods=['POST'])
    @cross_origin(supports_credentials=True)
    @login_required
    def import_progress():
        try:
            cursor = app.db.cursor()
            user_id = request.current_user['id']

            cursor.execute('SELECT progress_imported_at FROM users WHERE id = ?', (user_id,))
            existing = cursor.fetchone()
            if existing and existing['progress_imported_at']:
                return jsonify({"success": True, "imported": False, "progress_imported_at": existing['progress_imported_at']}), 200

            # Atomically claim the import so two near-simultaneous requests (e.g. a
            # double-fired client effect) can't both pass the check above and race
            # each other into inserting duplicate user_progress/xp_history rows.
            claim_timestamp = now_dhaka().isoformat()
            cursor.execute(
                'UPDATE users SET progress_imported_at = ? WHERE id = ? AND progress_imported_at IS NULL',
                (claim_timestamp, user_id),
            )
            app.db.commit()
            if cursor.rowcount == 0:
                cursor.execute('SELECT progress_imported_at FROM users WHERE id = ?', (user_id,))
                existing = cursor.fetchone()
                return jsonify({"success": True, "imported": False, "progress_imported_at": existing['progress_imported_at']}), 200

            try:
                return _do_import_progress(app, cursor, user_id, claim_timestamp)
            except sqlite3.IntegrityError:
                # Lost a fine-grained race against another in-flight import for this
                # same user (e.g. a duplicate user_progress row) — someone else's
                # request is completing the same import, so treat this as a no-op
                # rather than surfacing a 500 to the client.
                app.db.get().rollback()
                cursor.execute('SELECT progress_imported_at FROM users WHERE id = ?', (user_id,))
                existing = cursor.fetchone()
                return jsonify({
                    "success": True,
                    "imported": False,
                    "progress_imported_at": existing['progress_imported_at'] if existing else claim_timestamp,
                }), 200
        except Exception as e:
            return jsonify({'error': str(e)}), 500

    def _do_import_progress(app, cursor, user_id, claim_timestamp):
            payload = request.get_json(silent=True) or {}
            done_lessons = payload.get('doneLessons') or []
            lesson_history = payload.get('lessonHistory') or []
            streak_dates = payload.get('streakDates') or []
            total_xp = int(payload.get('totalXP') or 0)

            migrated_dates = set()
            for raw_date in streak_dates:
                normalized = normalize_calendar_date(raw_date)
                if normalized:
                    migrated_dates.add(normalized)

            xp_history_sum = 0
            for entry in lesson_history:
                lesson_id = int(entry.get('lessonId') or 0)
                score = int(entry.get('score') or 0)
                total = int(entry.get('total') or 0)
                xp = int(entry.get('xp') or 0)
                date_text = normalize_calendar_date(entry.get('date'))
                if date_text:
                    migrated_dates.add(date_text)

                cursor.execute('SELECT id FROM lessons WHERE id = ?', (lesson_id,))
                if cursor.fetchone() is None:
                    continue

                cursor.execute('SELECT id FROM user_progress WHERE user_id = ? AND lesson_id = ?', (user_id, lesson_id))
                existing_progress = cursor.fetchone()
                if existing_progress is None:
                    cursor.execute('''
                        INSERT INTO user_progress (user_id, lesson_id, status, score, total, xp_earned, attempts, first_completed_at, last_attempted_at)
                        VALUES (?, ?, 'completed', ?, ?, ?, 1, ?, ?)
                    ''', (
                        user_id, lesson_id, score, total, xp, date_text or today_dhaka(), date_text or today_dhaka()
                    ))
                else:
                    cursor.execute('''
                        UPDATE user_progress
                        SET status = 'completed', score = ?, total = ?, xp_earned = ?, attempts = ?, last_attempted_at = ?
                        WHERE id = ?
                    ''', (
                        score, total, xp, max(1, int(entry.get('attempts') or 1)), date_text or today_dhaka(), existing_progress['id']
                    ))

                created_at = f"{date_text} 00:00:00" if date_text else f"{today_dhaka()} 00:00:00"
                cursor.execute('''
                    INSERT INTO xp_history (user_id, delta, reason, ref_type, ref_id, created_at)
                    VALUES (?, ?, 'migration_import', 'lesson', ?, ?)
                ''', (user_id, xp, lesson_id, created_at))
                xp_history_sum += xp

            for lesson_id in set(int(lid) for lid in done_lessons if str(lid).isdigit()):
                cursor.execute('SELECT id FROM lessons WHERE id = ?', (lesson_id,))
                if cursor.fetchone() is None:
                    continue
                cursor.execute('SELECT id, status FROM user_progress WHERE user_id = ? AND lesson_id = ?', (user_id, lesson_id))
                progress_row = cursor.fetchone()
                if progress_row is None:
                    cursor.execute('''
                        INSERT INTO user_progress (user_id, lesson_id, status, first_completed_at, last_attempted_at)
                        VALUES (?, ?, 'completed', ?, ?)
                    ''', (user_id, lesson_id, today_dhaka(), today_dhaka()))
                elif progress_row['status'] != 'completed':
                    cursor.execute("UPDATE user_progress SET status = 'completed' WHERE id = ?", (progress_row['id'],))

            for session_date in sorted(migrated_dates):
                cursor.execute('SELECT id FROM daily_sessions WHERE user_id = ? AND session_date = ?', (user_id, session_date))
                if cursor.fetchone() is not None:
                    continue
                created_at = f"{session_date} 00:00:00"
                cursor.execute('''
                    INSERT INTO daily_sessions (user_id, session_date, target_size, status, created_at, completed_at, is_migrated)
                    VALUES (?, ?, 0, 'completed', ?, ?, 1)
                ''', (user_id, session_date, created_at, created_at))

            reconciled_total_xp = max(total_xp, xp_history_sum)
            cursor.execute('UPDATE users SET total_xp = ? WHERE id = ?', (reconciled_total_xp, user_id))
            app.db.commit()

            recompute_streak(cursor, user_id)

            # A past streak that later broke won't show up in recompute_streak's
            # "current streak" (which only looks back from today/yesterday), so
            # seed longest_streak with the best run across the full migrated history.
            historical_longest = compute_longest_run(migrated_dates)
            cursor.execute(
                'UPDATE users SET longest_streak = MAX(longest_streak, ?) WHERE id = ?',
                (historical_longest, user_id),
            )
            app.db.commit()

            return jsonify({
                'success': True,
                'imported': True,
                'progress_imported_at': claim_timestamp,
                'used_total_xp': reconciled_total_xp,
                'xp_history_sum': xp_history_sum,
            })

    @app.route('/api/dashboard/performance_graph', methods=['GET'])
    @cross_origin()
    def performance_graph():
        try:
            cursor = app.db.cursor()
            cursor.execute('''
                SELECT
                    strftime('%Y-%m-01', wri.created_at) as start_time,
                    COUNT(*) as review_items_count,
                    SUM(CASE WHEN wri.correct = 1 THEN 1 ELSE 0 END) as correct_count,
                    SUM(CASE WHEN wri.correct = 0 THEN 1 ELSE 0 END) as wrong_count
                FROM word_review_items wri
                GROUP BY strftime('%Y-%m', wri.created_at)
                ORDER BY start_time ASC
            ''')
            rows = cursor.fetchall()
            return jsonify([{
                "id": i + 1,
                "start_time": row["start_time"],
                "review_items_count": row["review_items_count"],
                "correct_count": row["correct_count"],
                "wrong_count": row["wrong_count"],
            } for i, row in enumerate(rows)])
        except Exception as e:
            return jsonify({"error": str(e)}), 500

    @app.route('/api/dashboard/full_reset', methods=['POST'])
    @cross_origin(supports_credentials=True)
    @login_required
    def full_reset():
        try:
            cursor = app.db.cursor()
            cursor.execute('DELETE FROM word_review_items')
            cursor.execute('DELETE FROM study_sessions')
            cursor.execute('DELETE FROM word_reviews')
            app.db.commit()
            return jsonify({"success": True, "message": "Full reset completed"}), 200
        except Exception as e:
            return jsonify({"error": str(e)}), 500

    @app.route('/api/dashboard/recent-session', methods=['GET'])
    @cross_origin()
    def get_recent_session():
        try:
            cursor = app.db.cursor()
            
            # Get the most recent study session with activity name and results
            cursor.execute('''
                SELECT 
                    ss.id,
                    ss.group_id,
                    sa.name as activity_name,
                    ss.created_at,
                    COUNT(CASE WHEN wri.correct = 1 THEN 1 END) as correct_count,
                    COUNT(CASE WHEN wri.correct = 0 THEN 1 END) as wrong_count
                FROM study_sessions ss
                JOIN study_activities sa ON ss.study_activity_id = sa.id
                LEFT JOIN word_review_items wri ON ss.id = wri.study_session_id
                GROUP BY ss.id
                ORDER BY ss.created_at DESC
                LIMIT 1
            ''')
            
            session = cursor.fetchone()
            
            if not session:
                return jsonify(None)
            
            return jsonify({
                "id": session["id"],
                "group_id": session["group_id"],
                "activity_name": session["activity_name"],
                "created_at": session["created_at"],
                "correct_count": session["correct_count"],
                "wrong_count": session["wrong_count"]
            })
            
        except Exception as e:
            return jsonify({"error": str(e)}), 500

    @app.route('/api/dashboard/stats', methods=['GET'])
    @cross_origin()
    def get_study_stats():
        try:
            cursor = app.db.cursor()
            
            # Get total vocabulary count
            cursor.execute('SELECT COUNT(*) as total_vocabulary FROM words')
            total_vocabulary = cursor.fetchone()["total_vocabulary"]

            # Get total unique words studied
            cursor.execute('''
                SELECT COUNT(DISTINCT word_id) as total_words
                FROM word_review_items wri
                JOIN study_sessions ss ON wri.study_session_id = ss.id
            ''')
            total_words = cursor.fetchone()["total_words"]
            
            # Get mastered words (words with >80% success rate and at least 5 attempts)
            cursor.execute('''
                WITH word_stats AS (
                    SELECT 
                        word_id,
                        COUNT(*) as total_attempts,
                        SUM(CASE WHEN correct = 1 THEN 1 ELSE 0 END) * 1.0 / COUNT(*) as success_rate
                    FROM word_review_items wri
                    JOIN study_sessions ss ON wri.study_session_id = ss.id
                    GROUP BY word_id
                    HAVING total_attempts >= 5
                )
                SELECT COUNT(*) as mastered_words
                FROM word_stats
                WHERE success_rate >= 0.8
            ''')
            mastered_words = cursor.fetchone()["mastered_words"]
            
            # Get overall success rate
            cursor.execute('''
                SELECT 
                    SUM(CASE WHEN correct = 1 THEN 1 ELSE 0 END) * 1.0 / COUNT(*) as success_rate
                FROM word_review_items wri
                JOIN study_sessions ss ON wri.study_session_id = ss.id
            ''')
            success_rate = cursor.fetchone()["success_rate"] or 0
            
            # Get total number of study sessions
            cursor.execute('SELECT COUNT(*) as total_sessions FROM study_sessions')
            total_sessions = cursor.fetchone()["total_sessions"]
            
            # Get number of groups with activity in the last 30 days
            cursor.execute('''
                SELECT COUNT(DISTINCT group_id) as active_groups
                FROM study_sessions
                WHERE created_at >= date('now', '-30 days')
            ''')
            active_groups = cursor.fetchone()["active_groups"]
            
            # Calculate current streak (consecutive days with at least one study session)
            cursor.execute('''
                WITH daily_sessions AS (
                    SELECT 
                        date(created_at) as study_date,
                        COUNT(*) as session_count
                    FROM study_sessions
                    GROUP BY date(created_at)
                ),
                streak_calc AS (
                    SELECT 
                        study_date,
                        julianday(study_date) - julianday(lag(study_date, 1) over (order by study_date)) as days_diff
                    FROM daily_sessions
                )
                SELECT COUNT(*) as streak
                FROM (
                    SELECT study_date
                    FROM streak_calc
                    WHERE days_diff = 1 OR days_diff IS NULL
                    ORDER BY study_date DESC
                )
            ''')
            current_streak = cursor.fetchone()["streak"]
            
            return jsonify({
                "total_vocabulary": total_vocabulary,
                "total_words_studied": total_words,
                "mastered_words": mastered_words,
                "success_rate": success_rate,
                "total_sessions": total_sessions,
                "active_groups": active_groups,
                "current_streak": current_streak
            })
            
        except Exception as e:
            return jsonify({"error": str(e)}), 500
