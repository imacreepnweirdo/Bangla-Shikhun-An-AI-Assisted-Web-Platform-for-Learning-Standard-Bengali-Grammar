// Backend API configuration
// Use Vite proxy for development
const API_BASE_URL = '';

const API_CONFIG = {
  BASE_URL: API_BASE_URL,
  ENDPOINTS: {
    // Dashboard
    DASHBOARD_LAST_SESSION: '/api/dashboard/last_study_session',
    DASHBOARD_STUDY_PROGRESS: '/api/dashboard/study_progress',
    DASHBOARD_QUICK_STATS: '/api/dashboard/quick_stats',
    DASHBOARD_PERFORMANCE_GRAPH: '/api/dashboard/performance_graph',
    DASHBOARD_FULL_RESET: '/api/dashboard/full_reset',

    // Study Activities
    STUDY_ACTIVITIES: '/api/study_activities',
    STUDY_ACTIVITIES_BY_ID: '/api/study_activities/:id',
    STUDY_ACTIVITIES_LAUNCH: '/api/study_activities/:id/launch',
    STUDY_ACTIVITIES_SESSIONS: '/api/study_activities/:id/study_sessions',

    // Study Sessions
    STUDY_SESSIONS: '/api/study_sessions',
    STUDY_SESSIONS_BY_ID: '/api/study_sessions/:id',
    STUDY_SESSIONS_WORDS: '/api/study_sessions/:id/words',
    STUDY_SESSIONS_RESET: '/api/study_sessions/reset_history',
    STUDY_SESSIONS_CREATE: '/api/study_sessions',

    // Words
    WORDS: '/api/words',
    WORDS_BY_ID: '/api/words/:id',

    // Groups
    GROUPS: '/api/groups',
    GROUPS_BY_ID: '/api/groups/:id',
    GROUPS_WORDS: '/api/groups/:id/words',
    GROUPS_SESSIONS: '/api/groups/:id/study_sessions',
    GRAMMAR_LESSONS: '/api/grammar_lessons',
    GRAMMAR_LESSONS_BY_ID: '/api/grammar_lessons/:id',

    // Seed data (read‑only)
    SEED_DATA: '/api/seed-data',
    SEED_DATA_FILE: '/api/seed-data/:name',

    // AI Chat
    AI_CHAT: '/api/ai/chat',
    AI_HEALTH: '/api/ai/health',
    AI_KEYS: '/api/ai/keys',
    AI_MODELS: '/api/models',

    // Grammar Quiz
    QUIZ_GENERATE: '/api/quiz/generate',
    QUIZ_SCORE: '/api/quiz/score',

    // Flashcards
    FLASHCARDS: '/api/flashcards',
    FLASHCARDS_REVIEW: '/api/flashcards/review',

    // Sentence Builder
    SENTENCE_CHECK: '/api/sentence-check',

    // Pronunciation Guide
    PRONUNCIATION: '/api/pronunciation/:id',
    PRONUNCIATION_SEARCH: '/api/pronunciation/search',

    // Progress Tracking
    PROGRESS: '/api/progress',
    PROGRESS_IMPORT: '/api/progress/import',
    PROGRESS_STREAK: '/api/progress/streak',
  }
};

export default API_CONFIG;
