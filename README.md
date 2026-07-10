# Bangla-Shikhun: An AI-Assisted Web Platform for Learning Standard Bengali Grammar

A comprehensive web-based platform for learning Standard Bengali grammar with AI-powered assistance, interactive study activities, and progress tracking.

## 📁 Project Structure

This repository contains multiple components:

- **Lang-Portal/** - Main web application with React frontend and Flask backend
  - Interactive learning activities (Typing Tutor, Flashcards, Quizzes, Grammar Drills)
  - Vocabulary management with 100+ Bengali words
  - Progress tracking and analytics dashboard
  - Responsive design for mobile, tablet, and desktop

- **Bangla_Grammar_dataset/** - Curated Bengali grammar dataset
  - OCR-corrected grammar content
  - JSON dataset with grammar rules and examples
  - Correction reports and documentation

- **docs/** - Project documentation
  - Proposal and defense materials
  - Demo scripts and diagrams

## 🚀 Quick Start

### Prerequisites
- Node.js 16+
- Python 3.8+
- Docker (optional, for containerized deployment)

### Installation

1. **Clone the repository**
```bash
git clone https://github.com/imacreepnweirdo/Bangla-Shikhun-An-AI-Assisted-Web-Platform-for-Learning-Standard-Bengali-Grammar
cd BanglaLanguageLearningold
```

2. **Set up environment variables**
```bash
cp .env.example .env
# Edit .env and add your API keys
```

3. **Start the application**
```bash
# Using Docker (recommended)
docker-compose up -d

# Or start manually
cd Lang-Portal
./start-all.sh  # On Linux/Mac
start_services.bat  # On Windows
```

4. **Access the application**
- Frontend: http://localhost:5174
- Backend API: http://localhost:5000

## 📚 Documentation

For detailed documentation, see:
- [Lang-Portal README](./Lang-Portal/README.md) - Complete application documentation
- [TROUBLESHOOTING.md](./TROUBLESHOOTING.md) - Common issues and solutions
- [docs/](./docs/) - Project proposals, diagrams, and demo materials

## 🎯 Features

### Learning Activities
- **Typing Tutor** - Practice Bengali typing with real-time feedback
- **Flashcards** - Vocabulary memorization with spaced repetition
- **Grammar Drills** - Practice সমাস, সন্ধি, উপসর্গ, প্রত্যয়
- **Quizzes** - Multiple choice and fill-in-the-blank exercises
- **Dictation** - Listen and type exercises

### Dashboard & Analytics
- Study progress tracking
- Performance statistics and graphs
- Session history and review
- Word-level performance metrics

### Vocabulary Management
- 100+ curated Bengali words
- Grammar tags and classifications
- Search, sort, and filter capabilities
- Group organization by topic/difficulty

## 🛠 Technology Stack

### Frontend
- React 18.3.1 + TypeScript
- Vite 5.4 (build tool)
- Tailwind CSS 3.4
- React Router 6.28
- Recharts (data visualization)

### Backend
- Python Flask
- SQLAlchemy ORM
- PostgreSQL / SQLite
- RESTful API architecture

### AI Integration
- Google Gemini API for AI-powered features
- Configurable AI providers

## 📦 Deployment

### Docker Deployment
```bash
docker-compose up -d
```

### Manual Deployment
See [Lang-Portal README](./Lang-Portal/README.md) for detailed deployment instructions for:
- Frontend (Vercel/Netlify)
- Backend (Heroku/Railway)

## 🔐 Security

- Environment variables for sensitive data (API keys, secrets)
- `.env` file excluded from version control
- Use `.env.example` as template for configuration
- Never commit actual API keys or credentials

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

## 📝 License

This project is licensed under the MIT License.

## 🙏 Acknowledgments

Built for Bengali language learners with support from AI-assisted learning technologies.

---

**Note**: This project requires API keys for AI features. Please set up your `.env` file before running the application.
