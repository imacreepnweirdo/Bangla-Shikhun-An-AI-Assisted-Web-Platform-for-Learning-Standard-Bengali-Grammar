import os
import json
from flask import jsonify
from flask_cors import cross_origin

def load(app):
    seed_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), '../seed'))

    @app.route('/api/seed-data', methods=['GET'])
    @cross_origin()
    def get_all_seed_data():
        """Return the contents of every JSON file in the seed folder as a
        dictionary where the key is the filename without the extension.
        """
        result = {}
        try:
            for fname in os.listdir(seed_dir):
                if fname.lower().endswith('.json'):
                    path = os.path.join(seed_dir, fname)
                    with open(path, 'r', encoding='utf-8') as f:
                        key = os.path.splitext(fname)[0]
                        result[key] = json.load(f)
        except Exception as e:
            # If something goes wrong, return an error response
            return jsonify({'error': 'unable to load seed data', 'details': str(e)}), 500
        return jsonify(result)

    @app.route('/api/seed-data/<string:filename>', methods=['GET'])
    @cross_origin()
    def get_seed_file(filename):
        """Return the JSON contents of a specific seed file. The caller
        should omit the `.json` extension. Only files actually present in the
        seed directory will be returned to avoid arbitrary file reads.
        """
        # allow a couple of common aliases for backwards compatibility
        if filename == 'shondhi_rules_basic':
            # original file lives under a different name
            filepath = os.path.join(seed_dir, 'shondhi_rules_data.json')
        else:
            safe_name = filename + '.json'
            filepath = os.path.join(seed_dir, safe_name)
        if not os.path.isfile(filepath):
            return jsonify({'error': 'file not found'}), 404
        try:
            with open(filepath, 'r', encoding='utf-8') as f:
                return jsonify(json.load(f))
        except Exception as e:
            return jsonify({'error': 'failed to read file', 'details': str(e)}), 500
