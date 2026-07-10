#!/bin/bash

# Unified Startup Script for Bangla Language Learning
# One command to start all services

set -e

echo "🚀 Starting Bangla Language Learning Platform..."

# Function to check if port is open
port_open() {
    nc -z localhost "$1" >/dev/null 2>&1
}

# Start Ollama if not running
if ! port_open 11434; then
    echo "🐳 Starting Ollama..."
    docker run -d --name bangla-ollama -p 11434:11434 -v bangla-ollama-data:/root/.ollama ollama/ollama:latest
    echo "⏳ Waiting for Ollama to start..."
    sleep 10
    echo "📥 Downloading llama3.2:1b model..."
    docker exec bangla-ollama ollama pull llama3.2:1b
else
    echo "✅ Ollama already running"
fi

# Start Backend if not running
if ! port_open 5000; then
    echo "🔧 Starting Flask backend..."
    cd backend-flask
    source venv/bin/activate
    nohup python app.py > ../logs/backend.log 2>&1 &
    cd ..
    echo "⏳ Waiting for backend to start..."
    sleep 5
else
    echo "✅ Backend already running"
fi

# Start Frontend
echo "🎨 Starting React frontend..."
cd frontend
npm install --legacy-peer-deps
npm run dev

echo "✨ All services started!"
echo "🌐 Frontend: http://localhost:5173"
echo "🔧 Backend: http://localhost:5000"
echo "🤖 Ollama: http://localhost:11434"
