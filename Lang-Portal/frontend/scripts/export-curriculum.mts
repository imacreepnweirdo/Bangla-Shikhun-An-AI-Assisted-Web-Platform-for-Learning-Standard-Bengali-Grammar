// Migration helper: dumps CURRICULUM to JSON for backend/scripts/migrate_curriculum.py.
// Re-run this (then migrate_curriculum.py, then `invoke init-db`) any time curriculum.ts
// changes — see backend/seed/README.md.
// Run with: node --experimental-strip-types scripts/export-curriculum.mts
import { writeFileSync } from 'node:fs';
import { CURRICULUM } from '../src/data/curriculum.ts';

const OUT_PATH = '../backend-flask/seed/_curriculum_export.json';
writeFileSync(OUT_PATH, JSON.stringify(CURRICULUM, null, 2), 'utf-8');
console.log(`Exported ${CURRICULUM.length} units to ${OUT_PATH}`);
