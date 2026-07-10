"""
routes/adventure.py — বাংলা অ্যাডভেঞ্চার: XP award for finished scenarios.

The text-adventure game is frontend-only and offline-first; this endpoint is
its single optional backend touchpoint. On finishing a scenario the client
reports the score and the authoritative progress system records the XP
(xp_history row + users.total_xp bump) so it shows on the Dashboard.

Deliberately does NOT touch streak logic: streaks are driven by answered
daily_practice_items (see routes/practice.py), and a story game shouldn't
mint practice days.
"""
from flask import jsonify, request
from flask_cors import cross_origin

from lib.auth import login_required
from lib.timeutil import now_dhaka

# Same rate as the practice engine's PRACTICE_XP_CORRECT.
XP_PER_CORRECT = 5
# Sanity cap: no scenario has anywhere near this many beats.
MAX_BEATS = 30


def load(app):
    @app.route('/api/adventure/complete', methods=['POST'])
    @cross_origin(supports_credentials=True)
    @login_required
    def adventure_complete():
        try:
            payload = request.get_json(silent=True) or {}
            scenario_id = str(payload.get('scenario_id') or '').strip()
            try:
                correct = int(payload.get('correct'))
                total = int(payload.get('total'))
            except (TypeError, ValueError):
                return jsonify({'error': 'correct and total must be integers'}), 400

            if not scenario_id:
                return jsonify({'error': 'scenario_id is required'}), 400
            if not (0 <= correct <= total <= MAX_BEATS):
                return jsonify({'error': f'scores out of range (0 <= correct <= total <= {MAX_BEATS})'}), 400

            user_id = request.current_user['id']
            xp = correct * XP_PER_CORRECT

            cursor = app.db.cursor()
            if xp > 0:
                cursor.execute('''
                    INSERT INTO xp_history (user_id, delta, reason, ref_type, ref_id, created_at)
                    VALUES (?, ?, 'adventure_complete', 'adventure', NULL, ?)
                ''', (user_id, xp, now_dhaka().isoformat()))
                cursor.execute(
                    'UPDATE users SET total_xp = COALESCE(total_xp, 0) + ? WHERE id = ?',
                    (xp, user_id),
                )
                app.db.commit()

            cursor.execute('SELECT total_xp FROM users WHERE id = ?', (user_id,))
            row = cursor.fetchone()

            return jsonify({
                'success': True,
                'scenario_id': scenario_id,
                'xp_awarded': xp,
                'total_xp': row['total_xp'] if row else None,
            })
        except Exception as exc:
            return jsonify({'error': str(exc)}), 500
