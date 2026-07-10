import json
import os
from flask import jsonify, request, current_app
from flask_cors import cross_origin

from lib.auth import admin_required

KEYS_FILENAME = "gemini_keys.json"


def _keys_path(app):
    return os.path.join(app.root_path, KEYS_FILENAME)


def load(app):
    @app.route('/api/ai/keys', methods=['GET'])
    def get_keys():
        has_api_key = bool(app.config.get('GEMINI_API_KEY'))
        has_access_token = bool(app.config.get('GEMINI_ACCESS_TOKEN'))
        return jsonify({
            "has_api_key": has_api_key,
            "has_access_token": has_access_token,
        }), 200

    @app.route('/api/ai/keys', methods=['POST'])
    @cross_origin(supports_credentials=True)
    @admin_required
    def set_keys():
        try:
            payload = request.get_json(silent=True) or {}
            api_key = payload.get('gemini_api_key')
            access_token = payload.get('gemini_access_token')

            if api_key is None and access_token is None:
                return jsonify({"status": "error", "error": "No key provided."}), 400

            if api_key is not None:
                app.config['GEMINI_API_KEY'] = str(api_key)
            if access_token is not None:
                app.config['GEMINI_ACCESS_TOKEN'] = str(access_token)

            # Persist to disk so restarts retain the setting
            path = _keys_path(current_app)
            try:
                with open(path, 'w', encoding='utf-8') as fh:
                    json.dump({
                        'GEMINI_API_KEY': app.config.get('GEMINI_API_KEY', ''),
                        'GEMINI_ACCESS_TOKEN': app.config.get('GEMINI_ACCESS_TOKEN', ''),
                    }, fh)
            except Exception:
                # Non-fatal: continue but log
                current_app.logger.warning('[AI Keys] Failed to persist keys to %s', path)

            return jsonify({"status": "success"}), 200
        except Exception as exc:
            current_app.logger.exception('[AI Keys] Failed to set keys')
            return jsonify({"status": "error", "error": str(exc)}), 500
