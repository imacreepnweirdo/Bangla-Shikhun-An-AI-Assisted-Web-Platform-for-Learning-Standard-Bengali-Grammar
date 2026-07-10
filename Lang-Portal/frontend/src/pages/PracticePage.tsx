import { useState, useEffect, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Loader2, CheckCircle2, XCircle, Flame, Sparkles, ArrowRight, RotateCcw, WifiOff,
} from 'lucide-react';
import apiClient from '@/lib/apiClient';

// ── Types (mirrors routes/practice.py serialize_item) ────────────────────────
interface McqPayload { opts: string[]; correct: string; explanation?: string }
interface TfPayload { isTrue: boolean; explanation?: string }
interface FillPayload { answer: string; hint?: string }

interface PracticeItem {
  daily_practice_item_id: number | null;
  practice_item_id: number;
  item_type: 'mcq' | 'fill' | 'tf' | string;
  item_source: string | null;
  level: number;
  question: string;
  payload: McqPayload & TfPayload & FillPayload & Record<string, unknown>;
  answered_correct: number | null;
  answered_at: string | null;
}

interface TodayResponse {
  session_date: string;
  daily_session_id: number;
  target_size: number;
  status: string;
  items: PracticeItem[];
}

// Bengali labels for where each item came from.
const SOURCE_LABELS: Record<string, string> = {
  due_review: 'পুনরাবৃত্তি',
  weak_topic: 'দুর্বল বিষয়',
  incorrect_retry: 'পুনরায় চেষ্টা',
  new_item: 'নতুন',
};

function normalize(text: string): string {
  return text.trim().replace(/\s+/g, ' ');
}

// Seed/authored mcq payloads store `correct` as the option string; AI-generated
// ones store a 0-based index. Resolve either form to the option text.
function mcqCorrectText(payload: { opts?: string[]; correct?: unknown }): string | null {
  if (typeof payload.correct === 'number') {
    return Array.isArray(payload.opts) ? payload.opts[payload.correct] ?? null : null;
  }
  return typeof payload.correct === 'string' ? payload.correct : null;
}

export default function PracticePage() {
  const navigate = useNavigate();
  const [items, setItems] = useState<PracticeItem[]>([]);
  const [index, setIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [streak, setStreak] = useState<number | null>(null);

  // Per-question interaction state.
  const [choice, setChoice] = useState<string | null>(null);   // mcq option / 'true' / 'false'
  const [fillText, setFillText] = useState('');
  const [revealed, setRevealed] = useState(false);
  const [wasCorrect, setWasCorrect] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [correctCount, setCorrectCount] = useState(0);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data } = await apiClient.get<TodayResponse>('/api/practice/today');
      const all = data.items || [];
      // Resume at the first unanswered item; count the already-answered ones.
      const firstUnanswered = all.findIndex((it) => it.answered_at === null);
      setItems(all);
      setCorrectCount(all.filter((it) => it.answered_correct === 1).length);
      setIndex(firstUnanswered === -1 ? all.length : firstUnanswered);
    } catch {
      setError('আজকের অনুশীলন লোড করা যায়নি। ব্যাকএন্ড চালু আছে কিনা দেখুন।');
    } finally {
      setLoading(false);
      resetQuestion();
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  function resetQuestion() {
    setChoice(null);
    setFillText('');
    setRevealed(false);
    setWasCorrect(false);
  }

  const current = items[index];

  const answered = index >= items.length;
  const total = items.length;

  const canSubmit = useMemo(() => {
    if (!current || revealed) return false;
    if (current.item_type === 'fill') return normalize(fillText).length > 0;
    return choice !== null;
  }, [current, revealed, fillText, choice]);

  function scoreLocally(item: PracticeItem): boolean {
    if (item.item_type === 'mcq') return choice === mcqCorrectText(item.payload);
    if (item.item_type === 'tf') return (choice === 'true') === Boolean(item.payload.isTrue);
    if (item.item_type === 'fill') return normalize(fillText) === normalize(String(item.payload.answer ?? ''));
    return false;
  }

  async function submit() {
    if (!current || !canSubmit || submitting) return;
    setSubmitting(true);
    const correct = scoreLocally(current);
    setWasCorrect(correct);
    setRevealed(true);
    if (correct) setCorrectCount((c) => c + 1);

    try {
      const { data } = await apiClient.post('/api/practice/answer', {
        practice_item_id: current.practice_item_id,
        correct,
        daily_practice_item_id: current.daily_practice_item_id,
      });
      if (typeof data?.current_streak === 'number') setStreak(data.current_streak);
    } catch {
      // Client-scored + offline-first: keep the local result even if the POST fails.
    } finally {
      setSubmitting(false);
    }
  }

  function next() {
    setIndex((i) => i + 1);
    resetQuestion();
  }

  // ── Render states ──────────────────────────────────────────────────────────
  if (loading) {
    return (
      <div className="flex items-center justify-center h-64 text-gray-400">
        <Loader2 size={28} className="animate-spin mr-2" /> লোড হচ্ছে…
      </div>
    );
  }

  if (error) {
    return (
      <div className="max-w-md mx-auto py-10 px-4 text-center">
        <WifiOff size={40} className="mx-auto text-gray-300 mb-3" />
        <p className="text-gray-500 mb-4">{error}</p>
        <button onClick={load} className="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-xl font-semibold">
          আবার চেষ্টা করুন
        </button>
      </div>
    );
  }

  if (total === 0) {
    return (
      <div className="max-w-md mx-auto py-10 px-4 text-center">
        <div className="text-5xl mb-3">📭</div>
        <p className="text-gray-500">এই মুহূর্তে কোনো অনুশীলন আইটেম নেই।</p>
      </div>
    );
  }

  if (answered) {
    return (
      <div className="max-w-md mx-auto py-8 px-4">
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
          <div className="bg-gradient-to-r from-teal-500 to-emerald-500 px-6 py-8 text-center">
            <div className="text-5xl mb-3">🎉</div>
            <div className="text-3xl font-bold text-white">{correctCount} / {total}</div>
            <div className="text-teal-100 mt-1">আজকের অনুশীলন সম্পন্ন!</div>
            {streak !== null && (
              <div className="flex items-center justify-center gap-1.5 mt-3 text-white">
                <Flame size={18} className="text-orange-200" />
                <span className="font-semibold">{streak} দিনের ধারা</span>
              </div>
            )}
          </div>
          <div className="p-5 space-y-3">
            <button
              onClick={() => navigate('/dashboard')}
              className="w-full py-3 bg-teal-600 hover:bg-teal-700 text-white font-semibold rounded-xl transition-colors"
            >
              ড্যাশবোর্ডে ফিরে যান
            </button>
            <button
              onClick={load}
              className="w-full py-3 bg-gray-50 hover:bg-gray-100 border border-gray-200 text-gray-600 font-semibold rounded-xl transition-colors flex items-center justify-center gap-2"
            >
              <RotateCcw size={16} /> রিফ্রেশ করুন
            </button>
          </div>
        </div>
      </div>
    );
  }

  const progress = (index / total) * 100;
  const sourceLabel = current.item_source ? SOURCE_LABELS[current.item_source] : null;

  return (
    <div className="max-w-md mx-auto py-8 px-4">
      {/* Header row */}
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2 text-teal-600">
          <Sparkles size={18} />
          <span className="font-bold">দৈনিক অনুশীলন</span>
        </div>
        <span className="text-xs text-gray-400">{index + 1} / {total}</span>
      </div>

      {/* Progress bar */}
      <div className="h-1.5 bg-gray-100 rounded-full mb-5 overflow-hidden">
        <div className="h-full bg-teal-500 rounded-full transition-all duration-300" style={{ width: `${progress}%` }} />
      </div>

      {/* Question card */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="px-6 py-5">
          {sourceLabel && (
            <span className="inline-block mb-3 px-2 py-0.5 bg-teal-50 border border-teal-200 rounded-full text-[11px] text-teal-700">
              {sourceLabel}
            </span>
          )}
          <p className="text-lg font-semibold text-gray-800 leading-relaxed">{current.question}</p>

          {/* MCQ */}
          {current.item_type === 'mcq' && Array.isArray(current.payload.opts) && (
            <div className="mt-4 space-y-2">
              {current.payload.opts.map((opt) => {
                const isChosen = choice === opt;
                const isCorrect = opt === mcqCorrectText(current.payload);
                let cls = 'border-gray-200 hover:border-teal-300';
                if (revealed) {
                  if (isCorrect) cls = 'border-green-400 bg-green-50 text-green-800';
                  else if (isChosen) cls = 'border-red-400 bg-red-50 text-red-800';
                  else cls = 'border-gray-200 opacity-60';
                } else if (isChosen) {
                  cls = 'border-teal-500 bg-teal-50 text-teal-800';
                }
                return (
                  <button
                    key={opt}
                    disabled={revealed}
                    onClick={() => setChoice(opt)}
                    className={`w-full text-left px-4 py-3 rounded-xl border-2 transition-colors ${cls}`}
                  >
                    {opt}
                  </button>
                );
              })}
            </div>
          )}

          {/* True / False */}
          {current.item_type === 'tf' && (
            <div className="mt-4 grid grid-cols-2 gap-3">
              {([['true', 'সত্য'], ['false', 'মিথ্যা']] as const).map(([val, label]) => {
                const isChosen = choice === val;
                const isCorrect = (val === 'true') === Boolean(current.payload.isTrue);
                let cls = 'border-gray-200 hover:border-teal-300';
                if (revealed) {
                  if (isCorrect) cls = 'border-green-400 bg-green-50 text-green-800';
                  else if (isChosen) cls = 'border-red-400 bg-red-50 text-red-800';
                  else cls = 'border-gray-200 opacity-60';
                } else if (isChosen) {
                  cls = 'border-teal-500 bg-teal-50 text-teal-800';
                }
                return (
                  <button
                    key={val}
                    disabled={revealed}
                    onClick={() => setChoice(val)}
                    className={`py-3 rounded-xl border-2 font-semibold transition-colors ${cls}`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          )}

          {/* Fill-in */}
          {current.item_type === 'fill' && (
            <div className="mt-4">
              <input
                value={fillText}
                onChange={(e) => setFillText(e.target.value)}
                disabled={revealed}
                onKeyDown={(e) => { if (e.key === 'Enter' && canSubmit) submit(); }}
                placeholder="উত্তর লিখুন…"
                className="w-full px-4 py-3 rounded-xl border-2 border-gray-200 focus:border-teal-400 focus:outline-none disabled:bg-gray-50"
              />
              {current.payload.hint && !revealed && (
                <p className="mt-2 text-xs text-gray-400">💡 {current.payload.hint}</p>
              )}
            </div>
          )}

          {/* Feedback */}
          {revealed && (
            <div className={`mt-4 rounded-xl p-4 ${wasCorrect ? 'bg-green-50' : 'bg-red-50'}`}>
              <div className={`flex items-center gap-2 font-semibold ${wasCorrect ? 'text-green-700' : 'text-red-700'}`}>
                {wasCorrect ? <CheckCircle2 size={18} /> : <XCircle size={18} />}
                {wasCorrect ? 'সঠিক!' : 'ভুল হয়েছে'}
              </div>
              {!wasCorrect && current.item_type === 'fill' && (
                <p className="mt-1 text-sm text-gray-600">সঠিক উত্তর: <b>{String(current.payload.answer)}</b></p>
              )}
              {current.payload.explanation && (
                <p className="mt-1.5 text-sm text-gray-600 leading-relaxed">{String(current.payload.explanation)}</p>
              )}
            </div>
          )}
        </div>

        {/* Action */}
        <div className="px-6 pb-5">
          {!revealed ? (
            <button
              onClick={submit}
              disabled={!canSubmit || submitting}
              className="w-full py-3 bg-teal-600 hover:bg-teal-700 disabled:bg-gray-200 disabled:text-gray-400 text-white font-semibold rounded-xl transition-colors flex items-center justify-center gap-2"
            >
              {submitting ? <Loader2 size={16} className="animate-spin" /> : null} উত্তর দিন
            </button>
          ) : (
            <button
              onClick={next}
              className="w-full py-3 bg-gray-800 hover:bg-gray-900 text-white font-semibold rounded-xl transition-colors flex items-center justify-center gap-2"
            >
              {index + 1 >= total ? 'শেষ করুন' : 'পরবর্তী'} <ArrowRight size={16} />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
