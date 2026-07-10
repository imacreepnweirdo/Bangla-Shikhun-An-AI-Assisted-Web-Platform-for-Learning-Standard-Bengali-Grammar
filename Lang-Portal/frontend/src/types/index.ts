// Dashboard types
export interface LastStudySession {
  id: number;
  group_id: number;
  start_time: string;
  end_time: string;
  activity_name: string;
  group_name: string;
  correct_count: number;
  wrong_count: number;
}

export interface StudyProgress {
  total_words: number;
  studied_words: number;
  studied_words_trend: number;
}

export interface QuickStats {
  success_rate: number;
  success_rate_trend: number;
  total_study_sessions: number;
  total_active_groups: number;
  study_streak_days: number;
}

export interface PerformanceGraphItem {
  id: number;
  start_time: string;
  review_items_count: number;
  correct_count: number;
  wrong_count: number;
}

// Study Activity types
export interface StudyActivity {
  id: number;
  name: string;
  description: string;
  url: string;
  preview_url: string;
  release_date: string;
  average_duration: number;
  focus: string;
}

export interface StudyActivityLaunchData {
  activity: StudyActivity;
  groups: GroupBasic[];
}

// Group types
export interface GroupBasic {
  id: number;
  name: string;
  words_count?: number;
}

export interface Group extends GroupBasic {
  review_count?: number;
}

export interface GrammarLessonTerm {
  bangla: string;
  banglish?: string;
  english: string;
  part_of_speech?: string;
  grammar_tags?: string[];
}

export interface GrammarLessonPractice {
  prompt: string;
  answer_hint?: string;
}

export interface GrammarLesson {
  group: {
    id: number;
    name: string;
    title: string;
    objective: string;
    words_count: number;
    source_files: string[];
  };
  terms: GrammarLessonTerm[];
  practice: GrammarLessonPractice[];
}

// Word types
export interface Word {
  id: number;
  bangla: string;
  banglish?: string;
  english: string;
  part_of_speech?: string;
  grammar_tags?: string[];
  correct_count: number;
  wrong_count: number;
}

export interface WordDetails extends Word {
  meanings?: string[];
  examples?: string[];
  groups?: GroupBasic[];
  stats?: {
    correct_count: number;
    wrong_count: number;
  };
}

// Study Session types
export interface StudySession {
  id: number;
  activity_name: string;
  group_id: number;
  group_name: string;
  study_activity_id: number;
  start_time: string;
  end_time?: string;
  review_items_count: number;
  correct_count: number;
  wrong_count: number;
}

export interface WordReview {
  id: number;
  word_id: number;
  bangla: string;
  banglish?: string;
  english: string;
  correct: boolean;
  timestamp: string;
}

// Pagination types
export interface PaginationMeta {
  page: number;
  per_page: number;
  total: number;
  total_pages: number;
}

export interface PaginatedResponse<T> {
  pagination: PaginationMeta;
  items: T[];
}

// API Response types
export interface ApiResponse<T> {
  success?: boolean;
  message?: string;
  data?: T;
}
