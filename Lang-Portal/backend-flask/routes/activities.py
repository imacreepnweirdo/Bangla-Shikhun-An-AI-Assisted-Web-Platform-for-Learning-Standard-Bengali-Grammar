import os
import json
from flask import jsonify
from flask_cors import cross_origin

def load(app):
    seed_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), '../seed'))

    @app.route('/activities/sandhi_bichhed', methods=['GET'])
    @cross_origin()
    def get_sandhi_bichhed_data():
        """Return Sandhi Bichhed learning data with lessons and practice exercises"""
        try:
            # Load the shondhi rules data
            sandhi_file = os.path.join(seed_dir, 'shondhi_rules_data.json')
            if not os.path.isfile(sandhi_file):
                return jsonify({'error': 'Sandhi data not found'}), 404
            
            with open(sandhi_file, 'r', encoding='utf-8') as f:
                rules_data = json.load(f)
            
            # Transform the rules into lesson and practice format
            lessons = []
            practice_exercises = []
            
            # Build lessons from the rules
            for category_idx, category in enumerate(rules_data):
                category_name = category.get('category', '')
                
                # Create lesson for this category
                lesson = {
                    'id': category_idx + 1,
                    'title': f'{category_name} - Rules and Examples',
                    'category': category_name,
                    'rules': []
                }
                
                # Add rules to lesson
                if 'rules' in category:
                    for rule in category['rules']:
                        lesson['rules'].append({
                            'formula': rule.get('formula', ''),
                            'description': rule.get('description', ''),
                            'examples': rule.get('examples', [])
                        })
                
                # Add subcategories as rules
                if 'subcategories' in category:
                    for subcat in category['subcategories']:
                        rule_info = {
                            'formula': subcat.get('formula', ''),
                            'description': subcat.get('type', '') or subcat.get('description', ''),
                            'examples': subcat.get('examples', [])
                        }
                        
                        # Handle details in subcategories
                        if 'details' in subcat:
                            for detail in subcat['details']:
                                rule_info['examples'].append(detail.get('example', ''))
                        
                        lesson['rules'].append(rule_info)
                
                lessons.append(lesson)
                
                # Generate practice exercises from examples
                if 'rules' in category:
                    for rule in category['rules']:
                        examples = rule.get('examples', [])
                        for example in examples:
                            if ' = ' in example:
                                parts = example.split(' = ')
                                if len(parts) == 2:
                                    combined = parts[1]
                                    split_form = parts[0]
                                    rule_formula = rule.get('formula', '')
                                    
                                    # Exercise 1: Split the combined word
                                    practice_exercises.append({
                                        'id': len(practice_exercises) + 1,
                                        'type': 'split_word',  # বিচ্ছেদ
                                        'question': f'এই শব্দটি বিচ্ছেদ করুন: {combined}',
                                        'combined_word': combined,
                                        'split_form': split_form,
                                        'rule': rule_formula,
                                        'category': category_name,
                                        'explanation': f'সন্ধি নিয়ম: {rule_formula}। {split_form} = {combined}'
                                    })
                                    
                                    # Exercise 2: Combine words
                                    if ' + ' in split_form:
                                        words = split_form.split(' + ')
                                        practice_exercises.append({
                                            'id': len(practice_exercises) + 1,
                                            'type': 'combine_words',  # সংযোজন
                                            'question': f'এই শব্দগুলি যোগ করুন: {split_form}',
                                            'word1': words[0] if len(words) > 0 else '',
                                            'word2': words[1] if len(words) > 1 else '',
                                            'combined_word': combined,
                                            'rule': rule_formula,
                                            'category': category_name,
                                            'explanation': f'সন্ধি নিয়ম: {rule_formula}। {split_form} = {combined}'
                                        })
            
            return jsonify({
                'status': 'success',
                'data': {
                    'lessons': lessons,
                    'practices': practice_exercises,
                    'total_lessons': len(lessons),
                    'total_exercises': len(practice_exercises),
                    'description': 'সন্ধি-বিচ্ছেদ শিক্ষা কর্মসূচি - যখন দুটি শব্দ একসাথে আসে তখন বর্ণ কীভাবে পরিবর্তিত হয় এবং শব্দগুলি কীভাবে আলাদা করতে হয় তা শিখুন।'
                }
            })
        except Exception as e:
            return jsonify({'error': 'Failed to load sandhi bichhed data', 'details': str(e)}), 500

    @app.route('/activities/typing_tutor', methods=['GET'])
    @cross_origin()
    def get_typing_tutor_data():
        """Return Typing Tutor game data with Bengali words"""
        try:
            # Load Bengali words dataset
            bengali_words_path = os.path.abspath(os.path.join(os.path.dirname(__file__), '../../../frontend/src/data/bengali-words-dataset.json'))
            
            if os.path.isfile(bengali_words_path):
                with open(bengali_words_path, 'r', encoding='utf-8') as f:
                    words_data = json.load(f)
            else:
                # Fallback to basic Bengali words if dataset not found
                words_data = [
                    {"bengali": "আমি", "transliteration": "ami", "english": "I"},
                    {"bengali": "আপনি", "transliteration": "apni", "english": "You"},
                    {"bengali": "তিনি", "transliteration": "tini", "english": "He/She"},
                    {"bengali": "আমরা", "transliteration": "amra", "english": "We"},
                    {"bengali": "তারা", "transliteration": "tara", "english": "They"},
                    {"bengali": "এক", "transliteration": "ek", "english": "One"},
                    {"bengali": "দুই", "transliteration": "dui", "english": "Two"},
                    {"bengali": "তিন", "transliteration": "tin", "english": "Three"},
                    {"bengali": "চার", "transliteration": "char", "english": "Four"},
                    {"bengali": "পাঁচ", "transliteration": "panch", "english": "Five"},
                    {"bengali": "ঘর", "transliteration": "ghor", "english": "House"},
                    {"bengali": "গাছ", "transliteration": "gach", "english": "Tree"},
                    {"bengali": "পানি", "transliteration": "pani", "english": "Water"},
                    {"bengali": "বই", "transliteration": "boi", "english": "Book"},
                    {"bengali": "কলম", "transliteration": "kolom", "english": "Pen"},
                ]
            
            # Extract just the Bengali words for the game
            game_words = [
                {
                    "bengali": word.get("bengali", ""),
                    "transliteration": word.get("transliteration", ""),
                    "english": word.get("english", ""),
                }
                for word in words_data
                if word.get("bengali")
            ]

            return jsonify({
                'status': 'success',
                'data': {
                    'words': game_words,
                    'total_words': len(game_words),
                    'difficulty_levels': {
                        'easy': {
                            'spawn_rate': 2500,
                            'speed': 1.5,
                            'description': 'সহজ - ধীরে পড়ে, কম শব্দ'
                        },
                        'medium': {
                            'spawn_rate': 1800,
                            'speed': 2.5,
                            'description': 'মধ্যম - স্বাভাবিক গতি'
                        },
                        'hard': {
                            'spawn_rate': 1000,
                            'speed': 4,
                            'description': 'কঠিন - দ্রুত গতি'
                        }
                    },
                    'game_config': {
                        'starting_lives': 3,
                        'canvas_width': 1000,
                        'canvas_height': 600,
                        'description': 'বাংলা টাইপিং গেম - ওপর থেকে পড়ে আসা শব্দগুলি টাইপ করুন'
                    }
                }
            })
        except Exception as e:
            return jsonify({'error': 'Failed to load typing tutor data', 'details': str(e)}), 500

    @app.route('/activities/samasa_analysis', methods=['GET'])
    @cross_origin()
    def get_samasa_data():
        """Return Samasa analysis learning data with lessons and practice exercises"""
        try:
            samasa_file = os.path.join(seed_dir, 'shomas_rules.json')
            if not os.path.isfile(samasa_file):
                return jsonify({'error': 'Samasa data not found'}), 404

            with open(samasa_file, 'r', encoding='utf-8') as f:
                raw_data = json.load(f)

            # The JSON structure has a top-level key 'bangla_grammar_samas_full_data'
            samasa_root = raw_data.get('bangla_grammar_samas_full_data', {})
            lessons = []
            practice_exercises = []
            lesson_counter = 1

            for cat_key, cat_val in samasa_root.items():
                # cat_key like "1. dwandwa_samas"; use definition or key for title
                title = cat_val.get('definition', cat_key)
                category_name = cat_key
                lesson = {
                    'id': lesson_counter,
                    'title': title,
                    'category': category_name,
                    'rules': []
                }

                categories = cat_val.get('categories', {})
                # categories may contain multiple subcategories with lists or dicts
                for subcat_name, subcat_val in categories.items():
                    examples = []
                    description = ''

                    if isinstance(subcat_val, dict):
                        description = subcat_val.get('definition', '')
                        # gather examples from known keys
                        if 'examples' in subcat_val and isinstance(subcat_val['examples'], list):
                            examples.extend(subcat_val['examples'])
                        # some dicts have nested dicts with example lists
                        for k, v in subcat_val.items():
                            if isinstance(v, list) and k != 'examples':
                                examples.extend(v)
                    elif isinstance(subcat_val, list):
                        examples = subcat_val
                    else:
                        # skip other types
                        continue

                    lesson['rules'].append({
                        'formula': subcat_name,
                        'description': description,
                        'examples': examples
                    })

                    # generate practice items from examples
                    for example in examples:
                        if isinstance(example, str) and ' = ' in example:
                            parts = example.split(' = ')
                            if len(parts) == 2:
                                combined = parts[1]
                                split_form = parts[0]
                                rule_formula = subcat_name

                                practice_exercises.append({
                                    'id': len(practice_exercises) + 1,
                                    'type': 'split_word',
                                    'question': f'এই শব্দটি সমাস বিচ্ছেদ করুন: {combined}',
                                    'combined_word': combined,
                                    'split_form': split_form,
                                    'rule': rule_formula,
                                    'category': category_name,
                                    'explanation': f'সমাস ধরণ: {rule_formula}। {split_form} = {combined}'
                                })

                                if ' + ' in split_form:
                                    words = split_form.split(' + ')
                                    practice_exercises.append({
                                        'id': len(practice_exercises) + 1,
                                        'type': 'combine_words',
                                        'question': f'এই শব্দগুলি যোগ করুন: {split_form}',
                                        'word1': words[0] if len(words) > 0 else '',
                                        'word2': words[1] if len(words) > 1 else '',
                                        'combined_word': combined,
                                        'rule': rule_formula,
                                        'category': category_name,
                                        'explanation': f'সমাস ধরণ: {rule_formula}। {split_form} = {combined}'
                                    })

                lessons.append(lesson)
                lesson_counter += 1

            return jsonify({
                'status': 'success',
                'data': {
                    'lessons': lessons,
                    'practices': practice_exercises,
                    'total_lessons': len(lessons),
                    'total_exercises': len(practice_exercises),
                    'description': 'সমাস বিশ্লেষণ শিক্ষা কর্মসূচি - বিভিন্ন ধরনের সমাস এবং তাদের উদাহরণ ও অনুশীলন।'
                }
            })
        except Exception as e:
            return jsonify({'error': 'Failed to load samasa data', 'details': str(e)}), 500
