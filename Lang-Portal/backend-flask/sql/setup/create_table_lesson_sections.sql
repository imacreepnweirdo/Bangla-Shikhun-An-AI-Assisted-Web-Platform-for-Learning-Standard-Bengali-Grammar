CREATE TABLE IF NOT EXISTS lesson_sections (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  lesson_id    INTEGER NOT NULL REFERENCES lessons(id),
  sort_order   INTEGER NOT NULL,
  section_type TEXT NOT NULL,   -- 'intro'|'definition'|'rule'|'table'|'example'|'mistake'|'tip'|'paragraph'|'letter_item'|'grammar_item'
  icon         TEXT,
  title        TEXT,
  body         TEXT,
  items_json   TEXT,   -- JSON array — same shape as ReadingSection.items (string[])
  table_json   TEXT,   -- JSON {headers:[], rows:[[]]} — same shape as ReadingSection.table
  payload_json TEXT    -- full LetterItem/GrammarItem dict, for section_type in ('letter_item','grammar_item')
);
