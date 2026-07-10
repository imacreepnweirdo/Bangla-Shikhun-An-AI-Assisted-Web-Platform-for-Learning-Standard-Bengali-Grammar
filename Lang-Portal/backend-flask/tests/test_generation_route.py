import json
import os
import tempfile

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
    # Prevent loading from gemini_keys.json during tests by mocking open()
    original_open = open
    def mock_open(filename, *args, **kwargs):
        if 'gemini_keys.json' in str(filename):
            raise FileNotFoundError("Mocked: gemini_keys.json not found in tests")
        return original_open(filename, *args, **kwargs)
    monkeypatch.setattr('builtins.open', mock_open)
    app = create_app(test_config=config)
    with app.app_context():
        # Ensure a seeded schema and minimum content exists.
        app.db.init(app)
        yield app


def create_admin_token(app):
    with app.app_context():
        cursor = app.db.cursor()
        cursor.execute(
            "INSERT INTO users (name, email, password_hash, role, created_at, last_active_at) VALUES (?, ?, ?, 'admin', datetime('now'), datetime('now'))",
            ('Admin', 'admin@example.com', 'irrelevant',),
        )
        app.db.commit()
        cursor.execute('SELECT * FROM users WHERE email = ?', ('admin@example.com',))
        admin_user = cursor.fetchone()
        return issue_access_token(app, admin_user)


def test_generate_practice_returns_success_when_gemini_unavailable(test_app, monkeypatch):
    token = create_admin_token(test_app)
    client = test_app.test_client()

    def mock_gemini_unavailable(*args, **kwargs):
        raise RuntimeError("Gemini API key is not configured")

    monkeypatch.setattr('routes.generation.generate_text_via_client', mock_gemini_unavailable)

    with test_app.app_context():
        cursor = test_app.db.cursor()
        cursor.execute('SELECT COUNT(*) AS cnt FROM generation_batches')
        before_batches = cursor.fetchone()['cnt']
        cursor.execute('SELECT COUNT(*) AS cnt FROM practice_items')
        before_items = cursor.fetchone()['cnt']

    payload = {
        'topic_id': 1,
        'item_type': 'mcq',
        'level': 2,
        'count': 2,
        'track_id': None,
        'unit_id': None,
    }
    response = client.post(
        '/api/generate/practice',
        json=payload,
        headers={'Authorization': f'Bearer {token}'},
    )

    assert response.status_code == 200
    data = response.get_json()
    assert data['status'] == 'unavailable'
    assert data['reason'] == 'gemini_unavailable'
    assert 'error' in data

    with test_app.app_context():
        cursor = test_app.db.cursor()
        cursor.execute('SELECT COUNT(*) AS cnt FROM generation_batches')
        assert cursor.fetchone()['cnt'] == before_batches
        cursor.execute('SELECT COUNT(*) AS cnt FROM practice_items')
        assert cursor.fetchone()['cnt'] == before_items


def test_generate_practice_pipeline_inserts_pending_review_items(test_app, monkeypatch):
    token = create_admin_token(test_app)
    client = test_app.test_client()

    def mocked_generate_text_via_client(api_key, model, prompt, temperature, max_output_tokens):
        return json.dumps([
            {
                'item_type': 'mcq',
                'question': 'বাংলা ব্যাকরণ সম্পর্কে একটি প্রশ্ন?',
                'payload': {
                    'opts': ['পছন্দ ১', 'পছন্দ ২', 'পছন্দ ৩', 'পছন্দ ৪'],
                    'correct': 1,
                    'explanation': 'কারণ এটি সঠিক বিকল্প।'
                },
                'level': 2,
                'topic': 'ব্যাকরণ'
            },
            {
                'item_type': 'mcq',
                'question': 'বাংলাতে আরেকটি প্রশ্ন তৈরি করো?',
                'payload': {
                    'opts': ['একটি', 'দুটি', 'তিনটি', 'চারটি'],
                    'correct': 0,
                    'explanation': 'এটি সঠিক কারণ বাক্যে মিল রয়েছে।'
                },
                'level': 2,
                'topic': 'ব্যাকরণ'
            }
        ])

    monkeypatch.setattr('routes.generation.generate_text_via_client', mocked_generate_text_via_client)
    test_app.config['GEMINI_API_KEY'] = 'test-key'

    with test_app.app_context():
        cursor = test_app.db.cursor()
        cursor.execute('SELECT id FROM grammar_topics ORDER BY id LIMIT 1')
        topic_id = cursor.fetchone()['id']
        cursor.execute('SELECT COUNT(*) AS cnt FROM generation_batches')
        before_batches = cursor.fetchone()['cnt']
        cursor.execute('SELECT COUNT(*) AS cnt FROM practice_items')
        before_items = cursor.fetchone()['cnt']

    payload = {
        'topic_id': topic_id,
        'item_type': 'mcq',
        'level': 2,
        'count': 2,
        'track_id': None,
        'unit_id': None,
        'model': 'gemini-2.5-flash',
    }
    response = client.post(
        '/api/generate/practice',
        json=payload,
        headers={'Authorization': f'Bearer {token}'},
    )

    assert response.status_code == 200
    data = response.get_json()
    assert data['status'] == 'completed'
    assert data['batch_id'] is not None
    assert data['counts']['generated'] == 2
    assert data['counts']['valid'] == 2
    assert data['counts']['pending_review'] == 2
    assert data['counts']['published'] == 0
    assert data['counts']['rejected'] == 0

    assert len(data['items']) == 2
    assert all(item['status'] == 'pending_review' for item in data['items'])

    with test_app.app_context():
        cursor = test_app.db.cursor()
        cursor.execute('SELECT COUNT(*) AS cnt FROM generation_batches')
        assert cursor.fetchone()['cnt'] == before_batches + 1
        cursor.execute('SELECT * FROM generation_batches ORDER BY id DESC LIMIT 1')
        batch = cursor.fetchone()
        counts_json = json.loads(batch['counts_json'])
        assert counts_json == data['counts']

        cursor.execute('SELECT COUNT(*) AS cnt FROM practice_items WHERE generation_batch_id = ?', (batch['id'],))
        assert cursor.fetchone()['cnt'] == 2
        cursor.execute('SELECT COUNT(*) AS cnt FROM practice_items WHERE generation_batch_id = ? AND status = "pending_review"', (batch['id'],))
        assert cursor.fetchone()['cnt'] == 2
        cursor.execute('SELECT DISTINCT source FROM practice_items WHERE generation_batch_id = ?', (batch['id'],))
        assert cursor.fetchone()['source'] == 'ai_generated'


def test_unpublished_items_not_served_to_learners(test_app):
    """Verify that pending_review items are never served via /api/practice/today."""
    token = create_admin_token(test_app)
    client = test_app.test_client()

    def mocked_generate_text_via_client(api_key, model, prompt, temperature, max_output_tokens):
        return json.dumps([
            {
                'item_type': 'mcq',
                'question': 'বাংলা ব্যাকরণ সম্পর্কে একটি প্রশ্ন?',
                'payload': {
                    'opts': ['পছন্দ ১', 'পছন্দ ২', 'পছন্দ ৩', 'পছন্দ ৪'],
                    'correct': 1,
                    'explanation': 'কারণ এটি সঠিক বিকল্প।'
                },
                'level': 2,
                'topic': 'ব্যাকরণ'
            }
        ])

    import routes.generation
    original_generate = routes.generation.generate_text_via_client
    routes.generation.generate_text_via_client = mocked_generate_text_via_client
    test_app.config['GEMINI_API_KEY'] = 'test-key'

    with test_app.app_context():
        cursor = test_app.db.cursor()
        cursor.execute('SELECT id FROM grammar_topics ORDER BY id LIMIT 1')
        topic_id = cursor.fetchone()['id']

    # Generate a pending_review item
    payload = {
        'topic_id': topic_id,
        'item_type': 'mcq',
        'level': 2,
        'count': 1,
        'track_id': None,
        'unit_id': None,
        'model': 'gemini-2.5-flash',
    }
    response = client.post(
        '/api/generate/practice',
        json=payload,
        headers={'Authorization': f'Bearer {token}'},
    )
    assert response.status_code == 200
    data = response.get_json()
    
    # Get the pending_review item ID from the database
    with test_app.app_context():
        cursor = test_app.db.cursor()
        cursor.execute('SELECT id FROM practice_items WHERE status = "pending_review" ORDER BY id DESC LIMIT 1')
        pending_row = cursor.fetchone()
        pending_item_id = pending_row['id'] if pending_row else None
    assert pending_item_id is not None, "Should have created a pending_review item"

    # Create a regular user and try to get today's practice
    with test_app.app_context():
        cursor = test_app.db.cursor()
        cursor.execute(
            "INSERT INTO users (name, email, password_hash, role, created_at, last_active_at) VALUES (?, ?, ?, 'user', datetime('now'), datetime('now'))",
            ('Learner', 'learner@example.com', 'irrelevant',),
        )
        test_app.db.commit()
        cursor.execute('SELECT * FROM users WHERE email = ?', ('learner@example.com',))
        learner_user = cursor.fetchone()
        learner_token = issue_access_token(test_app, learner_user)

    # Get today's practice - should NOT include the pending_review item
    response = client.get(
        '/api/practice/today',
        headers={'Authorization': f'Bearer {learner_token}'},
    )
    assert response.status_code == 200
    practice_data = response.get_json()
    item_ids = [item['practice_item_id'] for item in practice_data['items']]
    assert pending_item_id not in item_ids, "pending_review item should not appear in learner practice"

    # Restore original function
    routes.generation.generate_text_via_client = original_generate


def test_admin_review_queue_and_approve(test_app, monkeypatch):
    """Test admin review queue endpoint and approve action."""
    admin_token = create_admin_token(test_app)
    client = test_app.test_client()

    def mocked_generate_text_via_client(api_key, model, prompt, temperature, max_output_tokens):
        return json.dumps([
            {
                'item_type': 'mcq',
                'question': 'বাংলা ব্যাকরণ সম্পর্কে একটি প্রশ্ন?',
                'payload': {
                    'opts': ['পছন্দ ১', 'পছন্দ ২', 'পছন্দ ৩', 'পছন্দ ৪'],
                    'correct': 1,
                    'explanation': 'কারণ এটি সঠিক বিকল্প।'
                },
                'level': 2,
                'topic': 'ব্যাকরণ'
            }
        ])

    import routes.generation
    original_generate = routes.generation.generate_text_via_client
    routes.generation.generate_text_via_client = mocked_generate_text_via_client
    test_app.config['GEMINI_API_KEY'] = 'test-key'

    with test_app.app_context():
        cursor = test_app.db.cursor()
        cursor.execute('SELECT id FROM grammar_topics ORDER BY id LIMIT 1')
        topic_id = cursor.fetchone()['id']

    # Generate a pending_review item
    payload = {
        'topic_id': topic_id,
        'item_type': 'mcq',
        'level': 2,
        'count': 1,
        'track_id': None,
        'unit_id': None,
        'model': 'gemini-2.5-flash',
    }
    response = client.post(
        '/api/generate/practice',
        json=payload,
        headers={'Authorization': f'Bearer {admin_token}'},
    )
    assert response.status_code == 200

    # Get the pending_review item ID
    with test_app.app_context():
        cursor = test_app.db.cursor()
        cursor.execute('SELECT id FROM practice_items WHERE status = "pending_review" ORDER BY id DESC LIMIT 1')
        pending_row = cursor.fetchone()
        pending_item_id = pending_row['id'] if pending_row else None
    assert pending_item_id is not None

    # Get review queue
    response = client.get(
        '/api/admin/review/queue',
        headers={'Authorization': f'Bearer {admin_token}'},
    )
    assert response.status_code == 200
    queue_data = response.get_json()
    assert len(queue_data['items']) > 0
    assert any(item['id'] == pending_item_id for item in queue_data['items'])

    # Approve the item
    response = client.post(
        f'/api/admin/review/{pending_item_id}',
        json={'action': 'approve', 'reason': 'Good question'},
        headers={'Authorization': f'Bearer {admin_token}'},
    )
    assert response.status_code == 200
    approve_data = response.get_json()
    assert approve_data['success'] == True
    assert approve_data['new_status'] == 'published'

    # Verify it's now published
    with test_app.app_context():
        cursor = test_app.db.cursor()
        cursor.execute('SELECT status FROM practice_items WHERE id = ?', (pending_item_id,))
        status = cursor.fetchone()['status']
    assert status == 'published'

    # Restore original function
    routes.generation.generate_text_via_client = original_generate


def test_admin_review_reject(test_app, monkeypatch):
    """Test admin reject action."""
    admin_token = create_admin_token(test_app)
    client = test_app.test_client()

    def mocked_generate_text_via_client(api_key, model, prompt, temperature, max_output_tokens):
        return json.dumps([
            {
                'item_type': 'mcq',
                'question': 'বাংলা ব্যাকরণ সম্পর্কে আরেকটি প্রশ্ন?',
                'payload': {
                    'opts': ['একটি', 'দুটি', 'তিনটি', 'চারটি'],
                    'correct': 0,
                    'explanation': 'এটি সঠিক কারণ বাক্যে মিল রয়েছে।'
                },
                'level': 2,
                'topic': 'ব্যাকরণ'
            }
        ])

    import routes.generation
    original_generate = routes.generation.generate_text_via_client
    routes.generation.generate_text_via_client = mocked_generate_text_via_client
    test_app.config['GEMINI_API_KEY'] = 'test-key'

    with test_app.app_context():
        cursor = test_app.db.cursor()
        cursor.execute('SELECT id FROM grammar_topics ORDER BY id LIMIT 1')
        topic_id = cursor.fetchone()['id']

    # Generate a pending_review item
    payload = {
        'topic_id': topic_id,
        'item_type': 'mcq',
        'level': 2,
        'count': 1,
        'track_id': None,
        'unit_id': None,
        'model': 'gemini-2.5-flash',
    }
    response = client.post(
        '/api/generate/practice',
        json=payload,
        headers={'Authorization': f'Bearer {admin_token}'},
    )
    assert response.status_code == 200

    # Get the pending_review item ID
    with test_app.app_context():
        cursor = test_app.db.cursor()
        cursor.execute('SELECT id FROM practice_items WHERE status = "pending_review" ORDER BY id DESC LIMIT 1')
        pending_row = cursor.fetchone()
        pending_item_id = pending_row['id'] if pending_row else None
    assert pending_item_id is not None

    # Reject the item
    response = client.post(
        f'/api/admin/review/{pending_item_id}',
        json={'action': 'reject', 'reason': 'Incorrect grammar'},
        headers={'Authorization': f'Bearer {admin_token}'},
    )
    assert response.status_code == 200
    reject_data = response.get_json()
    assert reject_data['success'] == True
    assert reject_data['new_status'] == 'rejected'

    # Verify it's now rejected
    with test_app.app_context():
        cursor = test_app.db.cursor()
        cursor.execute('SELECT status FROM practice_items WHERE id = ?', (pending_item_id,))
        status = cursor.fetchone()['status']
    assert status == 'rejected'

    # Restore original function
    routes.generation.generate_text_via_client = original_generate


def test_admin_generation_batches_audit(test_app, monkeypatch):
    """Test admin generation batches audit endpoint."""
    admin_token = create_admin_token(test_app)
    client = test_app.test_client()

    def mocked_generate_text_via_client(api_key, model, prompt, temperature, max_output_tokens):
        return json.dumps([
            {
                'item_type': 'mcq',
                'question': 'বাংলা ব্যাকরণ সম্পর্কে একটি প্রশ্ন?',
                'payload': {
                    'opts': ['পছন্দ ১', 'পছন্দ ২', 'পছন্দ ৩', 'পছন্দ ৪'],
                    'correct': 1,
                    'explanation': 'কারণ এটি সঠিক বিকল্প।'
                },
                'level': 2,
                'topic': 'ব্যাকরণ'
            }
        ])

    import routes.generation
    original_generate = routes.generation.generate_text_via_client
    routes.generation.generate_text_via_client = mocked_generate_text_via_client
    test_app.config['GEMINI_API_KEY'] = 'test-key'

    with test_app.app_context():
        cursor = test_app.db.cursor()
        cursor.execute('SELECT id FROM grammar_topics ORDER BY id LIMIT 1')
        topic_id = cursor.fetchone()['id']

    # Generate a batch
    payload = {
        'topic_id': topic_id,
        'item_type': 'mcq',
        'level': 2,
        'count': 1,
        'track_id': None,
        'unit_id': None,
        'model': 'gemini-2.5-flash',
    }
    response = client.post(
        '/api/generate/practice',
        json=payload,
        headers={'Authorization': f'Bearer {admin_token}'},
    )
    assert response.status_code == 200
    batch_id = response.get_json()['batch_id']

    # Get generation batches
    response = client.get(
        '/api/admin/generation-batches',
        headers={'Authorization': f'Bearer {admin_token}'},
    )
    assert response.status_code == 200
    batches_data = response.get_json()
    assert len(batches_data['batches']) > 0
    assert any(batch['id'] == batch_id for batch in batches_data['batches'])

    # Restore original function
    routes.generation.generate_text_via_client = original_generate
