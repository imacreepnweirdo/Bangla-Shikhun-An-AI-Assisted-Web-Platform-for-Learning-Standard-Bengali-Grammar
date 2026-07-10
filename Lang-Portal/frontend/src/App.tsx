import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { useEffect } from 'react';
import { AuthProvider } from '@/context/AuthContext';
import ProtectedRoute from '@/components/ProtectedRoute';
import AdminRoute from '@/components/AdminRoute';
import Navigation from '@/components/Navigation';
import Breadcrumb from '@/components/Breadcrumb';
import MainLayout from '@/components/layouts/MainLayout';
import HomePage from '@/pages/HomePage';
import LoginPage from '@/pages/LoginPage';
import SignupPage from '@/pages/SignupPage';
import AdminLoginPage from '@/pages/AdminLoginPage';
import AdminDashboard from '@/pages/AdminDashboard';
import AdminReview from '@/pages/AdminReview';
import Dashboard from '@/pages/Dashboard';
import StudyActivitiesIndex from '@/pages/StudyActivitiesIndex';
import StudyActivityShow from '@/pages/StudyActivityShow';
import StudyActivityLaunch from '@/pages/StudyActivityLaunch';
import TypingTutorPlay from '@/pages/TypingTutorPlay';
import SandhiBichhedPlay from '@/pages/SandhiBichhedPlay';
import SamasaAnalysisPlay from '@/pages/SamasaAnalysisPlay';
import GrammarLesson from '@/pages/GrammarLesson';
import BengaliLesson from '@/pages/BengaliLesson';
import WordsIndex from '@/pages/WordsIndex';
import WordShow from '@/pages/WordShow';
import GroupsIndex from '@/pages/GroupsIndex';
import GroupShow from '@/pages/GroupShow';
import StudySessionsIndex from '@/pages/StudySessionsIndex';
import StudySessionShow from '@/pages/StudySessionShow';
import Settings from '@/pages/Settings';
import AIChatPage from '@/pages/AIChatPage';
import GrammarQuiz from '@/pages/GrammarQuiz';
import FlashcardPage from '@/pages/FlashcardPage';
import PracticePage from '@/pages/PracticePage';
import TextAdventurePlay from '@/pages/TextAdventurePlay';
import SentenceBuilder from '@/pages/SentenceBuilder';
import PronunciationGuide from '@/pages/PronunciationGuide';
import API_CONFIG from '@/config/api';
import '@/index.css';

function App() {
  // Health check function to test API connectivity
  useEffect(() => {
    const checkAPIHealth = async () => {
      try {
        console.log('Testing API connectivity...');
        const response = await fetch(`${API_CONFIG.BASE_URL}/api/ai/health`, {
          headers: {
            'Cache-Control': 'no-cache',
            'Pragma': 'no-cache',
            'Expires': '0',
          },
        });
        const result = await response.json();
        console.log('API Health Check Result:', result);
      } catch (error) {
        console.error('API Health Check Failed:', error);
      }
    };

    checkAPIHealth();
  }, []);

  return (
    <Router>
      <AuthProvider>
        <Routes>
          {/* Public — full page, no sidebar */}
          <Route path="/" element={<HomePage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/signup" element={<SignupPage />} />

          {/* Admin — separate shell */}
          <Route path="/admin" element={<AdminLoginPage />} />
          <Route
            path="/admin/dashboard"
            element={
              <AdminRoute>
                <AdminDashboard />
              </AdminRoute>
            }
          />
          <Route
            path="/admin/review"
            element={
              <AdminRoute>
                <AdminReview />
              </AdminRoute>
            }
          />

          {/* Learner app — requires login, wrapped in nav + layout */}
          <Route
            path="/*"
            element={
              <ProtectedRoute>
                <div className="flex h-screen bg-blue-50">
                  <Navigation />
                  <MainLayout>
                    <Breadcrumb />
                    <Routes>
                      {/* Redirect empty nested path to dashboard */}
                      <Route path="/" element={<Navigate to="/dashboard" replace />} />

                      {/* Dashboard */}
                      <Route path="/dashboard" element={<Dashboard />} />

                      {/* Study Activities */}
                      <Route path="/study_activities" element={<StudyActivitiesIndex />} />
                      <Route path="/study_activities/:id" element={<StudyActivityShow />} />
                      <Route path="/study_activities/:id/launch" element={<StudyActivityLaunch />} />
                      <Route path="/study_activities/:id/typing_tutor" element={<TypingTutorPlay />} />
                      <Route path="/study_activities/:id/sandhi_bichhed" element={<SandhiBichhedPlay />} />
                      <Route path="/study_activities/:id/samasa_analysis" element={<SamasaAnalysisPlay />} />
                      {/* Bengali curriculum lessons */}
                      <Route path="/lessons/:lessonId" element={<BengaliLesson />} />

                      {/* Grammar lessons (legacy / advanced) */}
                      <Route path="/grammar-lessons/:groupId" element={<GrammarLesson />} />

                      {/* Words */}
                      <Route path="/words" element={<WordsIndex />} />
                      <Route path="/words/:id" element={<WordShow />} />

                      {/* Groups */}
                      <Route path="/groups" element={<GroupsIndex />} />
                      <Route path="/groups/:id" element={<GroupShow />} />

                      {/* Study Sessions */}
                      <Route path="/study_sessions" element={<StudySessionsIndex />} />
                      <Route path="/study_sessions/:id" element={<StudySessionShow />} />

                      {/* AI Chat */}
                      <Route path="/ai-chat" element={<AIChatPage />} />

                      {/* Daily practice — spaced repetition engine */}
                      <Route path="/practice" element={<PracticePage />} />

                      {/* বাংলা অ্যাডভেঞ্চার — offline branching grammar game */}
                      <Route path="/text-adventure" element={<TextAdventurePlay />} />

                      {/* Learning Tools */}
                      <Route path="/grammar-quiz" element={<GrammarQuiz />} />
                      <Route path="/flashcards" element={<FlashcardPage />} />
                      <Route path="/sentence-builder" element={<SentenceBuilder />} />
                      <Route path="/pronunciation" element={<PronunciationGuide />} />

                      {/* Settings */}
                      <Route path="/settings" element={<Settings />} />

                      {/* Fallback */}
                      <Route path="*" element={<Navigate to="/dashboard" replace />} />
                    </Routes>
                  </MainLayout>
                </div>
              </ProtectedRoute>
            }
          />
        </Routes>
      </AuthProvider>
    </Router>
  );
}

export default App;
