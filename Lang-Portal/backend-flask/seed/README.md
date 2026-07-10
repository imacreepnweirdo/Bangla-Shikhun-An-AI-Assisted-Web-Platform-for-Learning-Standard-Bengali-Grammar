# Seed data

Most files here are hand-authored (`tracks.json`, `units.json`, `track_units.json`,
`grammar_topics.json`) or long-standing vocabulary/activity seeds. They're imported
idempotently (skip-if-present, keyed by `key`/`id`) by `lib/db.py`'s `import_*`
methods, called from `Db.init()`/`Db.ensure_bootstrap()` — safe to re-run `invoke
init-db` any time.

## Curriculum content (`lessons.json`, `lesson_sections.json`, `practice_items.json`)

These three are **generated**, not hand-authored. Their source of truth is
`frontend/src/data/curriculum.ts` — never edit them directly.

If `curriculum.ts` changes (a lesson is added/edited, practice items change, etc.),
regenerate them:

```bash
invoke migrate-curriculum   # from backend-flask/
invoke init-db
```

This runs, in order:
1. `frontend/scripts/export-curriculum.mts` (via Node's native TS support —
   `node --experimental-strip-types`) — dumps the `CURRICULUM` array to
   `seed/_curriculum_export.json` (transient, not committed).
2. `scripts/migrate_curriculum.py` — transforms that export into the three seed
   files above, using the lesson→topic assignment hard-coded in that script and
   the already-seeded `units.json`/`grammar_topics.json`. It **aborts** (does not
   write partial output) if the curriculum source and the topic map disagree, or
   if any lesson is missing a topic, or any topic ends up with zero lessons — so
   the two files can never silently drift apart.

If you add a new lesson to `curriculum.ts`, add its `id -> topic_key` entry to
`LESSON_TOPIC_MAP` in `scripts/migrate_curriculum.py` (and a new row to
`grammar_topics.json` if it needs a new topic) before re-running.

`curriculum.ts` itself is never deleted — it stays in the frontend repo as both
this migration source and the offline fallback the app falls back to when the
backend is unreachable.
