CREATE TABLE IF NOT EXISTS achievements (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  key           TEXT NOT NULL UNIQUE,   -- 'streak_7', 'lessons_10'
  title         TEXT NOT NULL,
  description   TEXT,
  icon          TEXT,
  criteria_json TEXT NOT NULL   -- {"type":"streak","value":7}
);
