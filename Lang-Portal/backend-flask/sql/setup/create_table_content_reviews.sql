CREATE TABLE IF NOT EXISTS content_reviews (
  id                INTEGER PRIMARY KEY AUTOINCREMENT,
  practice_item_id  INTEGER NOT NULL REFERENCES practice_items(id),
  reviewer_id       INTEGER NOT NULL REFERENCES users(id),
  action            TEXT NOT NULL,   -- 'approve'|'edit'|'reject'
  reason            TEXT,
  previous_status   TEXT NOT NULL,
  new_status        TEXT NOT NULL,
  created_at        TEXT NOT NULL DEFAULT (datetime('now'))
);
