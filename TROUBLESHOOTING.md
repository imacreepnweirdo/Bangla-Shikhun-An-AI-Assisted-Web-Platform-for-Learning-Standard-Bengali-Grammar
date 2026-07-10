# Bengali AI Chat Troubleshooting Guide

## Issues Fixed

1. **Model Configuration Mismatch**: Fixed backend to use `llama3.2:1b` instead of `llama3.2:3b`
2. **Timeout Issues**: Increased timeout from 60 to 120 seconds
3. **Bengali Language Support**: Added system prompts for Bengali language assistance
4. **CORS Configuration**: Improved Unicode support for Bengali text
5. **User Interface**: Updated placeholders and messages to encourage Bengali input

## Setup Requirements

### 1. Install Ollama
```bash
# Install Ollama
curl -fsSL https://ollama.ai/install.sh | sh

# Or follow manual installation from https://ollama.ai
```

### 2. Start Ollama Service
```bash
# Start Ollama in background
ollama serve &

# Download the required model
ollama pull llama3.2:1b
```

### 3. Start the Application
```bash
# Run the startup script
./start-ai-chat.sh
```

## Testing Bengali Text

Once services are running, test with:
- English: "What is ণত্ব বিধান?"
- Bengali: "ণত্ব বিধান সম্পর্কে বলো আমাকে।"
- Mixed: "Tell me about Bengali grammar rules"

## Common Issues & Solutions

### Service Not Running
- Check if Ollama is running: `curl http://localhost:11434/api/tags`
- Check if Flask backend is running: `curl http://localhost:5000/api/ai/health`

### Model Not Found
- Verify model is downloaded: `ollama list`
- Download model: `ollama pull llama3.2:1b`

### Bengali Text Issues
- Ensure UTF-8 encoding is supported
- Check browser settings for Unicode fonts
- Verify CORS headers include Accept-Language

## Service URLs
- Frontend: http://localhost:5173
- Backend: http://localhost:5000
- Ollama: http://localhost:11434

## Performance Tips
- First response may be slow as model loads
- Subsequent responses will be faster
- Consider using larger models for better Bengali understanding
