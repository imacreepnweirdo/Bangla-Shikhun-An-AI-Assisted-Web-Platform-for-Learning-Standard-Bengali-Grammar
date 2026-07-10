import re

import jwt
from flask import jsonify, request
from flask_cors import cross_origin
from werkzeug.security import check_password_hash, generate_password_hash

from lib.auth import (
    decode_token, issue_access_token, issue_refresh_token,
    login_required, user_to_dict, resolve_track_id,
    select_user_with_track,
)

EMAIL_RE = re.compile(r'^[^@\s]+@[^@\s]+\.[^@\s]+$')
VALID_GOALS = {'student', 'job', 'general'}
REFRESH_COOKIE = 'refresh_token'


def _set_refresh_cookie(response, app, token):
    response.set_cookie(
        REFRESH_COOKIE,
        token,
        httponly=True,
        secure=app.config.get('COOKIE_SECURE', False),
        samesite='Lax',
        max_age=app.config['JWT_REFRESH_TTL_DAYS'] * 24 * 60 * 60,
        path='/api/auth',
    )


def _auth_payload(app, user_row):
    access = issue_access_token(app, user_row)
    refresh = issue_refresh_token(app, user_row)
    resp = jsonify({"user": user_to_dict(user_row), "access_token": access})
    _set_refresh_cookie(resp, app, refresh)
    return resp


def load(app):
    @app.route('/api/auth/register', methods=['POST'])
    @cross_origin(supports_credentials=True)
    def register():
        payload = request.get_json(silent=True) or {}
        name = (payload.get('name') or '').strip()
        email = (payload.get('email') or '').strip().lower()
        password = payload.get('password') or ''
        goal = payload.get('goal')
        klass = payload.get('klass')

        if not name or not email or not password:
            return jsonify({"error": "নাম, ইমেইল ও পাসওয়ার্ড পূরণ করুন।"}), 400
        if not EMAIL_RE.match(email):
            return jsonify({"error": "সঠিক ইমেইল ঠিকানা দিন।"}), 400
        if len(password) < 6:
            return jsonify({"error": "পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।"}), 400
        if goal not in VALID_GOALS:
            return jsonify({"error": "আপনার লক্ষ্য নির্বাচন করুন।"}), 400

        cursor = app.db.cursor()
        cursor.execute('SELECT id FROM users WHERE email = ?', (email,))
        if cursor.fetchone() is not None:
            return jsonify({"error": "এই ইমেইল দিয়ে ইতিমধ্যে একটি অ্যাকাউন্ট আছে।"}), 409

        track_id = resolve_track_id(cursor, goal, klass if goal == 'student' else None)
        cursor.execute('''
            INSERT INTO users (name, email, password_hash, role, goal, klass, track_id)
            VALUES (?, ?, ?, 'user', ?, ?, ?)
        ''', (
            name, email, generate_password_hash(password), goal,
            klass if goal == 'student' else None,
            track_id,
        ))
        app.db.commit()

        user_row = select_user_with_track(cursor, cursor.lastrowid)
        return _auth_payload(app, user_row), 201

    @app.route('/api/auth/login', methods=['POST'])
    @cross_origin(supports_credentials=True)
    def login():
        payload = request.get_json(silent=True) or {}
        email = (payload.get('email') or '').strip().lower()
        password = payload.get('password') or ''

        cursor = app.db.cursor()
        cursor.execute("SELECT * FROM users WHERE email = ? AND role = 'user'", (email,))
        user_row = cursor.fetchone()
        if user_row is None or not check_password_hash(user_row['password_hash'], password):
            return jsonify({"error": "ইমেইল বা পাসওয়ার্ড সঠিক নয়।"}), 401

        cursor.execute("UPDATE users SET last_active_at = datetime('now') WHERE id = ?", (user_row['id'],))
        app.db.commit()
        user_row = select_user_with_track(cursor, user_row['id'])
        return _auth_payload(app, user_row)

    @app.route('/api/auth/admin-login', methods=['POST'])
    @cross_origin(supports_credentials=True)
    def admin_login():
        payload = request.get_json(silent=True) or {}
        email = (payload.get('email') or '').strip().lower()
        password = payload.get('password') or ''

        cursor = app.db.cursor()
        cursor.execute("SELECT * FROM users WHERE email = ? AND role = 'admin'", (email,))
        user_row = cursor.fetchone()
        if user_row is None or not check_password_hash(user_row['password_hash'], password):
            return jsonify({"error": "প্রশাসক তথ্য সঠিক নয়।"}), 401

        cursor.execute("UPDATE users SET last_active_at = datetime('now') WHERE id = ?", (user_row['id'],))
        app.db.commit()
        user_row = select_user_with_track(cursor, user_row['id'])
        return _auth_payload(app, user_row)

    @app.route('/api/auth/refresh', methods=['POST'])
    @cross_origin(supports_credentials=True)
    def refresh():
        token = request.cookies.get(REFRESH_COOKIE)
        if not token:
            return jsonify({"error": "No refresh token"}), 401
        try:
            decoded = decode_token(app, token, 'refresh')
        except jwt.PyJWTError:
            return jsonify({"error": "Invalid or expired refresh token"}), 401

        cursor = app.db.cursor()
        user_row = select_user_with_track(cursor, int(decoded['sub']))
        if user_row is None:
            return jsonify({"error": "User not found"}), 401

        return _auth_payload(app, user_row)

    @app.route('/api/auth/logout', methods=['POST'])
    @cross_origin(supports_credentials=True)
    def logout():
        resp = jsonify({"success": True})
        resp.set_cookie(REFRESH_COOKIE, '', expires=0, path='/api/auth')
        return resp

    @app.route('/api/auth/me', methods=['GET'])
    @cross_origin(supports_credentials=True)
    @login_required
    def me():
        return jsonify({"user": user_to_dict(request.current_user)})
