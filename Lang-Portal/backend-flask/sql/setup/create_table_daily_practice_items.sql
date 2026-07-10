CREATE TABLE IF NOT EXISTS daily_practice_items (
  id                INTEGER PRIMARY KEY AUTOINCREMENT,
  daily_session_id  INTEGER NOT NULL REFERENCES daily_sessions(id),
  practice_item_id  INTEGER NOT NULL REFERENCES practice_items(id),
  position          INTEGER NOT NULL,
  item_source       TEXT NOT NULL,  -- 'due_review'|'new_item'|'weak_topic'|'incorrect_retry'
  answered_correct  INTEGER,        -- nullable bool (0/1/NULL)
  answered_at       TEXT
);
