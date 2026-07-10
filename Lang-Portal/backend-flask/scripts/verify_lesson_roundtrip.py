"""
Phase 3 verification: reconstructs lessons via routes.content.build_lesson_payload()
and deep-equals them against the curriculum.ts source
(seed/_curriculum_export.json — regenerate first if stale:
    cd ../frontend && node --experimental-strip-types scripts/export-curriculum.mts
).

Usage (from backend-flask/):
    python scripts/verify_lesson_roundtrip.py [lesson_id ...]
"""
import json
import sqlite3
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from routes.content import build_lesson_payload

SEED_DIR = Path(__file__).resolve().parent.parent / 'seed'
CURRICULUM_EXPORT = SEED_DIR / '_curriculum_export.json'
DEFAULT_LESSON_IDS = [1, 7, 18]


def find_source_lesson(curriculum, lesson_id):
    for unit in curriculum:
        for lesson in unit['lessons']:
            if lesson['id'] == lesson_id:
                return lesson
    return None


def main():
    if not CURRICULUM_EXPORT.exists():
        print(f"MISSING: {CURRICULUM_EXPORT} — run the Node export script first", file=sys.stderr)
        sys.exit(1)

    lesson_ids = [int(a) for a in sys.argv[1:]] or DEFAULT_LESSON_IDS
    curriculum = json.loads(CURRICULUM_EXPORT.read_text(encoding='utf-8'))

    conn = sqlite3.connect('words.db')
    conn.row_factory = sqlite3.Row
    cursor = conn.cursor()

    failures = 0
    for lesson_id in lesson_ids:
        source = find_source_lesson(curriculum, lesson_id)
        if source is None:
            print(f"lesson {lesson_id}: NOT FOUND in curriculum export")
            failures += 1
            continue

        rebuilt = build_lesson_payload(cursor, lesson_id)
        if rebuilt is None:
            print(f"lesson {lesson_id}: NOT FOUND in DB")
            failures += 1
            continue

        if source == rebuilt:
            print(f"lesson {lesson_id}: OK ({source['title']})")
        else:
            failures += 1
            print(f"lesson {lesson_id}: MISMATCH ({source['title']})")
            src_lines = json.dumps(source, ensure_ascii=False, indent=2, sort_keys=True).splitlines()
            reb_lines = json.dumps(rebuilt, ensure_ascii=False, indent=2, sort_keys=True).splitlines()
            import difflib
            diff = list(difflib.unified_diff(src_lines, reb_lines, fromfile='source', tofile='rebuilt', lineterm=''))
            print('\n'.join(diff[:80]))

    conn.close()

    if failures:
        print(f"\n{failures} lesson(s) FAILED round-trip check", file=sys.stderr)
        sys.exit(1)
    print(f"\nAll {len(lesson_ids)} lessons round-trip correctly.")


if __name__ == '__main__':
    main()
