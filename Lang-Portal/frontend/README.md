# Bengali Language Learning Portal - Frontend

A modern, fully-featured React TypeScript web application for learning Bengali language with interactive study activities, vocabulary management, and progress tracking.

## 🎯 Overview

This frontend provides a complete learning experience for Bengali language students with:
- **Dashboard** with progress tracking and statistics
- **Multiple Study Activities** (Typing Tutor, Flashcards, Quizzes, etc.)
- **Vocabulary Management** with Bengali script, transliteration, and meanings
- **Group-based Learning** for organized word practice
- **Session Tracking** to monitor progress over time
- **Responsive Design** for desktop and mobile devices

## ⚡ Quick Start

### Prerequisites
- Node.js v18 or higher
- npm v9 or higher
- Backend Flask API running at `http://localhost:5000` (by default)

### Installation

```bash
cd frontend
npm install
```

### Start Development Server

```bash
npm run dev
```

The application will open at `http://localhost:5173`

## 🔧 Configuration

### Backend API Connection

The backend API URL is configured via environment variables in `.env.local`:

```env
VITE_API_BASE_URL=http://localhost:5000
```

**Default**: `http://localhost:5000`

To use a different backend URL:
1. Create or edit `.env.local` in the `frontend/` directory
2. Set `VITE_API_BASE_URL` to your API endpoint
3. Restart the development server (`Ctrl+C` then `npm run dev`)

Example for production:
```env
VITE_API_BASE_URL=https://api.bangla-learning.com
```

## 📖 Project Structure

```
frontend/
├── src/
│   ├── components/              # React components
│   │   ├── ui/                 # Base UI components
│   │   ├── layouts/            # Layout components
│   │   ├── activities/         # Study activity components
│   │   ├── Navigation.tsx      # Main sidebar navigation
│   │   ├── Breadcrumb.tsx      # Navigation breadcrumb
│   │   └── Banner.tsx          # Top banner section
│   ├── pages/                  # Page/route components
│   │   ├── Dashboard.tsx
│   │   ├── StudyActivitiesIndex.tsx
│   │   ├── StudyActivityLaunch.tsx
│   │   ├── WordsIndex.tsx & WordShow.tsx
│   │   ├── GroupsIndex.tsx & GroupShow.tsx
│   │   ├── StudySessionsIndex.tsx & StudySessionShow.tsx
│   │   └── Settings.tsx
│   ├── lib/
│   │   ├── apiClient.ts        # Axios HTTP client
│   │   ├── api.ts              # API service methods
│   │   └── utils.ts            # Utility functions
│   ├── config/
│   │   └── api.ts              # API endpoint mappings
│   ├── types/
│   │   └── index.ts            # TypeScript type definitions
│   ├── App.tsx                 # Main app with routing
│   ├── main.tsx                # Entry point
│   └── index.css               # Tailwind CSS
├── public/                      # Static assets
├── .env.local                   # Environment configuration
├── vite.config.ts              # Vite configuration
├── tailwind.config.js          # Tailwind CSS config
├── tsconfig.json               # TypeScript config
└── package.json
```

## 🏗️ Available Routes

| Route | Purpose |
|-------|---------|
| `/` | Dashboard - Overview and progress |
| `/study_activities` | Browse available learning activities |
| `/study_activities/:id` | Activity details and history |
| `/study_activities/:id/launch` | Select group and launch activity |
| `/words` | Browse all vocabulary (paginated) |
| `/words/:id` | Word details with examples |
| `/groups` | Browse word groups (paginated) |
| `/groups/:id` | Group details with words and sessions |
| `/study_sessions` | Study session history (paginated) |
| `/study_sessions/:id` | Detailed session results and reviews |
| `/settings` | User preferences and data management |

## 🎮 Features

### Dashboard
- 📊 Quick statistics (success rate, total sessions, active groups, streak)
- 📈 Study progress visualization
- 📅 Last study session details
- 📉 Monthly performance graph
- ⚡ Quick action buttons

### Study Activities
- 🎯 Browse available learning activities
- 🚀 Quick launch with group selection
- 📋 Activity history and statistics
- Focus areas: Typing, Grammar, Vocabulary, Dictation

### Typing Tutor (Sample Activity)
- ⌨️ Interactive Bengali typing practice
- 💯 Real-time feedback and scoring
- 💡 Grammar hints and tips
- 🔄 Progress tracking
- ⏭️ Skip functionality
- 🎓 Session history

### Vocabulary Management
- 📚 Browse words with filtering
- 🔍 Word details (meaning, pronunciation, examples)
- 🏷️ Grammar tags and categories
- 📊 Practice statistics per word
- 📋 Group organization

### Progress Tracking
- 📈 Success rate metrics
- 📊 Correct/wrong statistics
- 🏆 Study streak counter
- 📅 Session history with details
- 🎯 Group-specific progress

### Settings
- 🎨 Dark mode toggle
- 🗑️ Reset study history
- ⚠️ Full data reset (with confirmation)
- ⚙️ Backend configuration display

## 🎨 Technology Stack

- **React 18** - UI library
- **TypeScript** - Type safety
- **Vite** - Lightning-fast build tool
- **Tailwind CSS** - Utility-first CSS framework
- **React Router** - Client-side routing
- **Axios** - HTTP client
- **Recharts** - Data visualization
- **Lucide React** - Icon library
- **Radix UI** - Unstyled component primitives

## 🚀 Build & Deployment

### Development Build
```bash
npm run dev
```

### Production Build
```bash
npm run build
```

Output generated in `dist/` directory - ready for deployment.

### Preview Production Build
```bash
npm run preview
```

## 📱 Responsive Design

Fully responsive across all devices:
- **Mobile** (< 768px): Hamburger menu, stacked layout
- **Tablet** (768px - 1024px): Adaptive grid, sidebar navigation
- **Desktop** (1024px+): Full sidebar, multi-column layouts

## 🔌 API Integration

### API Service Layer

All API communications go through `src/lib/api.ts`:

```typescript
// Example usage
import { wordsAPI, dashboardAPI } from '@/lib/api';

// Get all words (paginated)
const response = await wordsAPI.getAll(page, perPage);

// Get dashboard stats
const stats = await dashboardAPI.getQuickStats();
```

### Available API Services
- `dashboardAPI` - Dashboard statistics and progress
- `studyActivityAPI` - Activities and session management
- `wordsAPI` - Vocabulary management
- `groupAPI` - Word group management
- `studySessionAPI` - Study session tracking

### Error Handling
- Automatic error logging
- User-friendly error messages
- Graceful fallbacks

## 🛠️ Development

### Code Style
- ESLint configuration for code quality
- TypeScript strict mode
- Consistent formatting

### Component Structure
- Functional components with hooks
- ShadCN-style component variants
- Reusable UI component library

### State Management
- React hooks for local state
- API calls via service layer
- Context not needed (simple architecture)

## 🔄 API Response Format

Ensure your backend returns data in the following format:

### Dashboard Stats
```json
{
  "success_rate": 78.5,
  "total_study_sessions": 12,
  "total_active_groups": 4,
  "study_streak_days": 5,
  "success_rate_trend": 3.2
}
```

### Paginated Responses
```json
{
  "pagination": {
    "page": 1,
    "per_page": 100,
    "total": 250,
    "total_pages": 3
  },
  "items": [...]
}
```

See [DEVELOPMENT.md](./DEVELOPMENT.md) for more detailed API documentation.

## 📦 Build Output

Production build files:
- `dist/index.html` - Main HTML file
- `dist/assets/` - Bundled JavaScript, CSS, and images
- Optimized and minified for production

## 🐛 Troubleshooting

### Backend Connection Issues
```bash
# Verify backend is running
curl http://localhost:5000/api/dashboard/quick_stats

# Check environment variable
cat .env.local

# Verify VITE_API_BASE_URL is set correctly
```

### Port Already in Use
```bash
# Use a different port
npm run dev -- --port 3000
```

### Clear Cache
```bash
# Remove node_modules and reinstall
rm -rf node_modules package-lock.json
npm install
```

## 📚 Additional Resources

- [Tailwind CSS Docs](https://tailwindcss.com)
- [React Router Docs](https://reactrouter.com)
- [Vite Documentation](https://vitejs.dev)
- [TypeScript Handbook](https://www.typescriptlang.org/docs)

## 📄 License

This project is part of the Bengali Language Learning Portal.

---

**Version**: 0.1.0  
**Last Updated**: January 2025  
**React Version**: 18+  
**Node Version**: 18+
