CREATE TABLE IF NOT EXISTS track_units (
  track_id   INTEGER NOT NULL REFERENCES tracks(id),
  unit_id    INTEGER NOT NULL REFERENCES units(id),
  sort_order INTEGER DEFAULT 0,
  PRIMARY KEY (track_id, unit_id)
);
