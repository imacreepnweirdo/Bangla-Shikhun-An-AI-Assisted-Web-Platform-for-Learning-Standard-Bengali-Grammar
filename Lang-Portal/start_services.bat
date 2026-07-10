@echo off
echo ====================================
echo DIAGNOSTIC MODE: Services Starting
echo ====================================

echo [1/3] Testing Ollama...
start "Ollama" cmd /k "wsl -e ollama serve || pause"

echo [2/3] Testing Backend...
cd /d "D:\BanglaLanguageLearning\Lang-Portal\backend-flask"
start "Backend" cmd /k "docker compose up || pause"

echo [3/3] Testing Frontend...
cd /d "D:\BanglaLanguageLearning\Lang-Portal\frontend"
start "Frontend" cmd /k "npm run dev || pause"

echo If any windows closed, check the error message in the open ones!
pause
