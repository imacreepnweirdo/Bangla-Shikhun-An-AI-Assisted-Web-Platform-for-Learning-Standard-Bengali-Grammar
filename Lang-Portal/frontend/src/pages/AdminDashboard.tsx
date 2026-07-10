import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { getLessonById } from '@/data/curriculum';
import {
  Users, UserCheck, BookOpenCheck, Trophy, LogOut, ShieldCheck,
  GraduationCap, Briefcase, Sparkles, Activity, FileText,
} from 'lucide-react';

interface StoredUserLite {
  id: string;
  name: string;
  email: string;
  role: string;
  goal?: string;
  klass?: string;
  joinedAt: string;
  lastActive: string;
}

interface HistoryEntry {
  lessonId: number;
  date: string;
  score: number;
  total: number;
  xp: number;
}

const GOAL_LABEL: Record<string, { label: string; icon: React.ComponentType<any>; color: string }> = {
  student: { label: 'শিক্ষার্থী', icon: GraduationCap, color: 'text-blue-600 bg-blue-50' },
  job: { label: 'চাকরি প্রার্থী', icon: Briefcase, color: 'text-orange-600 bg-orange-50' },
  general: { label: 'সাধারণ', icon: Sparkles, color: 'text-purple-600 bg-purple-50' },
};

function readUsers(): StoredUserLite[] {
  try {
    return JSON.parse(localStorage.getItem('banglaUsers') || '[]');
  } catch {
    return [];
  }
}

function readHistory(): HistoryEntry[] {
  try {
    return JSON.parse(localStorage.getItem('lessonHistory') || '[]');
  } catch {
    return [];
  }
}

function formatDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString('bn-BD', { day: 'numeric', month: 'short', year: 'numeric' });
  } catch {
    return iso.split('T')[0];
  }
}

function StatCard({ icon: Icon, label, value, accent }: {
  icon: React.ComponentType<any>; label: string; value: string | number; accent: string;
}) {
  return (
    <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm text-gray-500">{label}</p>
          <p className="text-3xl font-black text-gray-900 mt-1">{value}</p>
        </div>
        <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${accent}`}>
          <Icon size={24} />
        </div>
      </div>
    </div>
  );
}

export default function AdminDashboard() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const users = useMemo(() => readUsers().filter(u => u.role === 'user'), []);
  const history = useMemo(() => readHistory(), []);

  const today = new Date().toISOString().split('T')[0];
  const activeToday = users.filter(u => (u.lastActive || '').startsWith(today)).length;
  const totalXP = parseInt(localStorage.getItem('totalXP') || '0', 10);
  const lessonsDone = history.length;

  const goalCounts = useMemo(() => {
    const c: Record<string, number> = { student: 0, job: 0, general: 0 };
    users.forEach(u => { if (u.goal && c[u.goal] !== undefined) c[u.goal]++; });
    return c;
  }, [users]);

  const recentActivity = useMemo(
    () => [...history].sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 8),
    [history]
  );

  const handleLogout = async () => {
    await logout();
    navigate('/admin', { replace: true });
  };

  const maxGoal = Math.max(1, ...Object.values(goalCounts));

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Top bar */}
      <header className="bg-slate-900 text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-lg bg-bengal-600 flex items-center justify-center">
              <ShieldCheck size={18} />
            </div>
            <div>
              <h1 className="font-bold leading-tight">প্রশাসক ড্যাশবোর্ড</h1>
              <p className="text-[11px] text-slate-400 leading-tight">বাংলা শিখুন</p>
            </div>
          </div>
          <div className="flex items-center gap-4">
            <button
              onClick={() => navigate('/admin/review')}
              className="flex items-center gap-1.5 text-sm bg-bengal-600 hover:bg-bengal-700 px-3 py-1.5 rounded-lg transition-colors"
            >
              <FileText size={15} /> রিভিউ
            </button>
            <span className="text-sm text-slate-300 hidden sm:block">{user?.name}</span>
            <button
              onClick={handleLogout}
              className="flex items-center gap-1.5 text-sm bg-slate-800 hover:bg-slate-700 px-3 py-1.5 rounded-lg transition-colors"
            >
              <LogOut size={15} /> লগ-আউট
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        {/* Stats */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard icon={Users} label="মোট ব্যবহারকারী" value={users.length} accent="bg-bengal-50 text-bengal-600" />
          <StatCard icon={UserCheck} label="আজ সক্রিয়" value={activeToday} accent="bg-green-50 text-green-600" />
          <StatCard icon={BookOpenCheck} label="সম্পন্ন পাঠ" value={lessonsDone} accent="bg-blue-50 text-blue-600" />
          <StatCard icon={Trophy} label="মোট XP" value={totalXP} accent="bg-amber-50 text-amber-600" />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* User table */}
          <div className="lg:col-span-2 bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b border-gray-100 flex items-center gap-2">
              <Users size={18} className="text-gray-400" />
              <h2 className="font-bold text-gray-900">ব্যবহারকারী তালিকা</h2>
            </div>
            {users.length === 0 ? (
              <div className="px-6 py-12 text-center text-gray-400 text-sm">
                এখনো কোনো ব্যবহারকারী নিবন্ধন করেননি।
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-gray-500 border-b border-gray-50">
                      <th className="px-6 py-3 font-medium">নাম</th>
                      <th className="px-6 py-3 font-medium">লক্ষ্য</th>
                      <th className="px-6 py-3 font-medium">যোগদান</th>
                      <th className="px-6 py-3 font-medium">সর্বশেষ সক্রিয়</th>
                    </tr>
                  </thead>
                  <tbody>
                    {users.map(u => {
                      const g = u.goal ? GOAL_LABEL[u.goal] : undefined;
                      const Icon = g?.icon;
                      return (
                        <tr key={u.id} className="border-b border-gray-50 last:border-0 hover:bg-gray-50/60">
                          <td className="px-6 py-3">
                            <div className="font-semibold text-gray-800">{u.name}</div>
                            <div className="text-xs text-gray-400">{u.email}</div>
                          </td>
                          <td className="px-6 py-3">
                            {g && Icon ? (
                              <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium ${g.color}`}>
                                <Icon size={12} /> {g.label}{u.klass ? ` · ${u.klass}` : ''}
                              </span>
                            ) : (
                              <span className="text-gray-400 text-xs">—</span>
                            )}
                          </td>
                          <td className="px-6 py-3 text-gray-500">{formatDate(u.joinedAt)}</td>
                          <td className="px-6 py-3 text-gray-500">{formatDate(u.lastActive)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Side column */}
          <div className="space-y-6">
            {/* Goal distribution */}
            <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
              <h2 className="font-bold text-gray-900 mb-4">লক্ষ্য অনুযায়ী বিভাজন</h2>
              <div className="space-y-3">
                {Object.entries(goalCounts).map(([key, count]) => {
                  const g = GOAL_LABEL[key];
                  const Icon = g.icon;
                  return (
                    <div key={key}>
                      <div className="flex items-center justify-between text-sm mb-1">
                        <span className="flex items-center gap-1.5 text-gray-600">
                          <Icon size={14} /> {g.label}
                        </span>
                        <span className="font-semibold text-gray-800">{count}</span>
                      </div>
                      <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-bengal-500 rounded-full transition-all"
                          style={{ width: `${(count / maxGoal) * 100}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Recent activity */}
            <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
              <h2 className="font-bold text-gray-900 mb-4 flex items-center gap-2">
                <Activity size={18} className="text-gray-400" /> সাম্প্রতিক কার্যকলাপ
              </h2>
              {recentActivity.length === 0 ? (
                <p className="text-sm text-gray-400">কোনো কার্যকলাপ নেই।</p>
              ) : (
                <ul className="space-y-3">
                  {recentActivity.map((h, i) => {
                    const lesson = getLessonById(h.lessonId);
                    return (
                      <li key={i} className="flex items-start gap-3 text-sm">
                        <div className="w-8 h-8 rounded-lg bg-green-50 text-green-600 flex items-center justify-center shrink-0">
                          <BookOpenCheck size={15} />
                        </div>
                        <div className="min-w-0">
                          <p className="text-gray-800 font-medium truncate">
                            {lesson?.title || `পাঠ #${h.lessonId}`}
                          </p>
                          <p className="text-xs text-gray-400">
                            {h.score}/{h.total} · +{h.xp} XP · {formatDate(h.date)}
                          </p>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
