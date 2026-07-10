import { useState, useEffect } from 'react';
import { BarChart2, Flame, Target, BookOpen, Trophy, TrendingUp, Loader2, Calendar } from 'lucide-react';
import apiClient from '@/lib/apiClient';

interface ProgressData {
  vocabulary: {
    total: number;
    studied: number;
    mastered: number;
    pct_studied: number;
    pct_mastered: number;
  };
  quiz: {
    attempts: number;
    avg_score: number;
    best_score: number;
    recent: Array<{ topic: string; score: number; total: number; pct: number; created_at: string }>;
    by_topic: Array<{ topic: string; attempts: number; avg_pct: number }>;
  };
  streak_days: number;
  weekly_activity: Array<{ day: string; sessions: number }>;
  accuracy_trend: Array<{ week: string; reviews: number; accuracy: number }>;
}

function StatCard({ icon: Icon, label, value, sub, color }: {
  icon: any; label: string; value: string | number; sub?: string; color: string
}) {
  return (
    <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4">
      <div className={`w-9 h-9 rounded-xl flex items-center justify-center mb-3 ${color}`}>
        <Icon size={18} className="text-white" />
      </div>
      <div className="text-2xl font-bold text-gray-800">{value}</div>
      <div className="text-xs font-medium text-gray-500 mt-0.5">{label}</div>
      {sub && <div className="text-xs text-gray-400 mt-1">{sub}</div>}
    </div>
  );
}

function ProgressBar({ pct, color }: { pct: number; color: string }) {
  return (
    <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
      <div className={`h-full rounded-full transition-all duration-700 ${color}`} style={{ width: `${Math.min(pct, 100)}%` }} />
    </div>
  );
}

const DAYS_BN: Record<string, string> = {
  '0': 'রবি', '1': 'সোম', '2': 'মঙ্গল', '3': 'বুধ', '4': 'বৃহ', '5': 'শুক্র', '6': 'শনি',
};

function getDayLabel(dateStr: string) {
  try {
    const d = new Date(dateStr);
    return DAYS_BN[String(d.getDay())] || dateStr.slice(5);
  } catch {
    return dateStr.slice(5);
  }
}

export default function ProgressTracking() {
  const [data, setData] = useState<ProgressData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const fetch = async () => {
      setLoading(true);
      try {
        const resp = await apiClient.get('/api/progress');
        setData(resp.data);
      } catch (err: any) {
        setError(err.response?.data?.error || 'ডেটা লোড করা যায়নি।');
      } finally {
        setLoading(false);
      }
    };
    fetch();
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64 text-gray-400 gap-2">
        <Loader2 size={24} className="animate-spin" /> লোড হচ্ছে…
      </div>
    );
  }

  if (error) {
    return (
      <div className="max-w-xl mx-auto py-8 px-4">
        <div className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 text-sm text-red-700">{error}</div>
      </div>
    );
  }

  if (!data) return null;

  const { vocabulary: vocab, quiz, streak_days, weekly_activity, accuracy_trend } = data;

  // Build 7-day heatmap
  const today = new Date();
  const last7 = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(today);
    d.setDate(today.getDate() - (6 - i));
    const iso = d.toISOString().slice(0, 10);
    const entry = weekly_activity.find(w => w.day === iso);
    return { iso, label: getDayLabel(iso), sessions: entry?.sessions || 0 };
  });

  const maxSessions = Math.max(...last7.map(d => d.sessions), 1);

  return (
    <div className="max-w-2xl mx-auto py-8 px-4 space-y-5">
      {/* Header */}
      <div className="bg-gradient-to-r from-violet-600 to-purple-600 rounded-2xl px-6 py-5 flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center">
          <BarChart2 size={22} className="text-white" />
        </div>
        <div>
          <h1 className="text-lg font-bold text-white">অগ্রগতি ট্র্যাকিং</h1>
          <p className="text-xs text-violet-100">Progress Tracking · Your learning journey</p>
        </div>
      </div>

      {/* Stat cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatCard
          icon={Flame}
          label="দিনের ধারা"
          value={`${streak_days}দ`}
          sub={streak_days > 0 ? 'চালিয়ে যান!' : 'আজ শুরু করুন'}
          color="bg-orange-500"
        />
        <StatCard
          icon={BookOpen}
          label="শব্দ শিখেছেন"
          value={vocab.studied}
          sub={`${vocab.total} মোট`}
          color="bg-teal-500"
        />
        <StatCard
          icon={Trophy}
          label="আয়ত্ত শব্দ"
          value={vocab.mastered}
          sub={`${vocab.pct_mastered}%`}
          color="bg-amber-500"
        />
        <StatCard
          icon={Target}
          label="কুইজ গড়"
          value={`${quiz.avg_score}%`}
          sub={`${quiz.attempts} পরীক্ষা`}
          color="bg-indigo-500"
        />
      </div>

      {/* Vocabulary progress */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5">
        <h2 className="text-sm font-semibold text-gray-700 mb-4 flex items-center gap-2">
          <BookOpen size={15} className="text-teal-500" /> শব্দভাণ্ডার অগ্রগতি
        </h2>
        <div className="space-y-3">
          <div>
            <div className="flex justify-between text-xs text-gray-500 mb-1">
              <span>শিখেছেন</span>
              <span>{vocab.studied} / {vocab.total} ({vocab.pct_studied}%)</span>
            </div>
            <ProgressBar pct={vocab.pct_studied} color="bg-teal-500" />
          </div>
          <div>
            <div className="flex justify-between text-xs text-gray-500 mb-1">
              <span>আয়ত্ত (≥80% নির্ভুলতা)</span>
              <span>{vocab.mastered} / {vocab.total} ({vocab.pct_mastered}%)</span>
            </div>
            <ProgressBar pct={vocab.pct_mastered} color="bg-amber-400" />
          </div>
        </div>
      </div>

      {/* 7-day activity */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5">
        <h2 className="text-sm font-semibold text-gray-700 mb-4 flex items-center gap-2">
          <Calendar size={15} className="text-violet-500" /> সাপ্তাহিক কার্যকলাপ
        </h2>
        <div className="flex items-end gap-2 h-20">
          {last7.map(d => (
            <div key={d.iso} className="flex-1 flex flex-col items-center gap-1">
              <div
                className={`w-full rounded-md transition-all duration-500 ${d.sessions > 0 ? 'bg-violet-400' : 'bg-gray-100'}`}
                style={{ height: `${(d.sessions / maxSessions) * 64 + (d.sessions > 0 ? 8 : 0)}px` }}
              />
              <span className="text-[10px] text-gray-400">{d.label}</span>
            </div>
          ))}
        </div>
        {weekly_activity.length === 0 && (
          <p className="text-xs text-gray-400 text-center mt-2">এখনো কোনো কার্যকলাপ নেই।</p>
        )}
      </div>

      {/* Accuracy trend */}
      {accuracy_trend.length > 0 && (
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5">
          <h2 className="text-sm font-semibold text-gray-700 mb-4 flex items-center gap-2">
            <TrendingUp size={15} className="text-green-500" /> ফ্ল্যাশকার্ড নির্ভুলতা (সাম্প্রতিক)
          </h2>
          <div className="space-y-2">
            {accuracy_trend.map((t, i) => (
              <div key={i}>
                <div className="flex justify-between text-xs text-gray-500 mb-0.5">
                  <span>{t.week}</span>
                  <span>{t.accuracy}% ({t.reviews} রিভিউ)</span>
                </div>
                <ProgressBar pct={t.accuracy} color="bg-green-500" />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Quiz history */}
      {quiz.recent.length > 0 && (
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5">
          <h2 className="text-sm font-semibold text-gray-700 mb-3 flex items-center gap-2">
            <Trophy size={15} className="text-amber-500" /> সাম্প্রতিক কুইজ
          </h2>
          <div className="space-y-2">
            {quiz.recent.map((q, i) => {
              const bg = q.pct >= 80 ? 'bg-green-50 border-green-200' : q.pct >= 60 ? 'bg-amber-50 border-amber-200' : 'bg-red-50 border-red-200';
              const text = q.pct >= 80 ? 'text-green-700' : q.pct >= 60 ? 'text-amber-700' : 'text-red-600';
              return (
                <div key={i} className={`flex items-center justify-between px-3 py-2 rounded-xl border text-sm ${bg}`}>
                  <div>
                    <span className="font-medium text-gray-700">{q.topic}</span>
                    <span className="text-xs text-gray-400 ml-2">{q.created_at?.slice(0, 10)}</span>
                  </div>
                  <span className={`font-bold ${text}`}>{q.pct}%</span>
                </div>
              );
            })}
          </div>

          {/* Topic breakdown */}
          {quiz.by_topic.length > 0 && (
            <div className="mt-4 pt-4 border-t border-gray-100">
              <div className="text-xs font-medium text-gray-400 mb-2 uppercase tracking-wide">বিষয় অনুযায়ী</div>
              <div className="space-y-1.5">
                {quiz.by_topic.map((t, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <span className="text-xs text-gray-600 w-24 truncate">{t.topic}</span>
                    <div className="flex-1 h-1.5 bg-gray-100 rounded-full overflow-hidden">
                      <div className="h-full bg-indigo-400 rounded-full" style={{ width: `${t.avg_pct}%` }} />
                    </div>
                    <span className="text-xs text-gray-500 w-10 text-right">{t.avg_pct}%</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {quiz.recent.length === 0 && vocab.studied === 0 && (
        <div className="text-center py-8 text-gray-400">
          <BarChart2 size={40} className="mx-auto mb-3 opacity-30" />
          <p className="text-sm">এখনো কোনো ডেটা নেই।</p>
          <p className="text-xs mt-1">কুইজ বা ফ্ল্যাশকার্ড অনুশীলন শুরু করুন।</p>
        </div>
      )}
    </div>
  );
}
