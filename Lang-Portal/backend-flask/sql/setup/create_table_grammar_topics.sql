CREATE TABLE IF NOT EXISTS grammar_topics (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  unit_id     INTEGER NOT NULL REFERENCES units(id),
  key         TEXT NOT NULL UNIQUE,   -- 'shondhi', 'shomas', 'karok_bibhokti'
  title       TEXT NOT NULL,          -- 'সন্ধি'
  title_en    TEXT,
  description TEXT,
  sort_order  INTEGER DEFAULT 0
);
