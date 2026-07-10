import { useEffect, useState } from 'react';
import apiClient from '@/lib/apiClient';
import Banner from '@/components/Banner';
import { Card, CardContent, CardHeader } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { ChevronRight, CheckCircle, XCircle, BookOpen, Target } from 'lucide-react';

interface Lesson {
  id: number;
  title: string;
  category: string;
  rules: any[];
}

interface Exercise {
  id: number;
  type: 'split_word' | 'combine_words';
  question: string;
  combined_word?: string;
  split_form?: string;
  word1?: string;
  word2?: string;
  rule: string;
  category: string;
  explanation: string;
}

interface SamasaData {
  lessons: Lesson[];
  practices: Exercise[];
  description: string;
}

type Mode = 'learn' | 'practice';

export default function SamasaAnalysis() {
  const [data, setData] = useState<SamasaData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode>('learn');
  const [currentLessonIndex, setCurrentLessonIndex] = useState(0);
  const [currentExerciseIndex, setCurrentExerciseIndex] = useState(0);
  const [score, setScore] = useState(0);
  const [totalCorrect, setTotalCorrect] = useState(0);
  const [userAnswer, setUserAnswer] = useState('');
  const [showFeedback, setShowFeedback] = useState(false);
  const [isCorrect, setIsCorrect] = useState(false);
  const [completedLessons, setCompletedLessons] = useState<Set<number>>(new Set());

  useEffect(() => {
    const fetchData = async () => {
      try {
        setLoading(true);
        const response = await apiClient.get('/activities/samasa_analysis');
        setData(response.data?.data || response.data);
      } catch (err) {
        const errorMsg = (err as Error).message;
        console.error('Error fetching samasa data:', errorMsg);
        setError(errorMsg);
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen">
        <p className="text-gray-500">লোড হচ্ছে...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex items-center justify-center h-screen">
        <p className="text-red-500">ত্রুটি: {error}</p>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="flex items-center justify-center h-screen">
        <p className="text-gray-500">কোন ডেটা খুঁজে পাওয়া যায়নি</p>
      </div>
    );
  }

  const handleAnswerSubmit = (answer: string) => {
    const exercise = data.practices[currentExerciseIndex];
    let correct = false;

    if (exercise.type === 'split_word') {
      correct = answer.toLowerCase().trim() === exercise.split_form?.toLowerCase().trim();
    } else if (exercise.type === 'combine_words') {
      correct = answer.toLowerCase().trim() === exercise.combined_word?.toLowerCase().trim();
    }

    setIsCorrect(correct);
    setShowFeedback(true);
    if (correct) {
      setTotalCorrect(totalCorrect + 1);
      setScore(score + 10);
    }
    setUserAnswer('');
  };

  const nextExercise = () => {
    if (currentExerciseIndex < data.practices.length - 1) {
      setCurrentExerciseIndex(currentExerciseIndex + 1);
      setShowFeedback(false);
      setUserAnswer('');
    } else {
      // Practice finished
      setMode('learn');
      setCurrentExerciseIndex(0);
      setCurrentLessonIndex(0);
      setUserAnswer('');
      setShowFeedback(false);
    }
  };

  const nextLesson = () => {
    if (currentLessonIndex < data.lessons.length - 1) {
      setCompletedLessons(new Set(completedLessons).add(data.lessons[currentLessonIndex].id));
      setCurrentLessonIndex(currentLessonIndex + 1);
    } else {
      setCompletedLessons(new Set(completedLessons).add(data.lessons[currentLessonIndex].id));
      setMode('practice');
    }
  };

  const renderLesson = () => {
    const lesson = data.lessons[currentLessonIndex];
    return (
      <div className="max-w-4xl mx-auto px-4 py-8">
        <Card className="mb-6">
          <CardHeader>
            <div className="flex items-center gap-3">
              <BookOpen size={28} className="text-bengal-600" />
              <h2 className="text-3xl font-bold text-gray-900">{lesson.title}</h2>
            </div>
            <p className="text-gray-600 mt-2">
              পাঠ {currentLessonIndex + 1} থেকে {data.lessons.length}
            </p>
          </CardHeader>
          <CardContent>
            <div className="space-y-6">
              {lesson.rules.map((rule, idx) => (
                <div key={idx} className="bg-gray-50 p-4 rounded-lg border border-gray-200">
                  {rule.formula && (
                    <div className="mb-3">
                      <h3 className="font-bold text-lg text-bengal-700">নিয়ম: {rule.formula}</h3>
                    </div>
                  )}
                  {rule.description && (
                    <p className="text-gray-700 mb-3">{rule.description}</p>
                  )}
                  {rule.examples && rule.examples.length > 0 && (
                    <div>
                      <p className="font-semibold text-gray-800 mb-2">উদাহরণ:</p>
                      <ul className="space-y-2">
                        {rule.examples.map((example: string, i: number) => (
                          <li key={i} className="text-gray-700 ml-4">
                            • {example}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <div className="flex gap-3">
          <Button
            onClick={nextLesson}
            size="lg"
            className="flex-1"
          >
            {currentLessonIndex === data.lessons.length - 1 ? 'অনুশীলন শুরু করুন' : 'পরবর্তী বিষয়'} <ChevronRight size={20} />
          </Button>
        </div>

        <div className="mt-6 bg-blue-50 p-4 rounded-lg border border-blue-200">
          <p className="text-sm text-blue-800">
            সম্পন্ন: {completedLessons.size} / {data.lessons.length}
          </p>
        </div>
      </div>
    );
  };

  const renderPractice = () => {
    const exercise = data.practices[currentExerciseIndex];
    return (
      <div className="max-w-4xl mx-auto px-4 py-8">
        <Card className="mb-6">
          <CardHeader>
            <div className="flex items-center gap-3">
              <Target size={28} className="text-bengal-600" />
              <h2 className="text-3xl font-bold text-gray-900">অনুশীলন</h2>
            </div>
            <p className="text-gray-600 mt-2">
              অনুশীলন {currentExerciseIndex + 1} থেকে {data.practices.length}
            </p>
          </CardHeader>
          <CardContent>
            <p className="text-gray-800 mb-4">{exercise.question}</p>
            <input
              type="text"
              className="w-full p-3 border rounded-lg"
              value={userAnswer}
              onChange={(e) => setUserAnswer(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleAnswerSubmit(userAnswer);
              }}
            />
            {showFeedback && (
              <div className="mt-4">
                {isCorrect ? (
                  <div className="flex items-center gap-2 text-green-700">
                    <CheckCircle /> সঠিক!
                  </div>
                ) : (
                  <div className="flex items-center gap-2 text-red-700">
                    <XCircle /> ভুল - সঠিক উত্তর: {exercise.type === 'split_word' ? exercise.split_form : exercise.combined_word}
                  </div>
                )}
              </div>
            )}
          </CardContent>
        </Card>

        <div className="flex gap-3">
          <Button
            onClick={nextExercise}
            size="lg"
            className="flex-1"
          >
            পরবর্তী
          </Button>
        </div>
      </div>
    );
  };

  return <>
    {mode === 'learn' ? renderLesson() : renderPractice()}
    <Banner title="সমাস বিশ্লেষণ শিক্ষা কর্মসূচি" />
  </>;
}
