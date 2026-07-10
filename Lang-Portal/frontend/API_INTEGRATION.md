# Backend API Integration Guide

This document explains how the frontend integrates with the Flask backend API and what adjustments may be needed.

## Base Configuration

### Default Backend URL
```typescript
VITE_API_BASE_URL=http://localhost:5000
```

Configure in `.env.local` to change the backend address.

## API Endpoints & Request/Response Format

### All Endpoints Use JSON
- Content-Type: `application/json`
- Base URL: `{VITE_API_BASE_URL}`

---

## Dashboard Endpoints

### GET /api/dashboard/last_study_session
**Returns** the user's most recent study session.

**Expected Response:**
```json
{
  "id": 1,
  "group_id": 1,
  "start_time": "2025-01-10T11:00:00Z",
  "end_time": "2025-01-10T11:15:00Z",
  "activity_name": "Typing Tutor",
  "group_name": "নবম-দশম ব্যাকরণ",
  "correct_count": 18,
  "wrong_count": 2
}
```

**Frontend Usage:**
```typescript
import { dashboardAPI } from '@/lib/api';
const session = await dashboardAPI.getLastSession();
```

---

### GET /api/dashboard/study_progress
**Returns** overall study progress statistics.

**Expected Response:**
```json
{
  "total_words": 500,
  "studied_words": 120,
  "studied_words_trend": 15
}
```

**Frontend Usage:**
```typescript
const progress = await dashboardAPI.getStudyProgress();
```

---

### GET /api/dashboard/quick_stats
**Returns** quick statistics for dashboard display.

**Expected Response:**
```json
{
  "success_rate": 78.5,
  "success_rate_trend": 3.2,
  "total_study_sessions": 12,
  "total_active_groups": 4,
  "study_streak_days": 5
}
```

---

### GET /api/dashboard/performance_graph
**Returns** monthly performance data for charts.

**Expected Response:**
```json
[
  {
    "id": 1,
    "start_time": "2025-01-01",
    "review_items_count": 20,
    "correct_count": 16,
    "wrong_count": 4
  },
  {
    "id": 2,
    "start_time": "2025-01-08",
    "review_items_count": 25,
    "correct_count": 20,
    "wrong_count": 5
  }
]
```

---

### POST /api/dashboard/full_reset
**Deletes** all user data (words, groups, sessions).

**Request:** Empty body or `{}`

**Expected Response:**
```json
{
  "success": true,
  "message": "All data has been reset successfully"
}
```

---

## Study Activities Endpoints

### GET /api/study_activities
**Returns** list of available study activities.

**Expected Response:**
```json
[
  {
    "id": 1,
    "name": "Typing Tutor",
    "description": "Type falling Bengali words and get grammar-aware feedback.",
    "url": "http://localhost:5000/activities/typing_tutor",
    "preview_url": "http://localhost:5000/previews/typing_tutor.png",
    "release_date": "2025",
    "average_duration": 10,
    "focus": "Typing & Spelling"
  },
  {
    "id": 2,
    "name": "Flashcards",
    "description": "Learn vocabulary with interactive flashcards.",
    "url": "http://localhost:5000/activities/flashcards",
    "preview_url": "http://localhost:5000/previews/flashcards.png",
    "release_date": "2025",
    "average_duration": 15,
    "focus": "Vocabulary"
  }
]
```

---

### GET /api/study_activities/:id
**Returns** details for a specific activity.

**Expected Response:**
```json
{
  "id": 1,
  "name": "Typing Tutor",
  "description": "Type falling Bengali words and get grammar-aware feedback.",
  "url": "http://localhost:5000/activities/typing_tutor",
  "preview_url": "http://localhost:5000/previews/typing_tutor.png",
  "release_date": "2025",
  "average_duration": 10,
  "focus": "Typing & Spelling"
}
```

---

### GET /api/study_activities/:id/launch
**Returns** activity details plus available groups for launching.

**Expected Response:**
```json
{
  "activity": {
    "id": 1,
    "name": "Typing Tutor",
    "url": "http://localhost:5000/activities/typing_tutor",
    "focus": "Typing & Spelling"
  },
  "groups": [
    {
      "id": 1,
      "name": "Basic Vocabulary",
      "words_count": 50
    },
    {
      "id": 2,
      "name": "নবম-দশম ব্যাকরণ",
      "words_count": 200
    }
  ]
}
```

---

### GET /api/study_activities/:id/study_sessions
**Returns** study sessions for a specific activity.

**Expected Response:**
```json
[
  {
    "id": 1,
    "activity_name": "Typing Tutor",
    "group_id": 1,
    "group_name": "Basic Vocabulary",
    "study_activity_id": 1,
    "start_time": "2025-01-10T11:00:00Z",
    "end_time": "2025-01-10T11:15:00Z",
    "review_items_count": 20,
    "correct_count": 18,
    "wrong_count": 2
  }
]
```

---

## Words Endpoints

### GET /api/words
**Returns** paginated list of words.

**Query Parameters:**
- `page`: Page number (default: 1)
- `per_page`: Items per page (default: 100)

**Expected Response:**
```json
{
  "pagination": {
    "page": 1,
    "per_page": 100,
    "total": 250,
    "total_pages": 3
  },
  "items": [
    {
      "id": 1,
      "bengali": "উন্নয়ন",
      "transliteration": "unnayan",
      "english": "development",
      "part_of_speech": "বিশেষ্য",
      "grammar_tags": ["উপসর্গ", "ণত্ব"],
      "correct_count": 10,
      "wrong_count": 2
    }
  ]
}
```

---

### GET /api/words/:id
**Returns** detailed information for a specific word.

**Expected Response:**
```json
{
  "id": 1,
  "bengali": "উন্নয়ন",
  "transliteration": "unnayan",
  "english": "development",
  "meanings": ["development", "progress"],
  "examples": ["দেশের উন্নয়ন প্রয়োজন।"],
  "part_of_speech": "বিশেষ্য",
  "grammar_tags": ["উপসর্গ", "ণত্ব"],
  "stats": {
    "correct_count": 10,
    "wrong_count": 2
  },
  "groups": [
    {
      "id": 1,
      "name": "নবম-দশম ব্যাকরণ"
    }
  ]
}
```

---

## Groups Endpoints

### GET /api/groups
**Returns** paginated list of word groups.

**Query Parameters:**
- `page`: Page number (default: 1)
- `per_page`: Items per page (default: 100)

**Expected Response:**
```json
{
  "pagination": {
    "page": 1,
    "per_page": 100,
    "total": 5,
    "total_pages": 1
  },
  "items": [
    {
      "id": 1,
      "name": "Basic Vocabulary",
      "words_count": 50
    },
    {
      "id": 2,
      "name": "নবম-দশম ব্যাকরণ",
      "words_count": 200
    }
  ]
}
```

---

### GET /api/groups/:id
**Returns** group details including statistics.

**Expected Response:**
```json
{
  "id": 1,
  "name": "Basic Vocabulary",
  "words_count": 50,
  "review_count": 150
}
```

---

### GET /api/groups/:id/words
**Returns** paginated words in a group.

**Query Parameters:** `page`, `per_page`

**Expected Response:** (Same as `/api/words`)

---

### GET /api/groups/:id/study_sessions
**Returns** study sessions for a group.

**Query Parameters:** `page`, `per_page`

**Expected Response:**
```json
{
  "pagination": { ... },
  "items": [
    {
      "id": 1,
      "activity_name": "Typing Tutor",
      "group_id": 1,
      "group_name": "Basic Vocabulary",
      "study_activity_id": 1,
      "start_time": "2025-01-10T11:00:00Z",
      "end_time": "2025-01-10T11:15:00Z",
      "review_items_count": 20,
      "correct_count": 18,
      "wrong_count": 2
    }
  ]
}
```

---

## Study Sessions Endpoints

### GET /api/study_sessions
**Returns** paginated list of study sessions.

**Query Parameters:** `page`, `per_page`

**Expected Response:** (Array of study session objects)

---

### GET /api/study_sessions/:id
**Returns** detailed information for a study session.

**Expected Response:**
```json
{
  "id": 1,
  "activity_name": "Typing Tutor",
  "group_id": 1,
  "group_name": "Basic Vocabulary",
  "study_activity_id": 1,
  "start_time": "2025-01-10T11:00:00Z",
  "end_time": "2025-01-10T11:15:00Z",
  "review_items_count": 20,
  "correct_count": 18,
  "wrong_count": 2
}
```

---

### GET /api/study_sessions/:id/words
**Returns** word-by-word review results from a session.

**Query Parameters:** `page`, `per_page`

**Expected Response:**
```json
{
  "pagination": { ... },
  "items": [
    {
      "id": 1,
      "word_id": 5,
      "bengali": "উন্নয়ন",
      "transliteration": "unnayan",
      "english": "development",
      "correct": true,
      "timestamp": "2025-01-10T11:00:15Z"
    },
    {
      "id": 2,
      "word_id": 3,
      "bengali": "শিক্ষা",
      "transliteration": "shiksha",
      "english": "education",
      "correct": false,
      "timestamp": "2025-01-10T11:00:45Z"
    }
  ]
}
```

---

### POST /api/study_sessions
**Creates** a new study session.

**Request Body:**
```json
{
  "group_id": 1,
  "study_activity_id": 1
}
```

**Expected Response:**
```json
{
  "id": 42,
  "activity_name": "Typing Tutor",
  "group_id": 1,
  "group_name": "Basic Vocabulary",
  "study_activity_id": 1,
  "start_time": "2025-01-10T14:30:00Z",
  "review_items_count": 0,
  "correct_count": 0,
  "wrong_count": 0
}
```

---

### POST /api/study_sessions/reset_history
**Deletes** all study sessions while keeping words/groups.

**Request:** Empty body or `{}`

**Expected Response:**
```json
{
  "success": true,
  "message": "History reset successfully"
}
```

---

## Compatibility Notes

### Field Name Mapping
If your backend uses different field names, you can:

1. **Modify API service** in `src/lib/api.ts`:
```typescript
// Transform response data
const data = await studySessionAPI.getAll();
const transformed = data.items.map(item => ({
  ...item,
  activityName: item.activity_name  // Map to camelCase
}));
```

2. **Update type definitions** in `src/types/index.ts`:
```typescript
export interface StudySession {
  // Match your backend field names
  activity_name: string;  // or activityName
  group_id: number;       // or groupId
}
```

### Response Wrapper
If your backend wraps responses, modify `src/lib/apiClient.ts`:

```typescript
apiClient.interceptors.response.use(
  (response) => {
    // Unwrap if backend wraps responses
    return {
      ...response,
      data: response.data.data || response.data
    };
  }
);
```

### Custom Headers
Add custom headers to all requests:

```typescript
apiClient.defaults.headers.common['Authorization'] = 'Bearer token';
apiClient.defaults.headers.common['X-Custom-Header'] = 'value';
```

### Authentication
If your backend requires authentication:

```typescript
// In src/lib/apiClient.ts
apiClient.interceptors.request.use((config) => {
  const token = localStorage.getItem('authToken');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});
```

---

## Error Handling

### Common HTTP Errors
- **400 Bad Request**: Invalid parameters
- **401 Unauthorized**: Authentication required
- **404 Not Found**: Endpoint or resource doesn't exist
- **500 Internal Server Error**: Backend error

### Frontend Error Handling
Errors are automatically caught and logged:

```typescript
try {
  const data = await wordsAPI.getAll();
} catch (error) {
  console.error('API Error:', error.message);
  // Gracefully handled in UI
}
```

---

## Testing API Integration

### Using Browser DevTools
1. Open Developer Tools (F12)
2. Go to Network tab
3. Perform actions in the app
4. Check requests and responses

### Using curl
```bash
# Test backend connectivity
curl http://localhost:5000/api/dashboard/quick_stats

# With parameters
curl "http://localhost:5000/api/words?page=1&per_page=100"

# POST request
curl -X POST http://localhost:5000/api/study_sessions \
  -H "Content-Type: application/json" \
  -d '{"group_id": 1, "study_activity_id": 1}'
```

### Using Postman
1. Import API endpoints into Postman
2. Test requests with different parameters
3. Verify response formats

---

## Performance Optimization

### Pagination
- Frontend limits to 100 items per page
- Adjust `per_page` parameter for larger datasets
- Implement caching if needed

### Caching Strategy
```typescript
// Cache responses to reduce API calls
const cache = new Map();

export const getCachedData = async (key, fn) => {
  if (cache.has(key)) return cache.get(key);
  const data = await fn();
  cache.set(key, data);
  return data;
};
```

---

## Deployment Checklist

- [ ] Backend URL configured in `.env.local` or environment
- [ ] API endpoints match backend routes exactly
- [ ] Response formats match type definitions
- [ ] Authentication headers (if needed) implemented
- [ ] Error handling working correctly
- [ ] CORS configured on backend (if cross-origin)
- [ ] All required API endpoints implemented
- [ ] Pagination working correctly
- [ ] Date/time formats consistent (ISO 8601)

---

**Last Updated**: January 2025
