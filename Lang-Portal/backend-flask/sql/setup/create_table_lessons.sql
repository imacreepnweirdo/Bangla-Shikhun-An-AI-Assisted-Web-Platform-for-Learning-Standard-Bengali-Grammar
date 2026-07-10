CREATE TABLE IF NOT EXISTS lessons (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  topic_id    INTEGER NOT NULL REFERENCES grammar_topics(id),
  unit_id     INTEGER NOT NULL REFERENCES units(id),  -- denormalized for query convenience
  key         TEXT NOT NULL UNIQUE,   -- 'lesson-01-bornomala-porichoy'
  title       TEXT NOT NULL,
  title_en    TEXT,
  icon        TEXT,
  level       INTEGER NOT NULL,       -- 1-5, same meaning as CurriculumLesson.level today
  sort_order  INTEGER DEFAULT 0,
  source      TEXT NOT NULL DEFAULT 'seed',   -- 'seed' | 'authored'
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);
