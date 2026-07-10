CREATE TABLE IF NOT EXISTS words (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  bangla TEXT NOT NULL,
  banglish TEXT,
  english TEXT NOT NULL,
  parts TEXT NOT NULL DEFAULT '[]',
  part_of_speech TEXT,
  grammar_tags TEXT,
  audio_url TEXT,
  phonetic_hint TEXT
);
