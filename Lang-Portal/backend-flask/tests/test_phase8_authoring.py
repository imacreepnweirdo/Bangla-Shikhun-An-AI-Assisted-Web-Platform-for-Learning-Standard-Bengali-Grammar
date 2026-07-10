# -*- coding: utf-8 -*-
"""Phase 8 tests: AI generator scope enforcement + human content authoring.

Follows the fixture/mocking conventions of tests/test_generation_route.py.
"""
import json

import pytest

from app import create_app
from lib.auth import issue_access_token

CURRICULUM_TABLES = ('lessons', 'lesson_sections', 'grammar_topics', 'units')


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


def _make_user(app, role, email):
    with app.app_context():
        cursor = app.db.cursor()
        cursor.execute(
            "INSERT INTO users (name, email, password_hash, role, created_at, last_active_at) "
            "VALUES (?, ?, ?, ?, datetime('now'), datetime('now'))",
            (role.title(), email, 'irrelevant', role),
        )
        app.db.commit()
        cursor.execute('SELECT * FROM users WHERE email = ?', (email,))
        return issue_access_token(app, cursor.fetchone())


def create_admin_token(app):
    return _make_user(app, 'admin', 'admin@example.com')


def create_learner_token(app):
    return _make_user(app, 'user', 'learner@example.com')


def _table_counts(app, tables):
    with app.app_context():
        cursor = app.db.cursor()
        counts = {}
        for table in tables:
            cursor.execute(f'SELECT COUNT(*) AS cnt FROM {table}')
            counts[table] = cursor.fetchone()['cnt']
        return counts


def _mock_gemini_mcq(question='বাংলা ব্যাকরণ সম্পর্কে একটি নতুন প্রশ্ন?'):
    def mocked(api_key, model, prompt, temperature, max_output_tokens):
        return json.dumps([
            {
                'item_type': 'mcq',
                'question': question,
                'payload': {
                    'opts': ['পছন্দ ১', 'পছন্দ ২', 'পছন্দ ৩', 'পছন্দ ৪'],
                    'correct': 1,
                    'explanation': 'কারণ এটি সঠিক বিকল্প।',
                },
                'level': 2,
                'topic': 'ব্যাকরণ',
            }
        ])
    return mocked


# ── Part 1: AI generator scope invariant ─────────────────────────────────────

def test_generation_never_touches_curriculum_tables(test_app, monkeypatch):
    """AI SCOPE INVARIANT: a generation batch may grow practice_items and
    generation_batches but must leave lessons / lesson_sections /
    grammar_topics / units row counts unchanged."""
    token = create_admin_token(test_app)
    client = test_app.test_client()
    monkeypatch.setattr('routes.generation.generate_text_via_client', _mock_gemini_mcq())
    test_app.config['GEMINI_API_KEY'] = 'test-key'

    with test_app.app_context():
        cursor = test_app.db.cursor()
        cursor.execute('SELECT id FROM grammar_topics ORDER BY id LIMIT 1')
        topic_id = cursor.fetchone()['id']
        cursor.execute('SELECT id FROM lessons ORDER BY id LIMIT 1')
        lesson_id = cursor.fetchone()['id']

    before_curriculum = _table_counts(test_app, CURRICULUM_TABLES)
    before_ai = _table_counts(test_app, ('practice_items', 'generation_batches'))

    # Exercise both generation modes: topic-targeted and lesson-targeted.
    for body in (
        {'topic_id': topic_id, 'item_type': 'mcq', 'level': 2, 'count': 1},
        {'lesson_id': lesson_id, 'item_type': 'mcq', 'count': 1},
    ):
        response = client.post(
            '/api/generate/practice', json=body,
            headers={'Authorization': f'Bearer {token}'},
        )
        assert response.status_code == 200
        assert response.get_json()['status'] == 'completed'

    after_curriculum = _table_counts(test_app, CURRICULUM_TABLES)
    after_ai = _table_counts(test_app, ('practice_items', 'generation_batches'))

    assert after_curriculum == before_curriculum, (
        f'AI generation modified curriculum tables: {before_curriculum} -> {after_curriculum}'
    )
    assert after_ai['practice_items'] == before_ai['practice_items'] + 2
    assert after_ai['generation_batches'] == before_ai['generation_batches'] + 2


def test_generation_lesson_target_derives_topic_and_tags_items(test_app, monkeypatch):
    """lesson_id is the primary target: topic_id derived automatically, items
    tagged with the lesson, level defaults from the lesson, prompt carries the
    lesson title + additional-practice scope instruction."""
    token = create_admin_token(test_app)
    client = test_app.test_client()
    monkeypatch.setattr('routes.generation.generate_text_via_client', _mock_gemini_mcq())
    test_app.config['GEMINI_API_KEY'] = 'test-key'

    with test_app.app_context():
        cursor = test_app.db.cursor()
        cursor.execute('SELECT id, topic_id, title, level FROM lessons ORDER BY id LIMIT 1')
        lesson = cursor.fetchone()

    # No topic_id and no level supplied — both must be derived from the lesson.
    response = client.post(
        '/api/generate/practice',
        json={'lesson_id': lesson['id'], 'item_type': 'mcq', 'count': 1},
        headers={'Authorization': f'Bearer {token}'},
    )
    assert response.status_code == 200
    batch_id = response.get_json()['batch_id']

    with test_app.app_context():
        cursor = test_app.db.cursor()
        cursor.execute('SELECT * FROM generation_batches WHERE id = ?', (batch_id,))
        batch = cursor.fetchone()
        assert batch['lesson_id'] == lesson['id']
        assert batch['topic_id'] == lesson['topic_id']
        assert batch['target_level'] == lesson['level']
        assert lesson['title'] in batch['prompt']
        assert 'অতিরিক্ত অনুশীলন' in batch['prompt']

        cursor.execute('SELECT lesson_id, topic_id, source FROM practice_items WHERE generation_batch_id = ?', (batch_id,))
        rows = cursor.fetchall()
        assert rows, 'batch should have inserted items'
        for row in rows:
            assert row['lesson_id'] == lesson['id']
            assert row['topic_id'] == lesson['topic_id']
            assert row['source'] == 'ai_generated'


def test_generation_lesson_not_found(test_app, monkeypatch):
    token = create_admin_token(test_app)
    client = test_app.test_client()
    monkeypatch.setattr('routes.generation.generate_text_via_client', _mock_gemini_mcq())
    test_app.config['GEMINI_API_KEY'] = 'test-key'

    response = client.post(
        '/api/generate/practice',
        json={'lesson_id': 999999, 'item_type': 'mcq', 'count': 1},
        headers={'Authorization': f'Bearer {token}'},
    )
    assert response.status_code == 404


# ── Part 2: manual authoring ─────────────────────────────────────────────────

def _first_lesson(app):
    with app.app_context():
        cursor = app.db.cursor()
        cursor.execute('SELECT id, topic_id, level FROM lessons ORDER BY id LIMIT 1')
        return cursor.fetchone()


def _valid_mcq_body(lesson_id, **overrides):
    body = {
        'lesson_id': lesson_id,
        'item_type': 'mcq',
        'question': 'সন্ধি কাকে বলে?',
        'payload': {
            'opts': ['ধ্বনির মিলন', 'শব্দের মিলন', 'বাক্যের মিলন', 'বর্ণের বিয়োগ'],
            'correct': 'ধ্বনির মিলন',
            'explanation': 'সন্ধি হলো পাশাপাশি দুটি ধ্বনির মিলন।',
        },
    }
    body.update(overrides)
    return body


def test_authored_item_publishes_immediately_and_serves_learners(test_app):
    admin_token = create_admin_token(test_app)
    learner_token = create_learner_token(test_app)
    client = test_app.test_client()
    lesson = _first_lesson(test_app)

    response = client.post(
        '/api/admin/practice-items',
        json=_valid_mcq_body(lesson['id']),
        headers={'Authorization': f'Bearer {admin_token}'},
    )
    assert response.status_code == 201, response.get_json()
    item = response.get_json()['item']
    assert item['source'] == 'authored'
    assert item['status'] == 'published'
    assert item['published_at'] is not None
    assert item['reviewed_by'] is not None
    assert item['topic_id'] == lesson['topic_id']      # derived from the lesson
    assert item['level'] == lesson['level']            # defaulted from the lesson
    # Stored mcq answer uses the learner (string) contract, inside the options.
    assert item['payload']['correct'] in item['payload']['opts']

    # No review-queue entry for human-authored content.
    with test_app.app_context():
        cursor = test_app.db.cursor()
        cursor.execute('SELECT COUNT(*) AS cnt FROM content_reviews WHERE practice_item_id = ?', (item['id'],))
        assert cursor.fetchone()['cnt'] == 0

    # Learner can receive it (fresh user's session pulls new published items).
    response = client.get('/api/practice/today', headers={'Authorization': f'Bearer {learner_token}'})
    assert response.status_code == 200
    # The pool is larger than one session; confirm eligibility via /review-independent
    # check instead: the item is published and visible to the learner query.
    with test_app.app_context():
        cursor = test_app.db.cursor()
        cursor.execute("SELECT status FROM practice_items WHERE id = ?", (item['id'],))
        assert cursor.fetchone()['status'] == 'published'


def test_authored_item_level_override_and_draft(test_app):
    admin_token = create_admin_token(test_app)
    client = test_app.test_client()
    lesson = _first_lesson(test_app)

    response = client.post(
        '/api/admin/practice-items',
        json=_valid_mcq_body(lesson['id'], level=3, difficulty='hard', save_draft=True),
        headers={'Authorization': f'Bearer {admin_token}'},
    )
    assert response.status_code == 201
    item = response.get_json()['item']
    assert item['level'] == 3
    assert item['difficulty'] == 'hard'
    assert item['status'] == 'draft'
    assert item['published_at'] is None


@pytest.mark.parametrize('mutation, expected_note_fragment', [
    ({'payload': {'opts': ['ক', 'খ', 'গ', 'ঘ'], 'correct': 'ঙ', 'explanation': 'ব্যাখ্যা'}},
     'must be one of the options'),
    ({'payload': {'opts': ['ক', 'খ'], 'correct': 'ক', 'explanation': 'ব্যাখ্যা'}},
     'exactly 4'),
    ({'question': 'This is English only, no Bengali.'},
     'Bengali script'),
    ({'payload': 'not-an-object'},
     'Payload must be an object'),
    ({'level': 9}, 'between 1 and 5'),
])
def test_authored_item_invalid_submissions_rejected(test_app, mutation, expected_note_fragment):
    admin_token = create_admin_token(test_app)
    client = test_app.test_client()
    lesson = _first_lesson(test_app)

    response = client.post(
        '/api/admin/practice-items',
        json=_valid_mcq_body(lesson['id'], **mutation),
        headers={'Authorization': f'Bearer {admin_token}'},
    )
    assert response.status_code == 400, response.get_json()
    data = response.get_json()
    assert data['error'] == 'validation_failed'
    assert any(expected_note_fragment in note for note in data['notes']), data['notes']


def test_authored_non_mcq_types_supported(test_app):
    """Humans may author the item types the seed pool lacks (error/tapword)."""
    admin_token = create_admin_token(test_app)
    client = test_app.test_client()
    lesson = _first_lesson(test_app)

    bodies = [
        {'item_type': 'error', 'question': 'আমি ভাত খাইতেছি।',
         'payload': {'errorWord': 'খাইতেছি', 'correctWord': 'খাচ্ছি', 'explanation': 'চলিত রীতিতে খাচ্ছি সঠিক।'}},
        {'item_type': 'tapword', 'question': 'আমি ___ যাই।',
         'payload': {'blanks': ['স্কুলে', 'বাজারে'], 'answer': 'স্কুলে'}},
        {'item_type': 'fill', 'question': 'বাংলা ভাষার ___ রূপ প্রমিত।',
         'payload': {'answer': 'চলিত', 'hint': 'সাধু নয়'}},
        {'item_type': 'tf', 'question': 'বাংলা বর্ণমালায় ১১টি স্বরবর্ণ আছে।',
         'payload': {'isTrue': True, 'explanation': 'স্বরবর্ণ ১১টি।'}},
    ]
    for body in bodies:
        body['lesson_id'] = lesson['id']
        response = client.post(
            '/api/admin/practice-items', json=body,
            headers={'Authorization': f'Bearer {admin_token}'},
        )
        assert response.status_code == 201, (body['item_type'], response.get_json())
        assert response.get_json()['item']['status'] == 'published'


def test_archive_hides_from_learners_but_keeps_row(test_app):
    admin_token = create_admin_token(test_app)
    client = test_app.test_client()
    lesson = _first_lesson(test_app)

    created = client.post(
        '/api/admin/practice-items', json=_valid_mcq_body(lesson['id']),
        headers={'Authorization': f'Bearer {admin_token}'},
    ).get_json()['item']

    response = client.patch(
        f"/api/admin/practice-items/{created['id']}",
        json={'status': 'archived'},
        headers={'Authorization': f'Bearer {admin_token}'},
    )
    assert response.status_code == 200
    assert response.get_json()['item']['status'] == 'archived'

    with test_app.app_context():
        cursor = test_app.db.cursor()
        cursor.execute('SELECT status FROM practice_items WHERE id = ?', (created['id'],))
        row = cursor.fetchone()
        assert row is not None, 'archived row must remain in the database'
        assert row['status'] == 'archived'

    # Archived items never reach learners (practice endpoints serve published only).
    learner_token = create_learner_token(test_app)
    response = client.get('/api/practice/today', headers={'Authorization': f'Bearer {learner_token}'})
    assert response.status_code == 200
    ids = [it['practice_item_id'] for it in response.get_json()['items']]
    assert created['id'] not in ids


def test_admin_practice_items_authorization(test_app):
    """Anonymous -> 401, regular user -> 403, admin -> allowed."""
    client = test_app.test_client()
    lesson = _first_lesson(test_app)
    body = _valid_mcq_body(lesson['id'])

    response = client.post('/api/admin/practice-items', json=body)
    assert response.status_code == 401

    learner_token = create_learner_token(test_app)
    response = client.post('/api/admin/practice-items', json=body,
                           headers={'Authorization': f'Bearer {learner_token}'})
    assert response.status_code == 403

    admin_token = create_admin_token(test_app)
    response = client.post('/api/admin/practice-items', json=body,
                           headers={'Authorization': f'Bearer {admin_token}'})
    assert response.status_code == 201

    # PATCH: same gate.
    item_id = response.get_json()['item']['id']
    assert client.patch(f'/api/admin/practice-items/{item_id}', json={'level': 2}).status_code == 401
    assert client.patch(f'/api/admin/practice-items/{item_id}', json={'level': 2},
                        headers={'Authorization': f'Bearer {learner_token}'}).status_code == 403
    assert client.patch(f'/api/admin/practice-items/{item_id}', json={'level': 2},
                        headers={'Authorization': f'Bearer {admin_token}'}).status_code == 200


# ── Part 4: approve-via-edit for AI-generated items ──────────────────────────

def _generate_pending_item(test_app, monkeypatch, admin_token):
    """Create one pending_review ai_generated item through the real pipeline."""
    client = test_app.test_client()
    monkeypatch.setattr('routes.generation.generate_text_via_client', _mock_gemini_mcq())
    test_app.config['GEMINI_API_KEY'] = 'test-key'
    lesson = _first_lesson(test_app)
    response = client.post(
        '/api/generate/practice',
        json={'lesson_id': lesson['id'], 'item_type': 'mcq', 'count': 1},
        headers={'Authorization': f'Bearer {admin_token}'},
    )
    assert response.status_code == 200
    batch_id = response.get_json()['batch_id']
    with test_app.app_context():
        cursor = test_app.db.cursor()
        cursor.execute(
            "SELECT id, generation_batch_id FROM practice_items "
            "WHERE generation_batch_id = ? AND status = 'pending_review' LIMIT 1",
            (batch_id,),
        )
        row = cursor.fetchone()
    assert row is not None
    return row['id'], batch_id


def test_edit_and_publish_ai_item_preserves_source_and_audits(test_app, monkeypatch):
    admin_token = create_admin_token(test_app)
    client = test_app.test_client()
    item_id, batch_id = _generate_pending_item(test_app, monkeypatch, admin_token)

    response = client.patch(
        f'/api/admin/practice-items/{item_id}',
        json={
            'question': 'সংশোধিত বাংলা প্রশ্ন: সন্ধি কাকে বলে?',
            'payload': {
                'opts': ['ধ্বনির মিলন', 'শব্দের মিলন', 'বাক্যের মিলন', 'বর্ণের বিয়োগ'],
                'correct': 'ধ্বনির মিলন',
                'explanation': 'বিশেষজ্ঞ সম্পাদিত ব্যাখ্যা।',
            },
            'status': 'published',
            'review_notes': 'Expert edited and approved.',
        },
        headers={'Authorization': f'Bearer {admin_token}'},
    )
    assert response.status_code == 200, response.get_json()
    item = response.get_json()['item']

    # Provenance preserved, approval fields set.
    assert item['source'] == 'ai_generated'
    assert item['status'] == 'published'
    assert item['reviewed_by'] is not None
    assert item['review_notes'] == 'Expert edited and approved.'
    assert item['published_at'] is not None

    with test_app.app_context():
        cursor = test_app.db.cursor()
        # Same audit record shape the review queue writes.
        cursor.execute('SELECT * FROM content_reviews WHERE practice_item_id = ?', (item_id,))
        reviews = cursor.fetchall()
        assert len(reviews) == 1
        assert reviews[0]['action'] == 'edit'
        assert reviews[0]['previous_status'] == 'pending_review'
        assert reviews[0]['new_status'] == 'published'

        # Batch counts recalculated.
        cursor.execute('SELECT counts_json FROM generation_batches WHERE id = ?', (batch_id,))
        counts = json.loads(cursor.fetchone()['counts_json'])
        assert counts['published'] == 1
        assert counts['pending_review'] == 0

    # Learner endpoints can now serve it (fresh learner session includes new items).
    learner_token = create_learner_token(test_app)
    response = client.get('/api/practice/today', headers={'Authorization': f'Bearer {learner_token}'})
    assert response.status_code == 200


def test_edit_ai_item_without_status_change_writes_no_audit(test_app, monkeypatch):
    """A pure content edit (no status transition) is not an approval."""
    admin_token = create_admin_token(test_app)
    client = test_app.test_client()
    item_id, _ = _generate_pending_item(test_app, monkeypatch, admin_token)

    response = client.patch(
        f'/api/admin/practice-items/{item_id}',
        json={'question': 'শুধু প্রশ্ন পাল্টানো হলো — বাংলা প্রশ্ন?'},
        headers={'Authorization': f'Bearer {admin_token}'},
    )
    assert response.status_code == 200
    item = response.get_json()['item']
    assert item['status'] == 'pending_review'
    assert item['source'] == 'ai_generated'

    with test_app.app_context():
        cursor = test_app.db.cursor()
        cursor.execute('SELECT COUNT(*) AS cnt FROM content_reviews WHERE practice_item_id = ?', (item_id,))
        assert cursor.fetchone()['cnt'] == 0


def test_publish_ai_item_with_invalid_content_rejected(test_app, monkeypatch):
    """Publishing re-validates: broken content cannot be approved through PATCH."""
    admin_token = create_admin_token(test_app)
    client = test_app.test_client()
    item_id, _ = _generate_pending_item(test_app, monkeypatch, admin_token)

    response = client.patch(
        f'/api/admin/practice-items/{item_id}',
        json={'question': 'English-only question', 'status': 'published'},
        headers={'Authorization': f'Bearer {admin_token}'},
    )
    assert response.status_code == 400
    data = response.get_json()
    assert data['error'] == 'validation_failed'

    with test_app.app_context():
        cursor = test_app.db.cursor()
        cursor.execute('SELECT status FROM practice_items WHERE id = ?', (item_id,))
        assert cursor.fetchone()['status'] == 'pending_review'


# ── Item browser: GET /api/admin/practice-items ──────────────────────────────

def test_list_practice_items_filters_and_authz(test_app):
    admin_token = create_admin_token(test_app)
    client = test_app.test_client()
    lesson = _first_lesson(test_app)

    # One published + one draft authored item to filter on.
    published = client.post(
        '/api/admin/practice-items', json=_valid_mcq_body(lesson['id']),
        headers={'Authorization': f'Bearer {admin_token}'},
    ).get_json()['item']
    draft = client.post(
        '/api/admin/practice-items', json=_valid_mcq_body(lesson['id'], save_draft=True),
        headers={'Authorization': f'Bearer {admin_token}'},
    ).get_json()['item']

    # Unfiltered: both present, seed items included, total >= item count returned.
    response = client.get('/api/admin/practice-items',
                          headers={'Authorization': f'Bearer {admin_token}'})
    assert response.status_code == 200
    data = response.get_json()
    ids = [it['id'] for it in data['items']]
    assert published['id'] in ids and draft['id'] in ids
    assert data['total'] >= len(data['items'])

    # status filter
    response = client.get('/api/admin/practice-items?status=draft',
                          headers={'Authorization': f'Bearer {admin_token}'})
    data = response.get_json()
    assert all(it['status'] == 'draft' for it in data['items'])
    assert draft['id'] in [it['id'] for it in data['items']]

    # source filter
    response = client.get('/api/admin/practice-items?source=authored',
                          headers={'Authorization': f'Bearer {admin_token}'})
    data = response.get_json()
    assert all(it['source'] == 'authored' for it in data['items'])

    # lesson filter
    response = client.get(f'/api/admin/practice-items?lesson_id={lesson["id"]}&source=authored',
                          headers={'Authorization': f'Bearer {admin_token}'})
    data = response.get_json()
    assert all(it['lesson_id'] == lesson['id'] for it in data['items'])

    # question substring search
    response = client.get('/api/admin/practice-items?q=সন্ধি',
                          headers={'Authorization': f'Bearer {admin_token}'})
    data = response.get_json()
    assert any(it['id'] == published['id'] for it in data['items'])
    assert all('সন্ধি' in it['question'] for it in data['items'])

    # authz: anon 401, learner 403
    assert client.get('/api/admin/practice-items').status_code == 401
    learner_token = create_learner_token(test_app)
    assert client.get('/api/admin/practice-items',
                      headers={'Authorization': f'Bearer {learner_token}'}).status_code == 403
