import { useState, FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth, UserGoal } from '@/context/AuthContext';
import {
  User, Mail, Lock, Loader2, AlertCircle,
  GraduationCap, Briefcase, Sparkles,
} from 'lucide-react';
import AuthLayout from '@/components/layouts/AuthLayout';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';

const GOALS: { key: UserGoal; label: string; sub: string; icon: React.ComponentType<any> }[] = [
  { key: 'student', label: 'শিক্ষার্থী', sub: 'স্কুল/কলেজ ব্যাকরণ', icon: GraduationCap },
  { key: 'job', label: 'চাকরি প্রার্থী', sub: 'বিসিএস ও নিয়োগ পরীক্ষা', icon: Briefcase },
  { key: 'general', label: 'সাধারণ শিক্ষার্থী', sub: 'শুদ্ধ বাংলা চর্চা', icon: Sparkles },
];

const CLASSES = ['৩য়', '৪র্থ', '৫ম', '৬ষ্ঠ', '৭ম', '৮ম', '৯ম', '১০ম', '১১শ', '১২শ'];

const BULLETS = ['নিজের লক্ষ্য বেছে নিন', 'শিক্ষার্থী, চাকরি প্রার্থী, বা সাধারণ', 'সম্পূর্ণ বিনামূল্যে শুরু করুন'];

export default function SignupPage() {
  const { register } = useAuth();
  const navigate = useNavigate();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [goal, setGoal] = useState<UserGoal | ''>('');
  const [klass, setKlass] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (!name.trim() || !email.trim() || !password) {
      setError('নাম, ইমেইল ও পাসওয়ার্ড পূরণ করুন।');
      return;
    }
    if (password.length < 6) {
      setError('পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।');
      return;
    }
    if (password !== confirmPassword) {
      setError('পাসওয়ার্ড দুটি মিলছে না।');
      return;
    }
    if (!goal) {
      setError('আপনার লক্ষ্য নির্বাচন করুন।');
      return;
    }
    if (goal === 'student' && !klass) {
      setError('আপনার শ্রেণি নির্বাচন করুন।');
      return;
    }
    setLoading(true);
    try {
      await register({ name, email, password, goal, klass: klass || undefined });
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'নিবন্ধন ব্যর্থ হয়েছে।');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout tagline="আজই আপনার বাংলা শেখার যাত্রা শুরু করুন" bullets={BULLETS}>
      <div className="text-center mb-8">
        <h1 className="text-2xl font-bold text-ink-900">অ্যাকাউন্ট তৈরি করুন</h1>
        <p className="text-sm text-ink-500 mt-1">শুদ্ধ বাংলা শেখা শুরু করুন</p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5">
        {error && (
          <div className="flex items-start gap-2 bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg px-3 py-2.5">
            <AlertCircle size={16} className="mt-0.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <Input
          label="নাম"
          icon={User}
          type="text"
          value={name}
          onChange={e => setName(e.target.value)}
          placeholder="আপনার নাম"
        />

        <Input
          label="ইমেইল"
          icon={Mail}
          type="email"
          value={email}
          onChange={e => setEmail(e.target.value)}
          placeholder="you@example.com"
          autoComplete="email"
        />

        <Input
          label="পাসওয়ার্ড"
          icon={Lock}
          type="password"
          value={password}
          onChange={e => setPassword(e.target.value)}
          placeholder="কমপক্ষে ৬ অক্ষর"
          autoComplete="new-password"
        />

        <Input
          label="পাসওয়ার্ড নিশ্চিত করুন"
          icon={Lock}
          type="password"
          value={confirmPassword}
          onChange={e => setConfirmPassword(e.target.value)}
          placeholder="আবার পাসওয়ার্ড লিখুন"
          autoComplete="new-password"
        />

        {/* Goal selection */}
        <div>
          <label className="text-sm font-medium text-ink-700 mb-1.5 block">আপনার লক্ষ্য</label>
          <div className="grid grid-cols-1 gap-2">
            {GOALS.map(g => {
              const Icon = g.icon;
              const active = goal === g.key;
              return (
                <button
                  type="button"
                  key={g.key}
                  onClick={() => setGoal(g.key)}
                  className={`flex items-center gap-3 px-3 py-2.5 rounded-lg border text-left transition-all ${
                    active
                      ? 'border-bengal-400 bg-bengal-50 ring-2 ring-bengal-100'
                      : 'border-ink-200 hover:border-ink-300'
                  }`}
                >
                  <div className={`w-9 h-9 rounded-lg flex items-center justify-center ${active ? 'bg-bengal-600 text-white' : 'bg-ink-100 text-ink-500'}`}>
                    <Icon size={18} />
                  </div>
                  <div>
                    <div className="text-sm font-semibold text-ink-800">{g.label}</div>
                    <div className="text-xs text-ink-500">{g.sub}</div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Class selection — students only */}
        {goal === 'student' && (
          <div>
            <label className="text-sm font-medium text-ink-700 mb-1.5 block">শ্রেণি</label>
            <div className="flex flex-wrap gap-2">
              {CLASSES.map(c => (
                <button
                  type="button"
                  key={c}
                  onClick={() => setKlass(c)}
                  className={`px-3 py-1.5 rounded-lg text-sm border transition-all ${
                    klass === c
                      ? 'border-bengal-400 bg-bengal-600 text-white'
                      : 'border-ink-200 text-ink-600 hover:border-ink-300'
                  }`}
                >
                  {c}
                </button>
              ))}
            </div>
          </div>
        )}

        <Button type="submit" size="lg" disabled={loading} className="w-full gap-2">
          {loading ? <Loader2 size={18} className="animate-spin" /> : null}
          অ্যাকাউন্ট তৈরি করুন
        </Button>
      </form>

      <p className="text-sm text-ink-500 text-center mt-6">
        ইতিমধ্যে অ্যাকাউন্ট আছে?{' '}
        <Link to="/login" className="text-bengal-600 font-semibold hover:underline">
          লগইন করুন
        </Link>
      </p>
    </AuthLayout>
  );
}
