#!/usr/bin/env bash
# start-platform.sh — Starts the full Bangla Language Learning Platform via Docker Compose.
set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

echo "🚀 Starting Full Bangla Language Learning Platform..."
echo ""

# ── 1. Check model ─────────────────────────────────────────────────────────
MODEL_DIR="$SCRIPT_DIR/models/banglabert"
if [ ! -f "$MODEL_DIR/config.json" ]; then
  echo "⚠️  BanglaBERT model not found at $MODEL_DIR"
  echo "   Running model download script first..."
  echo ""
  bash "$SCRIPT_DIR/download-model.sh"
  echo ""
else
  echo "✅ BanglaBERT model found at $MODEL_DIR"
fi

# ── 2. Clean up stale containers (keep volumes — preserves Ollama model cache) ──
echo "🧹 Stopping any running stack containers..."
docker compose -f "$SCRIPT_DIR/docker-compose.yml" down --remove-orphans 2>/dev/null || true

# Also remove individually-named stale containers that might conflict
for name in ollama-server hybrid-backend flask-backend react-frontend; do
  if docker ps -aq -f name="^/${name}$" | grep -q .; then
    echo "   Removing stale container: $name"
    docker rm -f "$name" 2>/dev/null || true
  fi
done

# ── 3. Build & start the full stack ───────────────────────────────────────
echo ""
echo "🐳 Building and starting all services..."
docker compose -f "$SCRIPT_DIR/docker-compose.yml" up --build -d

# ── 4. Wait for Flask backend to be healthy ────────────────────────────────
echo ""
echo "⏳ Waiting for Flask backend to become healthy..."
MAX_RETRIES=15
for i in $(seq 1 $MAX_RETRIES); do
  if curl -sf http://localhost:5000/api/ai/health >/dev/null 2>&1; then
    echo "✅ Flask backend is healthy!"
    break
  fi
  if [ "$i" -eq "$MAX_RETRIES" ]; then
    echo "❌ Flask backend did not become healthy after $((MAX_RETRIES * 10)) seconds."
    echo "   Check logs: docker compose logs flask-backend"
    exit 1
  fi
  echo "   Not ready yet... ($i/$MAX_RETRIES) waiting 10s"
  sleep 10
done

# ── 5. Quick smoke test ────────────────────────────────────────────────────
echo ""
echo "🧪 Running smoke test..."
response=$(curl -sf -X POST http://localhost:5000/api/ai/chat \
  -H "Content-Type: application/json" \
  -d '{"messages": [{"role": "user", "content": "Hello, can you help me learn Bengali?"}]}' \
  || echo "")

if [ -n "$response" ]; then
  echo "✅ Chat endpoint responded:"
  echo "$response" | python3 -m json.tool 2>/dev/null || echo "$response"
else
  echo "⚠️  Smoke test failed — Ollama may still be loading a model."
  echo "   Try: curl -X POST http://localhost:5000/api/ai/chat -H 'Content-Type: application/json' -d '{\"messages\":[{\"role\":\"user\",\"content\":\"Hello\"}]}'"
fi

# ── 6. Summary ─────────────────────────────────────────────────────────────
echo ""
echo "========================================="
echo "✨ Platform started!"
echo "========================================="
echo "🌐 Frontend:         http://localhost:5173"
echo "🔧 Flask Backend:    http://localhost:5000"
echo "🤖 Hybrid AI:        http://localhost:8000"
echo "🦙 Ollama:           http://localhost:11434"
echo ""
echo "View logs:  docker compose logs -f"
echo "Stop:       docker compose down"
