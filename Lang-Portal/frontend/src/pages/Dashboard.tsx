import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import Banner from '@/components/Banner';
import { Card, CardContent, CardHeader } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import {
  XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, BarChart, Bar,
} from 'recharts';
import { CURRICULUM, TOTAL_LESSONS, getLessonById } from '@/data/curriculum';
import { Flame, Zap, BookOpen, Trophy, ArrowRight, Star, Loader2 } from 'lucide-react';
import { getProgress, LessonHistoryEntry } from '@/lib/progressSource';

// ── Types ───────────────────────────────────────────────────────────────────
interface HistoryEntry extends LessonHistoryEntry {}

// ── Last 7-day activity data ─────────────────────────────────────────────────
function getLast7Days(history: HistoryEntry[]) {
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(Date.now() - (6 - i) * 86400000).toISOString().split('T')[0];
    const label = new Date(d).toLocaleDateString('en-US', { weekday: 'short' });
    const count = history.filter(h => h.date.startsWith(d)).length;
    return { day: label, lessons: count };
  });
}

// ── Unit accent colors (must match curriculum.ts) ────────────────────────────
const UNIT_COLORS = ['#1CB0F6', '#FF9600', '#58CC02', '#CE82FF'];

// ── Component ────────────────────────────────────────────────────────────────
export default function Dashboard() {
  const navigate = useNavigate();
  const { user } = useAuth();

  const [doneLessons, setDoneLessons] = useState<number[]>([]);
  const [totalXP, setTotalXP]         = useState(0);
  const [streak, setStreak]           = useState(0);
  const [history, setHistory]         = useState<HistoryEntry[]>([]);
  const [chartData, setChartData]     = useState<{ day: string; lessons: number }[]>([]);
  const [loading, setLoading]         = useState(true);
  const [error, setError]             = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);

    getProgress()
      .then((payload) => {
        if (cancelled) return;
        const lessonHistory = payload.lessonHistory ?? [];
        const done = payload.doneLessons ?? [];

        setDoneLessons(done);
        setTotalXP(payload.total_xp ?? 0);
        setStreak(payload.current_streak ?? 0);
        setHistory(lessonHistory);
        setChartData(getLast7Days(lessonHistory));
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err?.message || 'ডেটা লোড করা যায়নি।');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  // ── Derived values ───────────────────────────────────────────────────────
  const allLessonIds = CURRICULUM
    .flatMap(u => u.lessons.map(l => l.id))
    .sort((a, b) => a - b);

  const nextLessonId = allLessonIds.find(id => !doneLessons.includes(id)) ?? null;
  const nextLesson   = nextLessonId ? getLessonById(nextLessonId) : null;

  const lastEntry  = [...history].sort((a, b) => b.date.localeCompare(a.date))[0] ?? null;
  const lastLesson = lastEntry ? getLessonById(lastEntry.lessonId) : null;

  const currentUnit = nextLessonId
    ? (CURRICULUM.find(u => u.lessons.some(l => l.id === nextLessonId)) ?? CURRICULUM[0])
    : CURRICULUM[CURRICULUM.length - 1];

  const completedCount = doneLessons.length;
  const overallPct     = Math.round((completedCount / TOTAL_LESSONS) * 100);

  // XP levels: every 200 XP = 1 level
  const xpLevel   = Math.floor(totalXP / 200) + 1;
  const xpInLevel = totalXP % 200;

  const hasActivity = chartData.some(d => d.lessons > 0);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center px-4 py-10 text-gray-500">
        <Loader2 size={28} className="animate-spin mr-3" />
        <span className="text-lg font-medium">ড্যাশবোর্ড লোড হচ্ছে…</span>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center px-4 py-10">
        <div className="max-w-md w-full bg-white border border-red-200 rounded-3xl p-6 shadow-sm text-center">
          <p className="text-lg font-semibold text-red-700">লোড করতে সমস্যা হয়েছে</p>
          <p className="mt-2 text-sm text-red-500">{error}</p>
        </div>
      </div>
    );
  }

  return (
    <>
      <Banner isDashboard={true} />

      <div className="max-w-4xl mx-auto px-4 md:px-6 pb-10 space-y-5">

        {/* ── Greeting ───────────────────────────────────────────────────── */}
        {user && (
          <div className="pt-1">
            <h1 className="text-xl font-black text-gray-800">
              স্বাগতম, {user.name}! 👋
            </h1>
            <p className="text-sm text-gray-500">
              {user.trackName
                ? `${user.trackName} ট্র্যাক অনুযায়ী বাংলা অনুশীলন করুন।`
                : user.goal === 'job'
                ? 'আজ বিসিএস প্রস্তুতির জন্য কিছুটা সময় দিন।'
                : user.goal === 'student'
                ? `${user.klass ? user.klass + ' শ্রেণির ' : ''}বাংলা ব্যাকরণ চর্চা চালিয়ে যান।`
                : 'আজ শুদ্ধ বাংলা চর্চা চালিয়ে যান।'}
            </p>
          </div>
        )}

        {/* ── Continue Learning hero ─────────────────────────────────────── */}
        <div
          className="rounded-3xl p-6 text-white shadow-lg"
          style={{ background: `linear-gradient(135deg, ${currentUnit.color}cc, ${currentUnit.color})` }}
        >
          <p className="text-xs font-black uppercase tracking-widest opacity-75 mb-1">
            {nextLesson ? 'পরবর্তী পাঠ' : 'সব পাঠ সম্পন্ন! 🎉'}
          </p>
          <h2 className="text-2xl font-black mb-0.5">
            {nextLesson ? nextLesson.title : 'অভিনন্দন!'}
          </h2>
          {nextLesson && (
            <p className="text-sm opacity-75 mb-4">{nextLesson.titleEn}</p>
          )}

          <div className="flex items-center gap-4 mt-3">
            <button
              onClick={() => navigate(nextLessonId ? `/lessons/${nextLessonId}` : '/study_activities')}
              className="shrink-0 flex items-center gap-2 px-5 py-2.5 bg-white rounded-2xl font-black text-sm shadow-md hover:scale-105 active:scale-95 transition-all"
              style={{ color: currentUnit.color }}
            >
              {nextLesson ? 'শুরু করুন' : 'পাঠ দেখুন'} <ArrowRight size={15} />
            </button>

            <div className="flex-1 min-w-0">
              <div className="flex justify-between text-xs mb-1 opacity-80 font-semibold">
                <span>{completedCount} / {TOTAL_LESSONS} পাঠ</span>
                <span>{overallPct}%</span>
              </div>
              <div className="h-2 bg-white/30 rounded-full overflow-hidden">
                <div
                  className="h-2 bg-white rounded-full transition-all duration-700"
                  style={{ width: `${overallPct}%` }}
                />
              </div>
            </div>
          </div>
        </div>

        {/* ── Quick stats 4-grid ─────────────────────────────────────────── */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {[
            { icon: <Flame size={26} className="text-orange-500" />, value: streak,         label: 'দিনের ধারা' },
            { icon: <Zap   size={26} className="text-yellow-500" />, value: totalXP,        label: 'মোট XP'     },
            { icon: <BookOpen size={26} className="text-blue-500" />, value: completedCount, label: 'পাঠ সম্পন্ন' },
            { icon: <Trophy size={26} className="text-purple-500" />, value: xpLevel,       label: 'স্তর'        },
          ].map(({ icon, value, label }) => (
            <Card key={label}>
              <CardContent className="pt-5 pb-4">
                <div className="flex flex-col items-center gap-1 text-center">
                  {icon}
                  <p className="text-3xl font-black text-gray-900 leading-none mt-1">{value}</p>
                  <p className="text-xs text-gray-500 font-semibold">{label}</p>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* ── XP level progress bar ──────────────────────────────────────── */}
        <Card>
          <CardContent className="py-3">
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-1.5 shrink-0">
                <Star size={15} className="text-purple-500 fill-purple-500" />
                <span className="text-sm font-black text-gray-700">স্তর {xpLevel}</span>
              </div>
              <div className="flex-1">
                <div className="h-3 bg-gray-100 rounded-full overflow-hidden">
                  <div
                    className="h-3 bg-purple-400 rounded-full transition-all duration-700"
                    style={{ width: `${(xpInLevel / 200) * 100}%` }}
                  />
                </div>
              </div>
              <span className="text-xs text-gray-500 font-bold shrink-0">{xpInLevel} / 200 XP</span>
            </div>
          </CardContent>
        </Card>

        {/* ── Unit progress ──────────────────────────────────────────────── */}
        <Card>
          <CardHeader>
            <h2 className="text-lg font-black text-gray-900">ইউনিট অগ্রগতি</h2>
          </CardHeader>
          <CardContent className="space-y-5 pt-0">
            {CURRICULUM.map((unit, i) => {
              const unitIds  = unit.lessons.map(l => l.id);
              const unitDone = doneLessons.filter(id => unitIds.includes(id)).length;
              const unitTotal = unitIds.length;
              const pct = Math.round((unitDone / unitTotal) * 100);
              return (
                <div key={unit.id}>
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2">
                      <span className="text-xl">{unit.icon}</span>
                      <div>
                        <p className="text-sm font-bold text-gray-800 leading-tight">{unit.title}</p>
                        <p className="text-xs text-gray-400">{unit.titleEn}</p>
                      </div>
                    </div>
                    <span className="text-sm font-black tabular-nums" style={{ color: UNIT_COLORS[i] }}>
                      {unitDone}/{unitTotal}
                    </span>
                  </div>
                  <div className="h-2.5 bg-gray-100 rounded-full overflow-hidden">
                    <div
                      className="h-2.5 rounded-full transition-all duration-700"
                      style={{ width: `${pct}%`, background: UNIT_COLORS[i] }}
                    />
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>

        {/* ── Last completed lesson ──────────────────────────────────────── */}
        {lastLesson && lastEntry && (
          <Card>
            <CardHeader>
              <h2 className="text-lg font-black text-gray-900">সর্বশেষ সম্পন্ন পাঠ</h2>
            </CardHeader>
            <CardContent className="pt-0">
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-bold text-gray-900">{lastLesson.title}</p>
                  <p className="text-sm text-gray-500">{lastLesson.titleEn}</p>
                  <p className="text-xs text-gray-400 mt-1">
                    {new Date(lastEntry.date).toLocaleDateString('bn-BD', {
                      year: 'numeric', month: 'long', day: 'numeric',
                    })} &nbsp;·&nbsp; {lastEntry.score}/{lastEntry.total} সঠিক
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-2xl font-black text-yellow-500">+{lastEntry.xp}</p>
                  <p className="text-xs text-yellow-400 font-bold">XP</p>
                </div>
              </div>
            </CardContent>
          </Card>
        )}

        {/* ── 7-day activity chart ───────────────────────────────────────── */}
        {hasActivity && (
          <Card>
            <CardHeader>
              <h2 className="text-lg font-black text-gray-900">গত ৭ দিনের কার্যক্রম</h2>
            </CardHeader>
            <CardContent className="pt-0">
              <ResponsiveContainer width="100%" height={180}>
                <BarChart data={chartData} barSize={32}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" vertical={false} />
                  <XAxis dataKey="day" tick={{ fontSize: 12, fill: '#9ca3af' }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#9ca3af' }} axisLine={false} tickLine={false} />
                  <Tooltip
                    formatter={(v: number) => [`${v} পাঠ`, 'সম্পন্ন']}
                    contentStyle={{ borderRadius: 12, border: 'none', boxShadow: '0 4px 20px rgba(0,0,0,0.1)' }}
                  />
                  <Bar dataKey="lessons" fill="#1CB0F6" radius={[8, 8, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        )}

        {/* ── Empty state (no lessons done yet) ─────────────────────────── */}
        {completedCount === 0 && (
          <div className="text-center py-8 text-gray-400">
            <p className="text-4xl mb-3">📚</p>
            <p className="font-semibold text-gray-600">এখনও কোনো পাঠ সম্পন্ন হয়নি</p>
            <p className="text-sm mt-1">প্রথম পাঠ শুরু করুন এবং এখানে অগ্রগতি দেখুন!</p>
          </div>
        )}

        {/* ── Quick actions ──────────────────────────────────────────────── */}
        <div className="grid grid-cols-2 gap-3">
          <Link to="/study_activities">
            <Button className="w-full" size="lg">সব পাঠ দেখুন</Button>
          </Link>
          <Link to="/words">
            <Button variant="secondary" className="w-full" size="lg">শব্দভাণ্ডার</Button>
          </Link>
        </div>

      </div>
    </>
  );
}
