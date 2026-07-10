# Lean Flask backend — torch/transformers excluded by default.
# If you need BanglaBERT semantic search, set AI_CHAT_USE_EMBEDDINGS=true
# and install requirements-semantic.txt separately (adds ~2GB).
FROM python:3.11-slim

WORKDIR /app

# System dependencies (curl for healthcheck, git for pip installs from VCS)
RUN apt-get update && apt-get install -y \
    curl \
    && rm -rf /var/lib/apt/lists/*

# Install Python deps first for layer-cache efficiency.
# requirements.txt now has torch commented out → much faster builds.
COPY requirements.txt .
RUN pip install --upgrade pip && \
    pip install --no-cache-dir -r requirements.txt

# Copy application code
COPY . .

EXPOSE 5000

HEALTHCHECK --interval=15s --timeout=5s --retries=5 \
    CMD curl -f http://localhost:5000/api/ai/health || exit 1

CMD ["python", "app.py"]
