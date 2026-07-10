# -*- coding: utf-8 -*-
"""Tests for POST /api/adventure/complete (text-adventure XP award)."""
import pytest

from app import create_app
from lib.auth import issue_access_token


@pytest.fixture(scope='function')
def test_app(tmp_path, monkeypatch):
    db_path = tmp_path / 'test_words.db'
    config = {
        'DATABASE': str(db_path),
        'JWT_SECRET_KEY': 'test-secret',
        'JWT_ACCESS_TTL_MINUTES': 15,
        'JWT_REFRESH_TTL_DAYS': 30,
        'GEMINI_API_KEY': '',
        'GEMINI_ACCESS_TOKEN': '',
        'GEMINI_MODEL': 'gemini-2.5-flash',
        'COOKIE_SECURE': False,
        'FLASK_ENV': 'testing',
    }
    original_open = open
    def mock_open(filename, *args, **kwargs):
        if 'gemini_keys.json' in str(filename):
            raise FileNotFoundError("Mocked: gemini_keys.json not found in tests")
        return original_open(filename, *args, **kwargs)
    monkeypatch.setattr('builtins.open', mock_open)
    app = create_app(test_config=config)
    with app.app_context():
        app.db.init(app)
        yield app


def _learner(app, email='adv@example.com'):
    with app.app_context():
        cursor = app.db.cursor()
        cursor.execute(
            "INSERT INTO users (name, email, password_hash, role, created_at, last_active_at) "
            "VALUES ('Adv', ?, 'irrelevant', 'user', datetime('now'), datetime('now'))",
            (email,),
        )
        app.db.commit()
        cursor.execute('SELECT * FROM users WHERE email = ?', (email,))
        row = cursor.fetchone()
        return issue_access_token(app, row), row['id']


def _user_state(app, user_id):
    with app.app_context():
        cursor = app.db.cursor()
        cursor.execute(
            'SELECT total_xp, current_streak, longest_streak, last_practice_date FROM users WHERE id = ?',
            (user_id,),
        )
        return dict(cursor.fetchone())


def test_adventure_complete_awards_xp_without_touching_streak(test_app):
    token, user_id = _learner(test_app)
    client = test_app.test_client()
    before = _user_state(test_app, user_id)

    response = client.post(
        '/api/adventure/complete',
        json={'scenario_id': 'bazar', 'correct': 5, 'total': 6},
        headers={'Authorization': f'Bearer {token}'},
    )
    assert response.status_code == 200, response.get_json()
    data = response.get_json()
    assert data['xp_awarded'] == 25  # 5 correct * 5 XP
    assert data['total_xp'] == (before['total_xp'] or 0) + 25

    after = _user_state(test_app, user_id)
    assert after['total_xp'] == (before['total_xp'] or 0) + 25
    # Streak fields must be untouched — a story game doesn't mint practice days.
    assert after['current_streak'] == before['current_streak']
    assert after['longest_streak'] == before['longest_streak']
    assert after['last_practice_date'] == before['last_practice_date']

    with test_app.app_context():
        cursor = test_app.db.cursor()
        cursor.execute(
            "SELECT delta, reason, ref_type FROM xp_history WHERE user_id = ? AND reason = 'adventure_complete'",
            (user_id,),
        )
        rows = cursor.fetchall()
        assert len(rows) == 1
        assert rows[0]['delta'] == 25
        assert rows[0]['ref_type'] == 'adventure'
        # No daily session was created either.
        cursor.execute('SELECT COUNT(*) AS cnt FROM daily_sessions WHERE user_id = ?', (user_id,))
        assert cursor.fetchone()['cnt'] == 0


def test_adventure_complete_zero_correct_writes_nothing(test_app):
    token, user_id = _learner(test_app)
    client = test_app.test_client()

    response = client.post(
        '/api/adventure/complete',
        json={'scenario_id': 'train', 'correct': 0, 'total': 5},
        headers={'Authorization': f'Bearer {token}'},
    )
    assert response.status_code == 200
    assert response.get_json()['xp_awarded'] == 0

    with test_app.app_context():
        cursor = test_app.db.cursor()
        cursor.execute('SELECT COUNT(*) AS cnt FROM xp_history WHERE user_id = ?', (user_id,))
        assert cursor.fetchone()['cnt'] == 0


@pytest.mark.parametrize('body', [
    {'scenario_id': 'bazar', 'correct': 7, 'total': 6},    # correct > total
    {'scenario_id': 'bazar', 'correct': -1, 'total': 6},   # negative
    {'scenario_id': 'bazar', 'correct': 3, 'total': 99},   # absurd total
    {'scenario_id': '', 'correct': 3, 'total': 6},         # missing scenario
    {'scenario_id': 'bazar', 'correct': 'x', 'total': 6},  # non-integer
])
def test_adventure_complete_rejects_bad_input(test_app, body):
    token, user_id = _learner(test_app)
    client = test_app.test_client()
    response = client.post('/api/adventure/complete', json=body,
                           headers={'Authorization': f'Bearer {token}'})
    assert response.status_code == 400
    with test_app.app_context():
        cursor = test_app.db.cursor()
        cursor.execute('SELECT COUNT(*) AS cnt FROM xp_history WHERE user_id = ?', (user_id,))
        assert cursor.fetchone()['cnt'] == 0


def test_adventure_complete_requires_login(test_app):
    client = test_app.test_client()
    response = client.post('/api/adventure/complete',
                           json={'scenario_id': 'bazar', 'correct': 3, 'total': 6})
    assert response.status_code == 401
