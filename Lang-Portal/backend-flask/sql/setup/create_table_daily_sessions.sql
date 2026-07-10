CREATE TABLE IF NOT EXISTS daily_sessions (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id      INTEGER NOT NULL REFERENCES users(id),
  session_date TEXT NOT NULL,   -- 'YYYY-MM-DD', Asia/Dhaka calendar day (see lib/timeutil.today_dhaka)
  target_size  INTEGER NOT NULL,
  status       TEXT NOT NULL DEFAULT 'assembled', -- 'assembled'|'in_progress'|'completed'
  created_at   TEXT NOT NULL DEFAULT (datetime('now')),
  completed_at TEXT,
  is_migrated  INTEGER NOT NULL DEFAULT 0,
  UNIQUE(user_id, session_date)
);
