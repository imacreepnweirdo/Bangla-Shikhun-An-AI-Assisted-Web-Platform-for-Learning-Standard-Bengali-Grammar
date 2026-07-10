"""
Phase 2 migration: converts frontend/src/data/curriculum.ts (already exported to
seed/_curriculum_export.json by frontend/scripts/export-curriculum.mts) into the
backend seed files lessons.json / lesson_sections.json / practice_items.json.

Also asserts the curriculum source agrees with the already-seeded units.json
(Phase 1) and with the lesson->topic assignment below — any disagreement stops
the migration rather than seeding silently-wrong data.

Usage (from backend-flask/):
    node --experimental-strip-types ../frontend/scripts/export-curriculum.mts
    python scripts/migrate_curriculum.py
    invoke init-db

Re-run this whenever curriculum.ts changes (see seed/README.md).
"""
import json
import sys
from pathlib import Path

SEED_DIR = Path(__file__).resolve().parent.parent / 'seed'
CURRICULUM_EXPORT = SEED_DIR / '_curriculum_export.json'
GRAMMAR_TOPICS = SEED_DIR / 'grammar_topics.json'
UNITS_JSON = SEED_DIR / 'units.json'

# Fixed, stable per-unit keys — must match seed/units.json (Phase 1), in curriculum order.
UNIT_KEYS_BY_ORDER = {
    1: 'dhonitattwo',
    2: 'shobdotottwo',
    3: 'bakkotottwo',
    4: 'orthotottwo',
}

# Verified lesson-id -> topic-key assignment (Phase 2 go-ahead).
LESSON_TOPIC_MAP = {
    1: 'borno_o_dhoni', 2: 'borno_o_dhoni', 3: 'borno_o_dhoni', 4: 'borno_o_dhoni',
    5: 'juktoborno_fola', 6: 'juktoborno_fola',
    7: 'noto_sho_bidhan', 8: 'noto_sho_bidhan',
    9: 'pod_prokoron', 10: 'pod_prokoron', 11: 'pod_prokoron', 12: 'pod_prokoron', 13: 'pod_prokoron',
    14: 'shobder_utso',
    15: 'upasarga',
    16: 'protyoy',
    17: 'shondhi',
    18: 'shomas',
    19: 'karok_bibhokti',
    20: 'bakko_gothon', 21: 'bakko_gothon',
    22: 'biramchinho',
    23: 'shuddho_banan',
    24: 'bagdhara_probad', 25: 'bagdhara_probad',
    26: 'shobdartho',
    27: 'shomarthok_biporit', 28: 'shomarthok_biporit',
    29: 'shobder_shrenibibhag',
    30: 'sharbik_porjalochona',
}


def fail(msg: str):
    print(f"MIGRATION ABORTED: {msg}", file=sys.stderr)
    sys.exit(1)


def main():
    if not CURRICULUM_EXPORT.exists():
        fail(
            f"{CURRICULUM_EXPORT} not found — run the Node export script first:\n"
            f"  cd frontend && node --experimental-strip-types scripts/export-curriculum.mts"
        )

    curriculum = json.loads(CURRICULUM_EXPORT.read_text(encoding='utf-8'))
    topics = json.loads(GRAMMAR_TOPICS.read_text(encoding='utf-8'))
    units_seed = json.loads(UNITS_JSON.read_text(encoding='utf-8'))

    topics_by_key = {t['key']: t for t in topics}

    # --- Guard: curriculum unit order/titles must match the already-seeded units.json ---
    if len(curriculum) != len(units_seed):
        fail(f"curriculum.ts has {len(curriculum)} units but seed/units.json has {len(units_seed)}")

    for idx, (cur_unit, seed_unit) in enumerate(zip(curriculum, units_seed), start=1):
        if cur_unit['title'] != seed_unit['title']:
            fail(
                f"unit order {idx} mismatch: curriculum.ts='{cur_unit['title']}' "
                f"vs units.json='{seed_unit['title']}'"
            )

    lessons_out = []
    lesson_sections_out = []
    practice_items_out = []

    seen_lesson_ids = set()
    topic_lesson_counts = {k: 0 for k in topics_by_key}

    for unit_order, unit in enumerate(curriculum, start=1):
        unit_key = UNIT_KEYS_BY_ORDER[unit_order]

        for lesson in unit['lessons']:
            lesson_id = lesson['id']
            seen_lesson_ids.add(lesson_id)

            topic_key = LESSON_TOPIC_MAP.get(lesson_id)
            if topic_key is None:
                fail(f"lesson id {lesson_id} ('{lesson['title']}') has no topic assignment")

            topic = topics_by_key.get(topic_key)
            if topic is None:
                fail(f"topic key '{topic_key}' (lesson {lesson_id}) not found in grammar_topics.json")

            # Guard #2: curriculum-derived unit must match the topic's declared unit.
            if topic['unit_order'] != unit_order:
                fail(
                    f"lesson {lesson_id} ('{lesson['title']}') is nested under curriculum unit "
                    f"#{unit_order} ('{unit['title']}'), but its assigned topic '{topic_key}' "
                    f"belongs to unit_order={topic['unit_order']} ('{topic['unit_title']}'). "
                    f"Topic map and curriculum source disagree — fix before re-running."
                )

            topic_lesson_counts[topic_key] += 1

            lessons_out.append({
                'id': lesson_id,
                'topic_key': topic_key,
                'unit_key': unit_key,
                'key': f"lesson-{lesson_id:02d}",
                'title': lesson['title'],
                'title_en': lesson.get('titleEn'),
                'icon': lesson.get('icon'),
                'level': lesson['level'],
                'sort_order': lesson_id,
            })

            # --- reading sections ---
            reading = lesson.get('reading') or []
            for sort_order, section in enumerate(reading, start=1):
                lesson_sections_out.append({
                    'lesson_id': lesson_id,
                    'sort_order': sort_order,
                    'section_type': section['type'],
                    'icon': section.get('icon'),
                    'title': section.get('title'),
                    'body': section.get('body'),
                    'items_json': json.dumps(section['items'], ensure_ascii=False) if section.get('items') is not None else None,
                    'table_json': json.dumps(section['table'], ensure_ascii=False) if section.get('table') is not None else None,
                    'payload_json': None,
                })

            # --- letter/grammar items (continue the sort_order sequence) ---
            base_sort = len(reading)
            for j, item in enumerate(lesson.get('items') or [], start=1):
                is_letter = 'char' in item
                lesson_sections_out.append({
                    'lesson_id': lesson_id,
                    'sort_order': base_sort + j,
                    'section_type': 'letter_item' if is_letter else 'grammar_item',
                    'icon': None,
                    'title': None,
                    'body': None,
                    'items_json': None,
                    'table_json': None,
                    'payload_json': json.dumps(item, ensure_ascii=False),
                })

            # --- practice items ---
            practice = lesson.get('practice') or {}

            for mcq in practice.get('mcqs') or []:
                practice_items_out.append({
                    'item_type': 'mcq', 'topic_key': topic_key, 'lesson_id': lesson_id,
                    'level': lesson['level'], 'question': mcq['question'],
                    'payload_json': json.dumps(
                        {'opts': mcq['opts'], 'correct': mcq['correct'], 'explanation': mcq['explanation']},
                        ensure_ascii=False,
                    ),
                })
            for fill in practice.get('fills') or []:
                practice_items_out.append({
                    'item_type': 'fill', 'topic_key': topic_key, 'lesson_id': lesson_id,
                    'level': lesson['level'], 'question': fill['sentence'],
                    'payload_json': json.dumps(
                        {'answer': fill['answer'], 'hint': fill.get('hint')}, ensure_ascii=False
                    ),
                })
            for err in practice.get('errors') or []:
                practice_items_out.append({
                    'item_type': 'error', 'topic_key': topic_key, 'lesson_id': lesson_id,
                    'level': lesson['level'], 'question': err['sentence'],
                    'payload_json': json.dumps(
                        {
                            'errorWord': err['errorWord'],
                            'correctWord': err['correctWord'],
                            'explanation': err['explanation'],
                        },
                        ensure_ascii=False,
                    ),
                })
            for tf in practice.get('tfs') or []:
                practice_items_out.append({
                    'item_type': 'tf', 'topic_key': topic_key, 'lesson_id': lesson_id,
                    'level': lesson['level'], 'question': tf['statement'],
                    'payload_json': json.dumps(
                        {'isTrue': tf['isTrue'], 'explanation': tf['explanation']}, ensure_ascii=False
                    ),
                })
            for tap in practice.get('tapSentences') or []:
                practice_items_out.append({
                    'item_type': 'tapword', 'topic_key': topic_key, 'lesson_id': lesson_id,
                    'level': lesson['level'], 'question': tap['sentence'],
                    'payload_json': json.dumps(
                        {'blanks': tap['blanks'], 'answer': tap['answer']}, ensure_ascii=False
                    ),
                })

    # --- Guard: every curriculum lesson has a topic and vice versa; no orphan topics ---
    expected_ids = set(LESSON_TOPIC_MAP.keys())
    if seen_lesson_ids != expected_ids:
        missing = expected_ids - seen_lesson_ids
        extra = seen_lesson_ids - expected_ids
        fail(f"lesson id mismatch between curriculum.ts and topic map. missing={missing} extra={extra}")

    orphan_topics = [k for k, c in topic_lesson_counts.items() if c == 0]
    if orphan_topics:
        fail(f"topics with zero lessons assigned: {orphan_topics}")

    (SEED_DIR / 'lessons.json').write_text(
        json.dumps(lessons_out, ensure_ascii=False, indent=2), encoding='utf-8'
    )
    (SEED_DIR / 'lesson_sections.json').write_text(
        json.dumps(lesson_sections_out, ensure_ascii=False, indent=2), encoding='utf-8'
    )
    (SEED_DIR / 'practice_items.json').write_text(
        json.dumps(practice_items_out, ensure_ascii=False, indent=2), encoding='utf-8'
    )

    print(
        f"OK: {len(lessons_out)} lessons, {len(lesson_sections_out)} lesson_sections, "
        f"{len(practice_items_out)} practice_items written to {SEED_DIR}"
    )
    print(f"Topic lesson counts: {topic_lesson_counts}")


if __name__ == '__main__':
    main()
