CREATE TABLE IF NOT EXISTS tracks (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  key         TEXT NOT NULL UNIQUE,   -- 'school_3_5' | 'school_6_8' | 'school_9_12' | 'bcs' | 'general'
  name        TEXT NOT NULL,          -- Bengali display name
  name_en     TEXT,
  description TEXT,
  min_level   INTEGER NOT NULL DEFAULT 1,
  max_level   INTEGER NOT NULL DEFAULT 5,
  sort_order  INTEGER DEFAULT 0
);
