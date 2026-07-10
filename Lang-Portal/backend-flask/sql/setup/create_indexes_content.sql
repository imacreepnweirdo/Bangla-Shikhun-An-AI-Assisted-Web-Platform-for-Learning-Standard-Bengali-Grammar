-- user_progress(user_id, lesson_id) and daily_sessions(user_id, session_date) are already
-- covered by their UNIQUE constraints (SQLite auto-creates a backing index) — no separate
-- CREATE INDEX needed for those.
CREATE INDEX IF NOT EXISTS idx_user_reviews_due       ON user_reviews(user_id, next_review_at);
CREATE INDEX IF NOT EXISTS idx_practice_items_serving ON practice_items(status, topic_id, level);
