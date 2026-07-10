CREATE TABLE IF NOT EXISTS generation_batches (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  requested_by   INTEGER NOT NULL REFERENCES users(id),
  track_id       INTEGER REFERENCES tracks(id),
  unit_id        INTEGER REFERENCES units(id),
  topic_id       INTEGER REFERENCES grammar_topics(id),
  lesson_id      INTEGER REFERENCES lessons(id),   -- Phase 8: primary generation target; topic_id is derived from it
  item_type      TEXT NOT NULL,
  target_level   INTEGER,
  target_count   INTEGER NOT NULL,
  model          TEXT NOT NULL,
  prompt         TEXT NOT NULL,
  raw_response   TEXT,
  status         TEXT NOT NULL DEFAULT 'running',  -- 'running'|'completed'|'failed'
  counts_json    TEXT,   -- {"generated":10,"valid":8,"duplicate":1,"pending_review":7,"published":0,"rejected":2}
  created_at     TEXT NOT NULL DEFAULT (datetime('now')),
  completed_at   TEXT
);
