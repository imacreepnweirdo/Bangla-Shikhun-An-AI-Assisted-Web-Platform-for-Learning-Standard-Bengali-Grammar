#!/usr/bin/env bash
# download-model.sh — Downloads csebuetnlp/banglabert into ./models/banglabert
# Run this ONCE before starting the platform for the first time.
# The model (~400 MB) will be saved locally and mounted into the flask-backend container.

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
MODEL_DIR="$SCRIPT_DIR/models/banglabert"

echo "📥 BanglaBERT Model Downloader"
echo "================================"

# Check if model already exists
if [ -f "$MODEL_DIR/config.json" ]; then
  echo "✅ Model already downloaded at: $MODEL_DIR"
  echo "   Delete '$MODEL_DIR' and re-run this script to re-download."
  exit 0
fi

echo "📂 Target directory: $MODEL_DIR"
mkdir -p "$MODEL_DIR"

# Try to use the project venv first; otherwise fall back to system python3
PYTHON=""
VENV_PYTHON="$SCRIPT_DIR/Lang-Portal/backend-flask/venv/bin/python"
if [ -x "$VENV_PYTHON" ]; then
  PYTHON="$VENV_PYTHON"
  echo "🐍 Using venv Python: $VENV_PYTHON"
elif command -v python3 &>/dev/null; then
  PYTHON="python3"
  echo "🐍 Using system python3"
else
  echo "❌ No Python found. Please install Python 3 or activate your venv."
  exit 1
fi

# Ensure transformers is installed for the chosen python
if ! "$PYTHON" -c "import transformers" 2>/dev/null; then
  echo "📦 Installing transformers in the chosen Python environment..."
  "$PYTHON" -m pip install --quiet transformers torch sentencepiece
fi

echo ""
echo "⬇️  Downloading csebuetnlp/banglabert from HuggingFace (~400 MB)..."
echo "   This may take a few minutes on first run."
echo ""

"$PYTHON" - <<EOF
from transformers import AutoTokenizer, AutoModel
import os

model_id = "csebuetnlp/banglabert"
save_path = "$MODEL_DIR"

print(f"Downloading tokenizer...")
tok = AutoTokenizer.from_pretrained(model_id)
tok.save_pretrained(save_path)

print(f"Downloading model weights...")
mdl = AutoModel.from_pretrained(model_id)
mdl.save_pretrained(save_path)

print(f"\\n✅ Model saved to: {save_path}")
EOF

echo ""
echo "🎉 Done! You can now run ./start-platform.sh"
