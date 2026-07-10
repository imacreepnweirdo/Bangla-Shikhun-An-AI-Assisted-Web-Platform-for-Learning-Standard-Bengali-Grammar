import { useState, useEffect, useCallback } from 'react';
import { Layers, CheckCircle, XCircle, RotateCcw, ChevronLeft, ChevronRight, Loader2, WifiOff } from 'lucide-react';
import apiClient from '@/lib/apiClient';
import offlineWords from '@/data/bengali-words-dataset.json';

interface Card {
  id: number;
  bangla: string;
  english: string;
  parts: Record<string, any>;
  last_reviewed: string | null;
  review_count: number;
  accuracy: number;
}

interface Group {
  id: number;
  name: string;
}

type Face = 'front' | 'back';

// ব্যাকএন্ড অনুপলব্ধ হলে অ্যাপে বান্ডিল করা শব্দভাণ্ডার থেকে কার্ড তৈরি করে
function buildOfflineCards(): Card[] {
  return (offlineWords as Array<{ id: number; bengali: string; english: string; part_of_speech?: string }>).map((w) => ({
    id: w.id,
    bangla: w.bengali,
    english: w.english,
    parts: w.part_of_speech ? { পদ: w.part_of_speech } : {},
    last_reviewed: null,
    review_count: 0,
    accuracy: 0,
  }));
}

export default function FlashcardPage() {
  const [cards, setCards] = useState<Card[]>([]);
  const [groups, setGroups] = useState<Group[]>([]);
  const [groupId, setGroupId] = useState('');
  const [loading, setLoading] = useState(true);
  const [index, setIndex] = useState(0);
  const [face, setFace] = useState<Face>('front');
  const [done, setDone] = useState<{ correct: number; wrong: number }>({ correct: 0, wrong: 0 });
  const [finished, setFinished] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [offline, setOffline] = useState(false);

  const fetchCards = useCallback(async (gid: string) => {
    setLoading(true);
    setIndex(0);
    setFace('front');
    setDone({ correct: 0, wrong: 0 });
    setFinished(false);
    setOffline(false);
    try {
      const params = new URLSearchParams({ limit: '20' });
      if (gid) params.set('group_id', gid);
      const resp = await apiClient.get(`/api/flashcards?${params}`);
      setCards(resp.data.cards || []);
      setGroups(resp.data.groups || []);
    } catch {
      setOffline(true);
      setCards(buildOfflineCards());
      setGroups([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchCards(groupId); }, [groupId]);

  const flip = () => setFace(f => f === 'front' ? 'back' : 'front');

  const submit = async (correct: boolean) => {
    if (submitting || !cards[index]) return;
    setSubmitting(true);
    if (!offline) {
      try {
        await apiClient.post('/api/flashcards/review', { word_id: cards[index].id, correct });
      } catch { /* non-critical */ }
    }
    setSubmitting(false);

    const next = done.correct + (correct ? 1 : 0);
    const wrong = done.wrong + (correct ? 0 : 1);
    setDone({ correct: next, wrong });

    if (index + 1 >= cards.length) {
      setFinished(true);
    } else {
      setIndex(i => i + 1);
      setFace('front');
    }
  };

  const card = cards[index];
  const total = cards.length;
  const progress = total > 0 ? ((index) / total) * 100 : 0;

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64 text-gray-400">
        <Loader2 size={28} className="animate-spin mr-2" /> লোড হচ্ছে…
      </div>
    );
  }

  if (finished || cards.length === 0) {
    return (
      <div className="max-w-md mx-auto py-8 px-4">
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
          <div className="bg-gradient-to-r from-teal-500 to-emerald-500 px-6 py-8 text-center">
            <div className="text-5xl mb-3">{cards.length === 0 ? '📭' : '🎉'}</div>
            {cards.length === 0 ? (
              <p className="text-white font-semibold">কোনো শব্দ পাওয়া যায়নি।</p>
            ) : (
              <>
                <div className="text-3xl font-bold text-white">{done.correct} / {total}</div>
                <div className="text-teal-100 mt-1">ফ্ল্যাশকার্ড সম্পন্ন!</div>
                <div className="flex justify-center gap-6 mt-4 text-white">
                  <span className="flex items-center gap-1.5"><CheckCircle size={16} className="text-green-300" /> {done.correct} সঠিক</span>
                  <span className="flex items-center gap-1.5"><XCircle size={16} className="text-red-300" /> {done.wrong} ভুল</span>
                </div>
              </>
            )}
          </div>
          <div className="p-5 space-y-3">
            <button
              onClick={() => fetchCards(groupId)}
              className="w-full py-3 bg-teal-600 hover:bg-teal-700 text-white font-semibold rounded-xl transition-colors flex items-center justify-center gap-2"
            >
              <RotateCcw size={16} /> আবার অনুশীলন করুন
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-md mx-auto py-8 px-4">
      {/* Filter */}
      <div className="mb-4 flex items-center gap-2">
        <Layers size={16} className="text-gray-400" />
        <select
          value={groupId}
          onChange={e => setGroupId(e.target.value)}
          disabled={offline}
          className="flex-1 text-sm border border-gray-200 rounded-lg px-3 py-1.5 focus:outline-none focus:border-teal-400 disabled:bg-gray-50 disabled:text-gray-400"
        >
          <option value="">সব শব্দ</option>
          {groups.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}
        </select>
        {offline && (
          <span title="অফলাইন মোড" className="flex items-center gap-1 text-[10px] bg-gray-100 text-gray-500 px-1.5 py-1 rounded-full">
            <WifiOff size={10} /> অফলাইন
          </span>
        )}
        <span className="text-xs text-gray-400">{index + 1} / {total}</span>
      </div>

      {/* Progress bar */}
      <div className="h-1.5 bg-gray-100 rounded-full mb-4 overflow-hidden">
        <div className="h-full bg-teal-500 rounded-full transition-all duration-300" style={{ width: `${progress}%` }} />
      </div>

      {/* Card */}
      <div
        onClick={flip}
        className="cursor-pointer select-none"
        style={{ perspective: '1000px' }}
      >
        <div
          className="relative w-full rounded-2xl shadow-sm border border-gray-100 overflow-hidden transition-transform duration-500"
          style={{
            transformStyle: 'preserve-3d',
            transform: face === 'back' ? 'rotateY(180deg)' : 'rotateY(0deg)',
            minHeight: '220px',
          }}
        >
          {/* Front */}
          <div
            className="absolute inset-0 bg-gradient-to-br from-teal-50 to-emerald-50 flex flex-col items-center justify-center p-8"
            style={{ backfaceVisibility: 'hidden' }}
          >
            <div className="text-4xl font-bold text-teal-800 mb-2 text-center">{card.bangla}</div>
            <div className="text-xs text-gray-400 mt-4">ট্যাপ করুন উত্তর দেখতে</div>
          </div>

          {/* Back */}
          <div
            className="absolute inset-0 bg-white flex flex-col items-center justify-center p-8"
            style={{ backfaceVisibility: 'hidden', transform: 'rotateY(180deg)' }}
          >
            <div className="text-2xl font-bold text-gray-800 mb-2 text-center">{card.english}</div>
            {card.parts && Object.keys(card.parts).length > 0 && (
              <div className="flex flex-wrap gap-1.5 justify-center mt-2">
                {Object.entries(card.parts).map(([k, v]) => (
                  <span key={k} className="px-2 py-0.5 bg-teal-50 border border-teal-200 rounded-full text-xs text-teal-700">
                    {k}: {String(v)}
                  </span>
                ))}
              </div>
            )}
            {card.accuracy > 0 && (
              <div className="mt-3 text-xs text-gray-400">
                আগের নির্ভুলতা: {card.accuracy}% ({card.review_count} বার)
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Buttons — shown after flip */}
      <div className={`mt-4 flex gap-3 transition-opacity duration-300 ${face === 'back' ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}>
        <button
          onClick={() => submit(false)}
          disabled={submitting}
          className="flex-1 py-3 bg-red-50 hover:bg-red-100 border border-red-200 text-red-700 font-semibold rounded-xl transition-colors flex items-center justify-center gap-2"
        >
          <XCircle size={18} /> ভুলে গেছি
        </button>
        <button
          onClick={() => submit(true)}
          disabled={submitting}
          className="flex-1 py-3 bg-green-50 hover:bg-green-100 border border-green-200 text-green-700 font-semibold rounded-xl transition-colors flex items-center justify-center gap-2"
        >
          <CheckCircle size={18} /> জানি
        </button>
      </div>

      {/* Nav */}
      <div className="mt-3 flex justify-between text-xs text-gray-400">
        <button
          onClick={() => { setIndex(i => Math.max(0, i - 1)); setFace('front'); }}
          disabled={index === 0}
          className="flex items-center gap-1 disabled:opacity-30"
        >
          <ChevronLeft size={14} /> আগের
        </button>
        <button onClick={flip} className="underline underline-offset-2">
          উল্টান
        </button>
        <button
          onClick={() => { setIndex(i => Math.min(total - 1, i + 1)); setFace('front'); }}
          disabled={index + 1 >= total}
          className="flex items-center gap-1 disabled:opacity-30"
        >
          পরের <ChevronRight size={14} />
        </button>
      </div>
    </div>
  );
}
