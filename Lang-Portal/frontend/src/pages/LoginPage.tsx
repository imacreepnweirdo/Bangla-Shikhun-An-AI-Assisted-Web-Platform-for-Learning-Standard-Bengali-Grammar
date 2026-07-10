import { useState, FormEvent } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { Mail, Lock, Loader2, AlertCircle } from 'lucide-react';
import AuthLayout from '@/components/layouts/AuthLayout';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';

const BULLETS = [
  '৩০+ ব্যাকরণ পাঠ',
  'SSC/HSC/BCS উপযোগী',
  'AI দ্বারা রিয়েল-টাইম ভুল সংশোধন',
];

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from || '/dashboard';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (!email.trim() || !password) {
      setError('ইমেইল ও পাসওয়ার্ড দুটোই দিন।');
      return;
    }
    setLoading(true);
    try {
      await login(email, password);
      navigate(from, { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'লগইন ব্যর্থ হয়েছে।');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout tagline="শুদ্ধ বাংলা লেখার সবচেয়ে সহজ পথ" bullets={BULLETS}>
      <div className="text-center mb-8">
        <h1 className="text-2xl font-bold text-ink-900">স্বাগতম</h1>
        <p className="text-sm text-ink-500 mt-1">আপনার অ্যাকাউন্টে লগইন করুন</p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5">
        {error && (
          <div className="flex items-start gap-2 bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg px-3 py-2.5">
            <AlertCircle size={16} className="mt-0.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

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
          placeholder="••••••••"
          autoComplete="current-password"
        />

        <Button type="submit" size="lg" disabled={loading} className="w-full gap-2">
          {loading ? <Loader2 size={18} className="animate-spin" /> : null}
          লগইন করুন
        </Button>
      </form>

      <p className="text-sm text-ink-500 text-center mt-6">
        অ্যাকাউন্ট নেই?{' '}
        <Link to="/signup" className="text-bengal-600 font-semibold hover:underline">
          সাইন-আপ করুন
        </Link>
      </p>
    </AuthLayout>
  );
}
