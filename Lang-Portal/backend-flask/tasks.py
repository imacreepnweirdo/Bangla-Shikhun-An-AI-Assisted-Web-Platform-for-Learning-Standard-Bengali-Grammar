from invoke import task
from lib.db import db

@task
def init_db(c):
  from flask import Flask
  app = Flask(__name__)
  db.init(app)
  print("Database initialized successfully.")

@task
def migrate_curriculum(c):
  """Regenerate seed/lessons.json, lesson_sections.json, practice_items.json from
  frontend/src/data/curriculum.ts. Run this, then `invoke init-db`, whenever
  curriculum.ts changes. See seed/README.md."""
  import subprocess
  frontend_dir = '../frontend'
  print("1/2: exporting curriculum.ts via Node...")
  subprocess.run(
    ['node', '--experimental-strip-types', 'scripts/export-curriculum.mts'],
    cwd=frontend_dir, check=True,
  )
  print("2/2: running Python transform...")
  subprocess.run(['python', 'scripts/migrate_curriculum.py'], check=True)