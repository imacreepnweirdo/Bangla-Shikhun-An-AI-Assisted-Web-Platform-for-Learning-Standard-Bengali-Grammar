# Bengali Language Learning Portal - Frontend

A modern, responsive React TypeScript frontend for learning Bengali with interactive study activities, vocabulary management, and progress tracking.

## 🚀 Quick Start

### Prerequisites
- Node.js v18+
- npm v9+

### Installation & Setup

```bash
# Navigate to frontend directory
cd frontend

# Install dependencies
npm install

# Start development server
npm run dev
```

The application will be available at `http://localhost:5173`

## 🔧 Configuration

### Backend API URL

The backend URL is configured via environment variables. Create or edit `.env.local`:

```env
VITE_API_BASE_URL=http://localhost:5000
```

If not specified, defaults to `http://localhost:5000`.

To change after starting the dev server, update `.env.local` and restart.

## 📁 Project Structure

```
src/
├── components/              # React components
│   ├── ui/                 # Base UI components (Button, Card, Badge, etc.)
│   ├── layouts/            # Layout components
│   ├── activities/         # Study activity components (TypingTutor, etc.)
│   ├── Navigation.tsx      # Main navigation sidebar
│   ├── Breadcrumb.tsx      # Breadcrumb navigation
│   └── Banner.tsx          # Top banner
├── pages/                  # Page components (routes)
│   ├── Dashboard.tsx
│   ├── StudyActivitiesIndex.tsx
│   ├── StudyActivityLaunch.tsx
│   ├── StudyActivityShow.tsx
│   ├── WordsIndex.tsx
│   ├── WordShow.tsx
│   ├── GroupsIndex.tsx
│   ├── GroupShow.tsx
│   ├── StudySessionsIndex.tsx
│   ├── StudySessionShow.tsx
│   └── Settings.tsx
├── lib/                    # Utilities & API
│   ├── apiClient.ts        # Axios configuration
│   ├── api.ts              # API service methods
│   └── utils.ts            # Helper functions
├── config/                 # Configuration
│   └── api.ts              # API endpoint configuration
├── types/                  # TypeScript type definitions
│   └── index.ts
├── App.tsx                 # Main app with routing
├── main.tsx                # Entry point
└── index.css               # Tailwind CSS imports
```

## 📱 Features

### Pages

#### Dashboard (/)
- Summary of study progress
- Quick statistics (success rate, sessions, groups, streak)
- Last study session details
- Study progress and trends
- Performance graph (monthly)
- Quick action buttons

#### Study Activities (/study_activities)
- Grid of available activities (Typing Tutor, Flashcards, etc.)
- Activity launch from card
- Detailed activity pages with session history

#### Study Activity Launch (/study_activities/:id/launch)
- Group selection interface
- Create study session
- Launch activity in new tab

#### Words (/words, /words/:id)
- Paginated word list (100 items per page)
- Searchable columns with sorting
- Word details with:
  - Bengali, transliteration, English meaning
  - Part of speech
  - Grammar tags
  - Practice statistics
  - Example sentences
  - Associated groups

#### Groups (/groups, /groups/:id)
- Group management
- Word browsing by group
- Study sessions for group
- Group statistics

#### Study Sessions (/study_sessions, /study_sessions/:id)
- Study session history
- Detailed session breakdown
- Word-by-word review results
- Performance metrics

#### Settings (/settings)
- Display preferences (dark mode toggle)
- Reset study history
- Full data reset (with confirmation)
- Backend configuration display

### Study Activities

#### Typing Tutor
- Interactive typing practice
- Falling words visualization concept ready
- Real-time feedback
- Grammar hints
- Progress tracking
- Score and statistics
- Hint system
- Skip functionality

## 🛠️ Build & Deployment

### Development Build
```bash
npm run dev
```

### Production Build
```bash
npm run build
```

Output will be in `dist/` directory.

### Preview Production Build
```bash
npm run preview
```

## 📦 Dependencies

### Core
- **React 18** - UI library
- **React Router DOM 6** - Routing
- **TypeScript** - Type safety
- **Vite** - Build tool and dev server

### UI & Styling
- **Tailwind CSS** - Utility-first CSS
- **Lucide React** - Icons
- **Radix UI** - Unstyled components
- **class-variance-authority** - CSS class variants

### Data & API
- **Axios** - HTTP client
- **Recharts** - Charts and graphs

### Development
- **ESLint** - Code linting
- **PostCSS** - CSS processing
- **Autoprefixer** - CSS prefixes

## 🔌 API Integration

### Service Layer
All API calls are handled through `src/lib/api.ts` which provides:

- `dashboardAPI` - Dashboard data endpoints
- `studyActivityAPI` - Activities and launch data
- `wordsAPI` - Word listing and details
- `groupAPI` - Group management
- `studySessionAPI` - Session tracking

### Error Handling
- Automatic error logging to console
- User-friendly error messages in UI
- Graceful fallbacks for failed API calls

### Authentication
Current implementation uses no authentication. If backend requires:
1. Add auth token to axios interceptor in `src/lib/apiClient.ts`
2. Store token in localStorage or context
3. Add auth endpoints in `src/lib/api.ts`

## 🎨 Styling

### Tailwind CSS
- Custom color palette with `bengal` theme
- Responsive breakpoints: `md` and `lg`
- Utility-first approach

### Component Variants
ShadCN-style components with variants:
- Button: `default`, `secondary`, `destructive`, `outline`, `ghost`
- Badge: `default`, `secondary`, `success`, `warning`, `error`
- Sizes: `default`, `sm`, `lg`, `icon`

## 🔄 Responsive Design

The application is fully responsive:
- **Mobile**: Collapsible hamburger navigation
- **Tablet**: Adaptive grid layouts
- **Desktop**: Full sidebar navigation
- **All devices**: Touch-friendly components

Breakpoints:
- Mobile: < 768px (md)
- Tablet/Desktop: 768px+ (md)
- Large Desktop: 1024px+ (lg)

## 🧪 Type Safety

All components and functions are TypeScript-enabled:
- Global type definitions in `src/types/index.ts`
- API response types
- Component prop interfaces
- Strict mode enabled

## 📊 Data Flow

1. **Components** use API services from `src/lib/api.ts`
2. **API services** use axios client from `src/lib/apiClient.ts`
3. **API client** handles base URL and error handling
4. **Responses** are typed with definitions from `src/types/index.ts`
5. **Components** render data and handle loading/error states

## 🐛 Debugging

Enable debug logging:
```typescript
// In src/lib/apiClient.ts
apiClient.interceptors.response.use(
  (response) => {
    console.log('API Response:', response.data);
    return response;
  }
);
```

## 🚀 Deployment

### Docker (Optional)
Create `Dockerfile`:
```dockerfile
FROM node:18-alpine
WORKDIR /app
COPY package*.json ./
RUN npm install
COPY . .
RUN npm run build
EXPOSE 5173
CMD ["npm", "run", "preview"]
```

### Environment Variables for Production
```env
VITE_API_BASE_URL=https://api.yourdomain.com
```

## 📝 Notes

### Performance
- Lazy loading of components can be added for better performance
- Pagination limits API requests
- Caching strategies can be implemented

### Future Enhancements
- [ ] Implement remaining study activities (Flashcards, Grammar Drills, Quiz, Dictation)
- [ ] Add audio playback for word pronunciation
- [ ] Implement caching layer
- [ ] Add offline support with PWA
- [ ] Real-time progress synchronization
- [ ] User authentication and profiles
- [ ] Spaced repetition algorithm
- [ ] Export study data

## 📞 Support

For issues or questions:
1. Check console for errors
2. Verify backend API is running
3. Confirm backend URL in `.env.local`
4. Check TypeScript types match backend responses

---

**Last Updated**: January 2025
