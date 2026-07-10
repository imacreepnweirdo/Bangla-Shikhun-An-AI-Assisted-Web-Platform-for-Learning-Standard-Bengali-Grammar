CREATE TABLE IF NOT EXISTS user_reviews (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id          INTEGER NOT NULL REFERENCES users(id),
  practice_item_id INTEGER NOT NULL REFERENCES practice_items(id),
  last_seen        TEXT,
  correct_count    INTEGER DEFAULT 0,
  incorrect_count  INTEGER DEFAULT 0,
  ease_factor      REAL NOT NULL DEFAULT 2.5,
  interval_days    INTEGER NOT NULL DEFAULT 0,
  next_review_at   TEXT,
  UNIQUE(user_id, practice_item_id)
);
