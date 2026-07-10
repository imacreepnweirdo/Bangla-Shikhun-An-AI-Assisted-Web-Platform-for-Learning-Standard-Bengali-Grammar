#!/bin/bash

# Function to stop all background processes when we press Ctrl+C
cleanup() {
    echo -e "\nStopping all services..."
    kill $(jobs -p)
    exit
}

# Trap Ctrl+C (SIGINT) and call cleanup
trap cleanup SIGINT

echo "===================================="
echo "Starting Bengali Learning Portal Services"
echo "===================================="

# 1. Start Ollama (optional: skip if CLI missing — Docker stack may still reach host Ollama)
echo "[1/3] Starting Ollama..."
if command -v ollama >/dev/null 2>&1; then
  ollama serve &
  sleep 2
else
  echo "    (ollama not on PATH — if using Docker, ensure Ollama is running on the host on port 11434)"
  sleep 0
fi

# 2. Start Backend (compose file lives at repository root, not in backend-flask)
echo "[2/3] Starting Flask Backend..."
REPO_ROOT="$(cd "$(dirname "$0")/.." && pwd)"
(cd "$REPO_ROOT" && docker compose up) &
sleep 5 

# 3. Start Frontend
echo "[3/3] Starting Frontend..."
(cd frontend && npm run dev) &

echo -e "\nAll services started! Press [CTRL+C] to stop everything."
wait
