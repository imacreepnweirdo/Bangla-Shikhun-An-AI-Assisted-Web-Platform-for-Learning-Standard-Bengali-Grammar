import { useState, useEffect, useCallback } from 'react';
import { BookOpen, CheckCircle, XCircle, RefreshCw, Trophy, ChevronRight, Loader2, WifiOff } from 'lucide-react';
import apiClient from '@/lib/apiClient';
import { CURRICULUM } from '@/data/curriculum';

interface QuizQuestion {
  question: string;
  options: string[];
  answer: number;
  explanation: string;
}

interface QuizResult {
  questionIndex: number;
  selectedAnswer: number;
  correct: boolean;
}

const TOPICS = [
  { value: '', label: 'সব বিষয়' },
  { value: 'সন্ধি', label: 'সন্ধি' },
  { value: 'সমাস', label: 'সমাস' },
  { value: 'কারক', label: 'কারক' },
  { value: 'ক্রিয়া', label: 'ক্রিয়া' },
  { value: 'উপসর্গ', label: 'উপসর্গ' },
  { value: 'প্রত্যয়', label: 'প্রত্যয়' },
];

type Phase = 'setup' | 'loading' | 'quiz' | 'result';

// শুধু কারিকুলামের নিজস্ব ডেটা ব্যবহার করে — নেটওয়ার্ক/AI ছাড়াই কুইজ তৈরি করে
function buildOfflineQuiz(topic: string, count: number): QuizQuestion[] {
  const allMcqs = CURRICULUM.flatMap((unit) =>
    unit.lessons.flatMap((lesson) =>
      (lesson.practice?.mcqs || []).map((mcq) => ({ lessonTitle: lesson.title, mcq }))
    )
  );
  const filtered = topic
    ? allMcqs.filter(({ lessonTitle, mcq }) => lessonTitle.includes(topic) || mcq.question.includes(topic))
    : allMcqs;
  const pool = filtered.length > 0 ? filtered : allMcqs;
  const shuffled = [...pool].sort(() => Math.random() - 0.5).slice(0, count);

  return shuffled.map(({ mcq }) => ({
    question: mcq.question,
    options: mcq.opts,
    answer: mcq.opts.indexOf(mcq.correct),
    explanation: mcq.explanation,
  }));
}

export default function GrammarQuiz() {
  const [phase, setPhase] = useState<Phase>('setup');
  const [topic, setTopic] = useState('');
  const [questions, setQuestions] = useState<QuizQuestion[]>([]);
  const [currentQ, setCurrentQ] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [results, setResults] = useState<QuizResult[]>([]);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [offline, setOffline] = useState(false);

  const startQuiz = useCallback(async () => {
    setPhase('loading');
    setError('');
    setResults([]);
    setCurrentQ(0);
    setSelected(null);
    setRevealed(false);
    setOffline(false);

    try {
      const params = new URLSearchParams({ count: '5' });
      if (topic) params.set('topic', topic);
      const resp = await apiClient.get(`/api/quiz/generate?${params}`);
      const qs: QuizQuestion[] = resp.data.questions;
      if (!qs || qs.length === 0) throw new Error('offline');
      setQuestions(qs);
      setPhase('quiz');
    } catch {
      // ব্যাকএন্ড/AI অনুপলব্ধ হলে কারিকুলাম থেকে অফলাইনে কুইজ তৈরি করি
      const offlineQs = buildOfflineQuiz(topic, 5);
      if (offlineQs.length === 0) {
        setError('কুইজ তৈরি করা যায়নি। আবার চেষ্টা করুন।');
        setPhase('setup');
        return;
      }
      setOffline(true);
      setQuestions(offlineQs);
      setPhase('quiz');
    }
  }, [topic]);

  const handleSelect = (idx: number) => {
    if (revealed) return;
    setSelected(idx);
  };

  const handleCheck = () => {
    if (selected === null) return;
    setRevealed(true);
    const correct = selected === questions[currentQ].answer;
    setResults(prev => [...prev, { questionIndex: currentQ, selectedAnswer: selected, correct }]);
  };

  const handleNext = () => {
    if (currentQ + 1 >= questions.length) {
      handleFinish();
    } else {
      setCurrentQ(prev => prev + 1);
      setSelected(null);
      setRevealed(false);
    }
  };

  const handleFinish = async () => {
    setPhase('result');
    if (offline) return; // অফলাইন কুইজের স্কোর সার্ভারে সংরক্ষণযোগ্য নয়
    const score = results.filter(r => r.correct).length + (revealed && selected === questions[currentQ]?.answer ? 1 : 0);
    setSaving(true);
    try {
      await apiClient.post('/api/quiz/score', {
        topic: topic || 'general',
        score,
        total: questions.length,
      });
    } catch {
      // non-critical
    } finally {
      setSaving(false);
    }
  };

  const correctCount = results.filter(r => r.correct).length;
  const pct = questions.length > 0 ? Math.round((correctCount / questions.length) * 100) : 0;

  // ── Setup screen ────────────────────────────────────────────────────────────
  if (phase === 'setup' || phase === 'loading') {
    return (
      <div className="max-w-xl mx-auto py-8 px-4">
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
          {/* Header */}
          <div className="bg-gradient-to-r from-indigo-600 to-violet-600 px-6 py-5">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center">
                <BookOpen size={22} className="text-white" />
              </div>
              <div>
                <h1 className="text-lg font-bold text-white">বাংলা ব্যাকরণ কুইজ</h1>
                <p className="text-xs text-indigo-100">৫টি প্রশ্নের কুইজ</p>
              </div>
            </div>
          </div>

          <div className="p-6 space-y-5">
            {error && (
              <div className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 text-sm text-red-700">
                {error}
              </div>
            )}

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                বিষয় নির্বাচন করুন
              </label>
              <div className="grid grid-cols-2 gap-2">
                {TOPICS.map(t => (
                  <button
                    key={t.value}
                    onClick={() => setTopic(t.value)}
                    className={`px-4 py-2.5 rounded-xl text-sm font-medium border transition-colors ${
                      topic === t.value
                        ? 'bg-indigo-600 text-white border-indigo-600'
                        : 'bg-white text-gray-700 border-gray-200 hover:border-indigo-300 hover:bg-indigo-50'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            <button
              onClick={startQuiz}
              disabled={phase === 'loading'}
              className="w-full py-3 bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-300 text-white font-semibold rounded-xl transition-colors flex items-center justify-center gap-2"
            >
              {phase === 'loading' ? (
                <>
                  <Loader2 size={18} className="animate-spin" />
                  প্রশ্ন তৈরি হচ্ছে…
                </>
              ) : (
                <>
                  কুইজ শুরু করুন
                  <ChevronRight size={18} />
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ── Result screen ───────────────────────────────────────────────────────────
  if (phase === 'result') {
    const grade = pct >= 80 ? '🏆 চমৎকার!' : pct >= 60 ? '👍 ভালো করেছেন' : '📚 আরও অনুশীলন করুন';
    return (
      <div className="max-w-xl mx-auto py-8 px-4">
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
          <div className="bg-gradient-to-r from-indigo-600 to-violet-600 px-6 py-8 text-center">
            <div className="text-5xl mb-3">
              {pct >= 80 ? '🏆' : pct >= 60 ? '🎯' : '📖'}
            </div>
            <div className="text-4xl font-bold text-white">{pct}%</div>
            <div className="text-indigo-100 mt-1">{correctCount} / {questions.length} সঠিক</div>
            <div className="text-white font-semibold mt-2">{grade}</div>
          </div>

          <div className="p-5 space-y-3">
            {questions.map((q, i) => {
              const r = results[i];
              const isCorrect = r?.correct;
              return (
                <div key={i} className={`rounded-xl p-4 border ${isCorrect ? 'bg-green-50 border-green-200' : 'bg-red-50 border-red-200'}`}>
                  <div className="flex items-start gap-2">
                    {isCorrect
                      ? <CheckCircle size={16} className="text-green-500 mt-0.5 flex-shrink-0" />
                      : <XCircle size={16} className="text-red-400 mt-0.5 flex-shrink-0" />}
                    <div className="text-sm">
                      <div className="font-medium text-gray-800">{q.question}</div>
                      {!isCorrect && (
                        <div className="text-xs mt-1 text-gray-600">
                          সঠিক: <span className="font-semibold text-green-700">{q.options[q.answer]}</span>
                        </div>
                      )}
                      <div className="text-xs mt-1 text-gray-500 italic">{q.explanation}</div>
                    </div>
                  </div>
                </div>
              );
            })}

            <button
              onClick={() => setPhase('setup')}
              className="w-full py-3 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold rounded-xl transition-colors flex items-center justify-center gap-2 mt-2"
            >
              <RefreshCw size={16} />
              আবার খেলুন
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ── Quiz screen ─────────────────────────────────────────────────────────────
  const q = questions[currentQ];
  const progress = ((currentQ) / questions.length) * 100;

  return (
    <div className="max-w-xl mx-auto py-8 px-4">
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
        {/* Header */}
        <div className="bg-gradient-to-r from-indigo-600 to-violet-600 px-6 py-4">
          <div className="flex items-center justify-between text-white">
            <span className="text-sm font-medium flex items-center gap-1.5">
              প্রশ্ন {currentQ + 1} / {questions.length}
              {offline && (
                <span title="অফলাইন মোড" className="flex items-center gap-1 text-[10px] bg-white/20 px-1.5 py-0.5 rounded-full">
                  <WifiOff size={10} /> অফলাইন
                </span>
              )}
            </span>
            <span className="text-sm">{results.filter(r => r.correct).length} সঠিক</span>
          </div>
          <div className="mt-3 h-1.5 bg-white/20 rounded-full overflow-hidden">
            <div
              className="h-full bg-white rounded-full transition-all duration-500"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>

        <div className="p-6">
          {/* Question */}
          <p className="text-lg font-semibold text-gray-800 leading-relaxed mb-5">{q.question}</p>

          {/* Options */}
          <div className="space-y-2.5">
            {q.options.map((opt, idx) => {
              let style = 'border-gray-200 bg-white text-gray-800 hover:border-indigo-300 hover:bg-indigo-50';
              if (revealed) {
                if (idx === q.answer) style = 'border-green-400 bg-green-50 text-green-800';
                else if (idx === selected) style = 'border-red-300 bg-red-50 text-red-700';
                else style = 'border-gray-100 bg-gray-50 text-gray-400';
              } else if (selected === idx) {
                style = 'border-indigo-500 bg-indigo-50 text-indigo-800';
              }

              return (
                <button
                  key={idx}
                  onClick={() => handleSelect(idx)}
                  disabled={revealed}
                  className={`w-full text-left px-4 py-3 rounded-xl border text-sm transition-all ${style} disabled:cursor-default`}
                >
                  <span className="font-medium mr-2">{String.fromCharCode(2453 + idx)}.</span>
                  {opt}
                </button>
              );
            })}
          </div>

          {/* Explanation after reveal */}
          {revealed && (
            <div className="mt-4 p-4 bg-indigo-50 border border-indigo-200 rounded-xl text-sm text-indigo-800">
              <span className="font-semibold">ব্যাখ্যা: </span>{q.explanation}
            </div>
          )}

          {/* Actions */}
          <div className="mt-5 flex gap-3">
            {!revealed ? (
              <button
                onClick={handleCheck}
                disabled={selected === null}
                className="flex-1 py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:bg-gray-200 disabled:text-gray-400 text-white font-semibold rounded-xl transition-colors"
              >
                উত্তর দেখুন
              </button>
            ) : (
              <button
                onClick={handleNext}
                className="flex-1 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold rounded-xl transition-colors flex items-center justify-center gap-2"
              >
                {currentQ + 1 >= questions.length ? (
                  <><Trophy size={16} /> ফলাফল দেখুন</>
                ) : (
                  <>পরবর্তী <ChevronRight size={16} /></>
                )}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
