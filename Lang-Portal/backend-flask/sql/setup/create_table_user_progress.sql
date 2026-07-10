CREATE TABLE IF NOT EXISTS user_progress (
  id                  INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id             INTEGER NOT NULL REFERENCES users(id),
  lesson_id           INTEGER NOT NULL REFERENCES lessons(id),
  status              TEXT NOT NULL DEFAULT 'not_started', -- 'not_started'|'in_progress'|'completed'
  score               INTEGER DEFAULT 0,
  total               INTEGER DEFAULT 0,
  xp_earned           INTEGER DEFAULT 0,
  attempts            INTEGER DEFAULT 0,
  first_completed_at  TEXT,
  last_attempted_at   TEXT,
  UNIQUE(user_id, lesson_id)
);
