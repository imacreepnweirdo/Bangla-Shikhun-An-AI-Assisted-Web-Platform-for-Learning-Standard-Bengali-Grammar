CREATE TABLE IF NOT EXISTS xp_history (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id    INTEGER NOT NULL REFERENCES users(id),
  delta      INTEGER NOT NULL,
  reason     TEXT NOT NULL,   -- 'lesson_complete'|'practice_correct'|'streak_bonus'|'achievement'|'migration_import'
  ref_type   TEXT,            -- 'lesson'|'practice_item'|'achievement'
  ref_id     INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
