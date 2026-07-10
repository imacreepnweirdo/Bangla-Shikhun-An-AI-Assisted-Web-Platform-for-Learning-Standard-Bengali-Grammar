import os
import json
import logging

import requests
from flask import Flask, g, request
from flask_cors import CORS

from lib.db import Db

import routes.auth
import routes.words
import routes.groups
import routes.study_sessions
import routes.dashboard
import routes.study_activities
import routes.seed_data
import routes.activities
import routes.ai_chat
import routes.ai_keys
import routes.learning
import routes.generation
import routes.admin_review
import routes.admin_practice
import routes.content
import routes.practice
import routes.adventure
import routes.voice_chat


logger = logging.getLogger(__name__)


def running_in_container():
    return os.path.exists('/.dockerenv') or os.path.exists('/run/.containerenv')


def get_wsl_host_ip():
    resolv_conf = '/etc/resolv.conf'
    if not os.path.exists(resolv_conf):
        return None

    try:
        with open(resolv_conf, 'r', encoding='utf-8') as file_obj:
            for line in file_obj:
                stripped = line.strip()
                if stripped.startswith('nameserver '):
                    return stripped.split()[1]
    except OSError:
        return None

    return None


def get_ollama_url() -> str:
    """
    Resolve Ollama base URL in a way that works for:
    - local dev: Ollama running on the same machine (localhost)
    - containers: Ollama running on the Windows host (host.docker.internal)
    """
    configured = (os.getenv("OLLAMA_API_URL") or "").strip()
    if configured:
        url = configured
    else:
        url = "http://host.docker.internal:11434" if running_in_container() else "http://localhost:11434"

    # Prevent stale settings from pinning containers to themselves, but preserve explicitly configured URLs
    if running_in_container():
        # Only replace localhost/127.0.0.1 if the URL doesn't already contain host.docker.internal or explicit IP
        if "host.docker.internal" not in url and not any(url.replace("http://", "").replace("https://", "").startswith(ip) for ip in ["172.", "192.168.", "10."]):
            url = url.replace("http://localhost", "http://host.docker.internal")
            url = url.replace("http://127.0.0.1", "http://host.docker.internal")

    return url


def normalize_ollama_api_url(url: str):
    cleaned = (url or '').rstrip('/')
    # Only replace host.docker.internal with WSL host IP when NOT running in container
    # When running in container, host.docker.internal should be preserved
    if not running_in_container():
        host_ip = get_wsl_host_ip()
        if host_ip:
            cleaned = cleaned.replace('host.docker.internal', host_ip)
            cleaned = cleaned.replace('localhost', host_ip)
    if cleaned.endswith('/api/generate'):
        return cleaned
    if cleaned.endswith('/api'):
        return f'{cleaned}/generate'
    return f'{cleaned}/api/generate'


def get_default_ollama_api_url():
    if running_in_container():
        return normalize_ollama_api_url('http://host.docker.internal:11434')
    return normalize_ollama_api_url('http://localhost:11434')

def get_allowed_origins(app):
    env_origins = os.getenv("CORS_ALLOWED_ORIGINS", "")
    origins = {
        origin.strip()
        for origin in env_origins.split(",")
        if origin.strip()
    }

    try:
        cursor = app.db.cursor()
        cursor.execute('SELECT url FROM study_activities')
        urls = cursor.fetchall()
        for url in urls:
            try:
                from urllib.parse import urlparse
                parsed = urlparse(url['url'])
                if parsed.scheme and parsed.netloc:
                    origins.add(f"{parsed.scheme}://{parsed.netloc}")
            except Exception:
                continue
    except Exception:
        pass

    if os.getenv("FLASK_ENV", "development") != "production":
        origins.update([
            "http://localhost:3000",
            "http://127.0.0.1:3000",
            "http://localhost:5173",
            "http://127.0.0.1:5173",
            "http://localhost:5174",
            "http://127.0.0.1:5174",
        ])

    return sorted(origins) or ["http://localhost:3000"]

def create_app(test_config=None):
    app = Flask(__name__)
    
    if test_config is None:
        app.config.from_mapping(
            DATABASE='words.db',
            OLLAMA_API_URL=normalize_ollama_api_url(
                get_ollama_url()
            ),
            LLM_MODEL=os.getenv('LLM_MODEL', 'llama3.2:3b'),
            BANGLABERT_MODEL_PATH=os.getenv('BANGLABERT_MODEL_PATH', '/app/models/banglabert'),
            SEED_DIR=os.getenv('SEED_DIR', os.path.join(app.root_path, 'seed')),
            AI_CHAT_TOP_K=int(os.getenv('AI_CHAT_TOP_K', '4')),
            AI_CHAT_SYSTEM_PROMPT=os.getenv(
                'AI_CHAT_SYSTEM_PROMPT',
                'তুমি একজন সহায়ক বাংলা ভাষা শিক্ষক। প্রসঙ্গভিত্তিক, সংক্ষিপ্ত এবং নির্ভুল উত্তর দাও।'
            ),
            GEMINI_API_URL=os.getenv('GEMINI_API_URL', 'https://generativelanguage.googleapis.com/v1beta'),
            GEMINI_MODEL=os.getenv('GEMINI_MODEL', 'gemini-2.5-flash'),
            GEMINI_API_KEY=os.getenv('GEMINI_API_KEY', ''),
            GEMINI_ACCESS_TOKEN=os.getenv('GEMINI_ACCESS_TOKEN', ''),
            GEMINI_MAX_OUTPUT_TOKENS=int(os.getenv('GEMINI_MAX_OUTPUT_TOKENS', '2048')),
            GEMINI_LIVE_MODEL=os.getenv('GEMINI_LIVE_MODEL', 'gemini-3.1-flash-live-preview'),
            GEMINI_LIVE_VOICE=os.getenv('GEMINI_LIVE_VOICE', 'Puck'),
            DEFAULT_AI_PROVIDER=os.getenv('DEFAULT_AI_PROVIDER', 'gemini'),
            JWT_SECRET_KEY=os.getenv('JWT_SECRET_KEY', 'dev-secret-change-me'),
            JWT_ACCESS_TTL_MINUTES=int(os.getenv('JWT_ACCESS_TTL_MINUTES', '15')),
            JWT_REFRESH_TTL_DAYS=int(os.getenv('JWT_REFRESH_TTL_DAYS', '30')),
            COOKIE_SECURE=os.getenv('FLASK_ENV') == 'production',
        )
    else:
        app.config.update(test_config)

    # Load persisted Gemini keys if present (saved via /api/ai/keys)
    keys_path = os.path.join(app.root_path, 'gemini_keys.json')
    if os.path.exists(keys_path):
        try:
            with open(keys_path, 'r', encoding='utf-8') as fh:
                data = json.load(fh)
            if data.get('GEMINI_API_KEY'):
                app.config['GEMINI_API_KEY'] = data['GEMINI_API_KEY']
            if data.get('GEMINI_ACCESS_TOKEN'):
                app.config['GEMINI_ACCESS_TOKEN'] = data['GEMINI_ACCESS_TOKEN']
        except Exception:
            logger.warning('Could not read persisted gemini keys from %s', keys_path)
    
    # Initialize database first since we need it for CORS configuration
    app.db = Db(database=app.config['DATABASE'])

    # Ensure schema + seed data exists. Use the fuller init() which will
    # create tables, run migrations and import seed JSON files if the DB is empty.
    # It's written to be idempotent so it's safe to call at startup.
    app.db.init(app)
    
    # Get allowed origins from study_activities table
    allowed_origins = get_allowed_origins(app)
    
    # Configure API CORS explicitly for the frontend origins we allow.
    CORS(app, resources={
        r"/api/*": {
            "origins": allowed_origins,
            "methods": ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
            "allow_headers": ["Content-Type", "Authorization"],
            "supports_credentials": True,
        }
    })

    # Close database connection
    @app.teardown_appcontext
    def close_db(exception):
        app.db.close()

    # Health check route
    @app.route('/api/health', methods=['GET'])
    def health():
        return {"status": "ok"}, 200
    
    # AI health check route
    @app.route('/api/ai/health', methods=['GET'])
    def ai_health():
        provider = str(app.config.get('DEFAULT_AI_PROVIDER', 'gemini')).lower()

        if provider == 'gemini':
            has_key = bool(app.config.get('GEMINI_API_KEY') or app.config.get('GEMINI_ACCESS_TOKEN'))
            if has_key:
                return {
                    "status": "healthy",
                    "provider": "gemini",
                    "model": app.config.get('GEMINI_MODEL'),
                }, 200
            return {
                "status": "unhealthy",
                "provider": "gemini",
                "error": "Gemini API key is not configured.",
            }, 503

        tags_url = app.config['OLLAMA_API_URL'].replace('/api/generate', '/api/tags')
        try:
            response = requests.get(tags_url, timeout=(3, 5))
            response.raise_for_status()
            payload = response.json()
            model_names = [model.get('name') for model in payload.get('models', []) if model.get('name')]
            return {
                "status": "healthy",
                "provider": "local",
                "ollama_url": app.config['OLLAMA_API_URL'],
                "models": model_names,
            }, 200
        except requests.RequestException as exc:
            return {
                "status": "unhealthy",
                "provider": "local",
                "ollama_url": app.config['OLLAMA_API_URL'],
                "error": "Failed to reach Ollama.",
                "details": str(exc),
            }, 503

    @app.route('/api/test-ollama', methods=['GET'])
    def test_ollama():
        tags_url = app.config['OLLAMA_API_URL'].replace('/api/generate', '/api/tags')
        try:
            response = requests.get(tags_url, timeout=5)
            response.raise_for_status()
            payload = response.json()
            return {
                "status": "success",
                "ollama_url": app.config['OLLAMA_API_URL'],
                "models": payload.get("models", []),
            }, 200
        except requests.RequestException as exc:
            return {
                "status": "error",
                "ollama_url": app.config['OLLAMA_API_URL'],
                "message": str(exc),
            }, 502

    # load routes -----------
    routes.auth.load(app)
    routes.words.load(app)
    routes.groups.load(app)
    routes.study_sessions.load(app)
    routes.dashboard.load(app)
    routes.study_activities.load(app)
    routes.seed_data.load(app)
    routes.ai_keys.load(app)
    routes.activities.load(app)
    routes.ai_chat.load(app)
    routes.learning.load(app)
    routes.generation.load(app)
    routes.admin_review.load(app)
    routes.admin_practice.load(app)
    routes.content.load(app)
    routes.practice.load(app)
    routes.adventure.load(app)
    routes.voice_chat.load(app)

    return app

app = create_app()

if __name__ == '__main__':
    debug_mode = os.getenv('FLASK_DEBUG', '').lower() in {'1', 'true', 'yes', 'on'} and not running_in_container()
    app.run(
        debug=debug_mode,
        host='0.0.0.0',
        port=5000,
        use_reloader=False,
        threaded=True,
    )
