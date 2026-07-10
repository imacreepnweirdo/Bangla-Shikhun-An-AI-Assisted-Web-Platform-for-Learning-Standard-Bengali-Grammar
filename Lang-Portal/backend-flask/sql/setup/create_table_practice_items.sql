CREATE TABLE IF NOT EXISTS practice_items (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  item_type     TEXT NOT NULL,   -- 'mcq'|'fill'|'error'|'tf'|'tapword'|'vocab_flashcard'|'pronunciation'
  topic_id      INTEGER REFERENCES grammar_topics(id),
  lesson_id     INTEGER REFERENCES lessons(id),        -- nullable; item may belong to a topic only
  word_id       INTEGER REFERENCES words(id),          -- nullable; set only for vocab_flashcard items
  level         INTEGER NOT NULL,
  question      TEXT NOT NULL,
  payload_json  TEXT NOT NULL,   -- shape depends on item_type

  source              TEXT NOT NULL DEFAULT 'seed',       -- 'seed'|'authored'|'ai_generated'
  status              TEXT NOT NULL DEFAULT 'published',   -- 'draft'|'pending_review'|'published'|'rejected'|'archived'
  difficulty          TEXT,          -- 'easy'|'medium'|'hard'
  duplicate_of        INTEGER REFERENCES practice_items(id),
  validation_notes    TEXT,
  reviewed_by         INTEGER REFERENCES users(id),
  review_notes        TEXT,
  created_at          TEXT NOT NULL DEFAULT (datetime('now')),
  published_at        TEXT,
  generation_batch_id INTEGER REFERENCES generation_batches(id)
);
