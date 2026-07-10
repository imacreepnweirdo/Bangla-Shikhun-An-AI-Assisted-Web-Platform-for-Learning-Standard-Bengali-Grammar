CREATE TABLE IF NOT EXISTS units (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  key         TEXT NOT NULL UNIQUE,   -- 'dhonitattwo'
  title       TEXT NOT NULL,          -- 'ধ্বনিতত্ত্ব'
  title_en    TEXT,
  subtitle    TEXT,
  icon        TEXT,
  color       TEXT,
  text_color  TEXT,
  sort_order  INTEGER DEFAULT 0
);
