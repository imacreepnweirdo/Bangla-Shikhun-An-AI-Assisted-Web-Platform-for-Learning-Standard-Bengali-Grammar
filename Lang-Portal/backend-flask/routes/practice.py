"""
routes/practice.py — Phase 5: spaced-repetition + daily-practice engine.

Implements SM-2 scheduling on `user_reviews` and three endpoints:
  GET  /api/practice/today   — assemble (idempotently) today's practice session
  GET  /api/practice/review  — items currently due, independent of the session
  POST /api/practice/answer  — record an answer, run SM-2, advance streak

Design notes:
- Everything is client-scored (offline-first): we trust the `correct` flag.
- All time comparisons use the Asia/Dhaka day boundary via lib.timeutil, so
  next_review_at is both stored and compared in one consistent timezone.
- Only status='published' practice items are ever served.
- Track/level gating: if users.track_id is set we restrict to that track's
  level range; if it's null (track assignment is Phase 6) we don't restrict —
  the same null-track fallback get_progress_payload/get_track_lesson_count use.
"""
import json
import math
from datetime import timedelta

from flask import jsonify, request
from flask_cors import cross_origin

from lib.auth import login_required
from lib.timeutil import now_dhaka, today_dhaka
from routes.dashboard import recompute_streak

# Session tuning — how big a daily session is and how the pools are weighted.
DEFAULT_SESSION_SIZE = 12
WEIGHT_DUE = 0.40
WEIGHT_WEAK = 0.25
WEIGHT_INCORRECT = 0.15
# A topic is "weak" if recent accuracy is below this and it has enough answers.
WEAK_TOPIC_THRESHOLD = 0.70
WEAK_TOPIC_MIN_ANSWERS = 2
WEAK_TOPIC_WINDOW_DAYS = 14
INCORRECT_RETRY_WINDOW_DAYS = 3
# XP awarded per correctly answered practice item.
PRACTICE_XP_CORRECT = 5


# ── SM-2 ──────────────────────────────────────────────────────────────────────

def derive_quality(correct, quality=None):
    """Quality 0–5. Explicit `quality` wins; otherwise correct→4, incorrect→1."""
    if quality is not None:
        q = int(quality)
        return max(0, min(5, q))
    return 4 if correct else 1


def sm2_update(ease_factor, interval_days, quality):
    """Standard SM-2 step. Returns (new_ease_factor, new_interval_days).

    Interval is computed from the *current* ease (canonical SM-2 order), then
    ease is updated for next time. A failed recall (quality < 3) resets the
    interval to 1 day.
    """
    q = max(0, min(5, int(quality)))

    if q < 3:
        new_interval = 1
    elif interval_days <= 0:
        new_interval = 1
    elif interval_days == 1:
        new_interval = 6
    else:
        new_interval = int(round(interval_days * ease_factor))

    new_ease = ease_factor + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02))
    new_ease = max(1.3, new_ease)

    return new_ease, new_interval


def apply_review(cursor, user_id, practice_item_id, correct, quality=None):
    """Upsert the user_reviews row and apply one SM-2 step. Returns a summary."""
    q = derive_quality(correct, quality)

    # INSERT OR IGNORE then read — the existing upsert idiom. A fresh row starts
    # at the SM-2 defaults (ease 2.5, interval 0).
    cursor.execute('''
        INSERT OR IGNORE INTO user_reviews
            (user_id, practice_item_id, ease_factor, interval_days, correct_count, incorrect_count)
        VALUES (?, ?, 2.5, 0, 0, 0)
    ''', (user_id, practice_item_id))

    cursor.execute(
        'SELECT ease_factor, interval_days FROM user_reviews WHERE user_id = ? AND practice_item_id = ?',
        (user_id, practice_item_id),
    )
    row = cursor.fetchone()
    ease = row['ease_factor'] if row['ease_factor'] is not None else 2.5
    interval = row['interval_days'] if row['interval_days'] is not None else 0

    new_ease, new_interval = sm2_update(ease, interval, q)
    now = now_dhaka()
    next_review_at = (now + timedelta(days=new_interval)).isoformat()

    cursor.execute('''
        UPDATE user_reviews
        SET ease_factor = ?,
            interval_days = ?,
            next_review_at = ?,
            last_seen = ?,
            correct_count = correct_count + ?,
            incorrect_count = incorrect_count + ?
        WHERE user_id = ? AND practice_item_id = ?
    ''', (
        new_ease, new_interval, next_review_at, now.isoformat(),
        1 if correct else 0, 0 if correct else 1,
        user_id, practice_item_id,
    ))

    return {
        'quality': q,
        'ease_factor': new_ease,
        'interval_days': new_interval,
        'next_review_at': next_review_at,
    }


# ── Level gating ──────────────────────────────────────────────────────────────

def get_user_level_range(cursor, user_id):
    """(min_level, max_level) for the user's track, or None to not restrict.

    Mirrors get_track_lesson_count's null-track fallback: no track_id, or a
    track_id that doesn't resolve, means no level restriction.
    """
    cursor.execute('SELECT track_id FROM users WHERE id = ?', (user_id,))
    row = cursor.fetchone()
    if not row or not row['track_id']:
        return None
    cursor.execute('SELECT min_level, max_level FROM tracks WHERE id = ?', (row['track_id'],))
    track = cursor.fetchone()
    if not track:
        return None
    return (track['min_level'], track['max_level'])


def _level_clause(level_range, alias='pi'):
    """Returns (sql_fragment, params) restricting to the level range, or ('', [])."""
    if level_range is None:
        return '', []
    return f' AND {alias}.level BETWEEN ? AND ?', [level_range[0], level_range[1]]


# ── Item serialization ────────────────────────────────────────────────────────

def serialize_item(row, *, daily_practice_item_id=None, item_source=None,
                   answered_correct=None, answered_at=None):
    """Shape a practice_items row for the client. Client-scored by design, so
    the payload (including the correct answer) is intentionally sent."""
    try:
        payload = json.loads(row['payload_json']) if row['payload_json'] else {}
    except (ValueError, TypeError):
        payload = {}
    return {
        'daily_practice_item_id': daily_practice_item_id,
        'practice_item_id': row['id'],
        'item_type': row['item_type'],
        'item_source': item_source,
        'topic_id': row['topic_id'],
        'lesson_id': row['lesson_id'],
        'level': row['level'],
        'question': row['question'],
        'payload': payload,
        'answered_correct': answered_correct,
        'answered_at': answered_at,
    }


# ── Daily session helpers ─────────────────────────────────────────────────────

def ensure_today_session_assembled(cursor, user_id, level_range, target_size=DEFAULT_SESSION_SIZE):
    """Get-or-create today's daily_sessions row and assemble it if empty.

    Idempotent per (user_id, session_date): the UNIQUE(user_id, session_date)
    constraint keeps one row per Dhaka day, and assembly only runs when that
    day's session has no daily_practice_items yet. Both /today and /answer route
    through here so the session is always fully assembled regardless of which
    endpoint touches the day first.
    """
    session_date = today_dhaka()
    cursor.execute(
        'SELECT id FROM daily_sessions WHERE user_id = ? AND session_date = ?',
        (user_id, session_date),
    )
    row = cursor.fetchone()
    if row is not None:
        session_id = row['id']
    else:
        cursor.execute('''
            INSERT INTO daily_sessions (user_id, session_date, target_size, status, created_at)
            VALUES (?, ?, ?, 'assembled', ?)
        ''', (user_id, session_date, target_size, now_dhaka().isoformat()))
        session_id = cursor.lastrowid

    cursor.execute(
        'SELECT COUNT(*) AS n FROM daily_practice_items WHERE daily_session_id = ?',
        (session_id,),
    )
    if cursor.fetchone()['n'] == 0:
        assemble_session_items(cursor, user_id, session_id, target_size, level_range)

    return session_id, session_date


def assemble_session_items(cursor, user_id, session_id, target_size, level_range):
    """Pick the day's items and persist them as daily_practice_items rows.

    Weighting: due reviews ~40%, weak topics ~25%, incorrect retries ~15%, new
    items fill the rest. Under-provisioned pools (e.g. a weak topic with no
    remaining published items) reallocate their share to the new/review pools so
    the session is never needlessly under-filled. Item-type diversity is capped
    at ~50% of one type but relaxes when few types are available.
    """
    now_iso = now_dhaka().isoformat()
    lvl_sql, lvl_params = _level_clause(level_range)

    selected = []        # list of (practice_item_id, item_source)
    selected_ids = set()
    type_counter = {}
    max_per_type = max(1, math.ceil(target_size * 0.5))

    def add(pid, source, item_type):
        selected.append((pid, source))
        selected_ids.add(pid)
        type_counter[item_type] = type_counter.get(item_type, 0) + 1

    # ---- Pool 1: due reviews (next_review_at <= now) --------------------------
    cursor.execute(f'''
        SELECT pi.id, pi.item_type, pi.topic_id, pi.lesson_id, pi.level
        FROM user_reviews ur
        JOIN practice_items pi ON pi.id = ur.practice_item_id
        WHERE ur.user_id = ?
          AND pi.status = 'published'
          AND ur.next_review_at IS NOT NULL
          AND ur.next_review_at <= ?{lvl_sql}
        ORDER BY ur.next_review_at ASC
    ''', [user_id, now_iso] + lvl_params)
    due_rows = cursor.fetchall()

    # ---- Pool 2: weak topics (recent accuracy below threshold) ----------------
    window_start = (now_dhaka() - timedelta(days=WEAK_TOPIC_WINDOW_DAYS)).isoformat()
    cursor.execute('''
        SELECT pi.topic_id AS topic_id,
               AVG(CASE WHEN dpi.answered_correct = 1 THEN 1.0 ELSE 0.0 END) AS acc,
               COUNT(*) AS n
        FROM daily_practice_items dpi
        JOIN daily_sessions ds ON ds.id = dpi.daily_session_id
        JOIN practice_items pi ON pi.id = dpi.practice_item_id
        WHERE ds.user_id = ?
          AND dpi.answered_at IS NOT NULL
          AND dpi.answered_at >= ?
        GROUP BY pi.topic_id
        HAVING n >= ? AND acc < ?
    ''', (user_id, window_start, WEAK_TOPIC_MIN_ANSWERS, WEAK_TOPIC_THRESHOLD))
    weak_topic_ids = [r['topic_id'] for r in cursor.fetchall() if r['topic_id'] is not None]

    weak_rows = []
    if weak_topic_ids:
        placeholders = ','.join('?' for _ in weak_topic_ids)
        cursor.execute(f'''
            SELECT pi.id, pi.item_type, pi.topic_id, pi.lesson_id, pi.level
            FROM practice_items pi
            WHERE pi.status = 'published'
              AND pi.topic_id IN ({placeholders}){lvl_sql}
            ORDER BY pi.topic_id, pi.id
        ''', weak_topic_ids + lvl_params)
        weak_rows = cursor.fetchall()

    # ---- Pool 3: incorrect retries (wrong recently, not yet SM-2-due) ---------
    retry_start = (now_dhaka() - timedelta(days=INCORRECT_RETRY_WINDOW_DAYS)).isoformat()
    cursor.execute(f'''
        SELECT DISTINCT pi.id, pi.item_type, pi.topic_id, pi.lesson_id, pi.level
        FROM daily_practice_items dpi
        JOIN daily_sessions ds ON ds.id = dpi.daily_session_id
        JOIN practice_items pi ON pi.id = dpi.practice_item_id
        LEFT JOIN user_reviews ur
          ON ur.user_id = ? AND ur.practice_item_id = pi.id
        WHERE ds.user_id = ?
          AND dpi.answered_correct = 0
          AND dpi.answered_at IS NOT NULL
          AND dpi.answered_at >= ?
          AND pi.status = 'published'
          AND (ur.next_review_at IS NULL OR ur.next_review_at > ?){lvl_sql}
    ''', [user_id, user_id, retry_start, now_iso] + lvl_params)
    incorrect_rows = cursor.fetchall()

    # ---- Pool 4: new items (not yet in user_reviews), preferring next lesson --
    cursor.execute('''
        SELECT l.topic_id
        FROM lessons l
        LEFT JOIN user_progress up
          ON up.lesson_id = l.id AND up.user_id = ? AND up.status = 'completed'
        WHERE up.id IS NULL
        ORDER BY l.sort_order ASC
        LIMIT 1
    ''', (user_id,))
    next_row = cursor.fetchone()
    preferred_topic = next_row['topic_id'] if next_row else None

    cursor.execute(f'''
        SELECT pi.id, pi.item_type, pi.topic_id, pi.lesson_id, pi.level
        FROM practice_items pi
        JOIN lessons l ON l.id = pi.lesson_id
        WHERE pi.status = 'published'
          AND pi.id NOT IN (SELECT practice_item_id FROM user_reviews WHERE user_id = ?){lvl_sql}
        ORDER BY (CASE WHEN pi.topic_id IS ? THEN 0 ELSE 1 END), l.sort_order, pi.id
    ''', [user_id] + lvl_params + [preferred_topic])
    new_rows = cursor.fetchall()

    # ---- Selection ------------------------------------------------------------
    due_target = round(target_size * WEIGHT_DUE)
    weak_target = round(target_size * WEIGHT_WEAK)
    incorrect_target = round(target_size * WEIGHT_INCORRECT)

    def take(rows, source, limit, respect_cap):
        added = 0
        for r in rows:
            if len(selected) >= target_size or added >= limit:
                break
            pid = r['id']
            if pid in selected_ids:
                continue
            if respect_cap and type_counter.get(r['item_type'], 0) >= max_per_type:
                continue
            add(pid, source, r['item_type'])
            added += 1

    # Phase A — honor per-pool targets and the diversity cap.
    take(due_rows, 'due_review', due_target, respect_cap=True)
    take(weak_rows, 'weak_topic', weak_target, respect_cap=True)
    take(incorrect_rows, 'incorrect_retry', incorrect_target, respect_cap=True)
    # New items absorb the remaining slots (this is how skipped weak/due share is
    # reallocated instead of under-filling).
    take(new_rows, 'new_item', target_size, respect_cap=True)

    # Phase B — if the diversity cap or short pools left us under target, refill
    # across all pools ignoring the cap (graceful degradation when few types).
    if len(selected) < target_size:
        for rows, source in (
            (due_rows, 'due_review'),
            (new_rows, 'new_item'),
            (weak_rows, 'weak_topic'),
            (incorrect_rows, 'incorrect_retry'),
        ):
            take(rows, source, target_size, respect_cap=False)
            if len(selected) >= target_size:
                break

    # Phase C — last resort: any published item in range (even already-reviewed)
    # so a healthy content pool never yields a needlessly short session.
    if len(selected) < target_size:
        cursor.execute(f'''
            SELECT pi.id, pi.item_type, pi.topic_id, pi.lesson_id, pi.level
            FROM practice_items pi
            WHERE pi.status = 'published'{lvl_sql}
            ORDER BY pi.id
        ''', lvl_params)
        take(cursor.fetchall(), 'new_item', target_size, respect_cap=False)

    # ---- Persist as daily_practice_items --------------------------------------
    for position, (pid, source) in enumerate(selected):
        cursor.execute('''
            INSERT INTO daily_practice_items
                (daily_session_id, practice_item_id, position, item_source)
            VALUES (?, ?, ?, ?)
        ''', (session_id, pid, position, source))


def load_session_items(cursor, session_id):
    """Return the ordered daily_practice_items joined with their content."""
    cursor.execute('''
        SELECT dpi.id AS dpi_id, dpi.position, dpi.item_source,
               dpi.answered_correct, dpi.answered_at,
               pi.id, pi.item_type, pi.topic_id, pi.lesson_id, pi.level,
               pi.question, pi.payload_json
        FROM daily_practice_items dpi
        JOIN practice_items pi ON pi.id = dpi.practice_item_id
        WHERE dpi.daily_session_id = ?
        ORDER BY dpi.position ASC, dpi.id ASC
    ''', (session_id,))
    items = []
    for row in cursor.fetchall():
        items.append(serialize_item(
            row,
            daily_practice_item_id=row['dpi_id'],
            item_source=row['item_source'],
            answered_correct=row['answered_correct'],
            answered_at=row['answered_at'],
        ))
    return items


# ── Routes ────────────────────────────────────────────────────────────────────

def load(app):
    @app.route('/api/practice/today', methods=['GET'])
    @cross_origin(supports_credentials=True)
    @login_required
    def practice_today():
        try:
            cursor = app.db.cursor()
            user_id = request.current_user['id']
            level_range = get_user_level_range(cursor, user_id)

            session_id, session_date = ensure_today_session_assembled(cursor, user_id, level_range)
            app.db.commit()

            items = load_session_items(cursor, session_id)
            cursor.execute('SELECT target_size, status FROM daily_sessions WHERE id = ?', (session_id,))
            meta = cursor.fetchone()

            return jsonify({
                'session_date': session_date,
                'daily_session_id': session_id,
                'target_size': meta['target_size'],
                'status': meta['status'],
                'items': items,
            })
        except Exception as e:
            return jsonify({'error': str(e)}), 500

    @app.route('/api/practice/review', methods=['GET'])
    @cross_origin(supports_credentials=True)
    @login_required
    def practice_review():
        try:
            cursor = app.db.cursor()
            user_id = request.current_user['id']
            level_range = get_user_level_range(cursor, user_id)
            lvl_sql, lvl_params = _level_clause(level_range)
            now_iso = now_dhaka().isoformat()

            cursor.execute(f'''
                SELECT pi.id, pi.item_type, pi.topic_id, pi.lesson_id, pi.level,
                       pi.question, pi.payload_json
                FROM user_reviews ur
                JOIN practice_items pi ON pi.id = ur.practice_item_id
                WHERE ur.user_id = ?
                  AND pi.status = 'published'
                  AND ur.next_review_at IS NOT NULL
                  AND ur.next_review_at <= ?{lvl_sql}
                ORDER BY ur.next_review_at ASC
            ''', [user_id, now_iso] + lvl_params)
            items = [serialize_item(row, item_source='due_review') for row in cursor.fetchall()]

            return jsonify({'due_count': len(items), 'items': items})
        except Exception as e:
            return jsonify({'error': str(e)}), 500

    @app.route('/api/practice/answer', methods=['POST'])
    @cross_origin(supports_credentials=True)
    @login_required
    def practice_answer():
        try:
            cursor = app.db.cursor()
            user_id = request.current_user['id']
            payload = request.get_json(silent=True) or {}

            practice_item_id = payload.get('practice_item_id')
            if practice_item_id is None:
                return jsonify({'error': 'practice_item_id is required'}), 400
            practice_item_id = int(practice_item_id)

            # Only published items are answerable.
            cursor.execute(
                "SELECT id FROM practice_items WHERE id = ? AND status = 'published'",
                (practice_item_id,),
            )
            if cursor.fetchone() is None:
                return jsonify({'error': 'practice item not found or not published'}), 404

            correct = bool(payload.get('correct'))
            quality = payload.get('quality')
            daily_practice_item_id = payload.get('daily_practice_item_id')

            # 1) SM-2 update.
            review = apply_review(cursor, user_id, practice_item_id, correct, quality)

            # 2) XP ledger + denormalized total (only for correct answers).
            if correct:
                cursor.execute('''
                    INSERT INTO xp_history (user_id, delta, reason, ref_type, ref_id, created_at)
                    VALUES (?, ?, 'practice_correct', 'practice_item', ?, ?)
                ''', (user_id, PRACTICE_XP_CORRECT, practice_item_id, now_dhaka().isoformat()))
                cursor.execute(
                    'UPDATE users SET total_xp = COALESCE(total_xp, 0) + ? WHERE id = ?',
                    (PRACTICE_XP_CORRECT, user_id),
                )

            # 3) Ensure today's session exists (and is assembled), then record the
            #    answer against a daily_practice_items row so the day counts toward
            #    the streak.
            level_range = get_user_level_range(cursor, user_id)
            session_id, _ = ensure_today_session_assembled(cursor, user_id, level_range)
            answered_at = now_dhaka().isoformat()

            marked = False
            if daily_practice_item_id is not None:
                cursor.execute('''
                    UPDATE daily_practice_items
                    SET answered_correct = ?, answered_at = ?
                    WHERE id = ? AND daily_session_id = ?
                ''', (1 if correct else 0, answered_at, int(daily_practice_item_id), session_id))
                marked = cursor.rowcount > 0

            if not marked:
                # No (valid) dpi id — e.g. a /review answer. If this item is already
                # in today's session and unanswered, mark that row; otherwise attach
                # a new answered row so ≥1 answer still credits the streak.
                cursor.execute('''
                    SELECT id FROM daily_practice_items
                    WHERE daily_session_id = ? AND practice_item_id = ? AND answered_at IS NULL
                    ORDER BY position ASC LIMIT 1
                ''', (session_id, practice_item_id))
                existing = cursor.fetchone()
                if existing is not None:
                    cursor.execute(
                        'UPDATE daily_practice_items SET answered_correct = ?, answered_at = ? WHERE id = ?',
                        (1 if correct else 0, answered_at, existing['id']),
                    )
                else:
                    cursor.execute(
                        'SELECT COALESCE(MAX(position), -1) + 1 AS next_pos FROM daily_practice_items WHERE daily_session_id = ?',
                        (session_id,),
                    )
                    next_pos = cursor.fetchone()['next_pos']
                    cursor.execute('''
                        INSERT INTO daily_practice_items
                            (daily_session_id, practice_item_id, position, item_source, answered_correct, answered_at)
                        VALUES (?, ?, ?, 'due_review', ?, ?)
                    ''', (session_id, practice_item_id, next_pos, 1 if correct else 0, answered_at))

            # 4) Advance session status (cosmetic; streak credit comes from the
            #    answered_at clause recompute_streak already checks).
            cursor.execute(
                'SELECT COUNT(*) AS total, SUM(CASE WHEN answered_at IS NOT NULL THEN 1 ELSE 0 END) AS answered '
                'FROM daily_practice_items WHERE daily_session_id = ?',
                (session_id,),
            )
            counts = cursor.fetchone()
            if counts['total'] and counts['answered'] >= counts['total']:
                cursor.execute(
                    "UPDATE daily_sessions SET status = 'completed', completed_at = ? WHERE id = ?",
                    (answered_at, session_id),
                )
            else:
                cursor.execute(
                    "UPDATE daily_sessions SET status = 'in_progress' WHERE id = ? AND status = 'assembled'",
                    (session_id,),
                )

            app.db.commit()

            # 5) Recompute the streak now that today has an answered item.
            current_streak = recompute_streak(cursor, user_id)
            app.db.commit()

            return jsonify({
                'success': True,
                'correct': correct,
                'xp_awarded': PRACTICE_XP_CORRECT if correct else 0,
                'review': review,
                'current_streak': current_streak,
            })
        except Exception as e:
            return jsonify({'error': str(e)}), 500
