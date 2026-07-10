import { useState } from 'react';
import { PenLine, CheckCircle, XCircle, Loader2, Lightbulb, WifiOff } from 'lucide-react';
import apiClient from '@/lib/apiClient';

interface Error {
  type: string;
  detail: string;
  suggestion: string;
}

interface CheckResult {
  is_correct: boolean;
  score: number;
  corrected: string;
  errors: Error[];
  praise: string;
  tip: string;
}

const PROMPTS = [
  'আমি প্রতিদিন বাংলা পড়ি।',
  'সে বাজারে গেছে।',
  'আমাদের দেশ সুন্দর।',
  'ছেলেটি মাঠে খেলছে।',
  'বইটি টেবিলের উপর আছে।',
];

const STARTERS = [
  'আমি…',
  'সে…',
  'আমরা…',
  'তুমি…',
  'তারা…',
];

// AI অনুপলব্ধ হলে সাধারণ নিয়ম দিয়ে বাক্যটি যাচাই করে (সীমিত, কিন্তু অফলাইনেও কাজ করে)
function offlineCheck(text: string): CheckResult {
  const errors: Error[] = [];
  if (!/[।!?]$/.test(text)) {
    errors.push({
      type: 'যতিচিহ্ন',
      detail: 'বাক্যের শেষে দাঁড়ি (।) বা যতিচিহ্ন নেই।',
      suggestion: `${text}।`,
    });
  }
  if (/\s{2,}/.test(text)) {
    errors.push({ type: 'ফাঁকা স্থান', detail: 'একাধিক ফাঁকা স্থান পাওয়া গেছে।', suggestion: text.replace(/\s{2,}/g, ' ') });
  }
  if (text.split(/\s+/).filter(Boolean).length < 2) {
    errors.push({ type: 'বাক্য গঠন', detail: 'একটি সম্পূর্ণ বাক্যে সাধারণত একাধিক শব্দ থাকে।', suggestion: '' });
  }

  const score = Math.max(40, 100 - errors.length * 20);
  return {
    is_correct: errors.length === 0,
    score,
    corrected: errors.length === 0 ? text : text.replace(/\s{2,}/g, ' ').replace(/([।!?])?$/, (m) => m || '।'),
    errors,
    praise: errors.length === 0 ? 'বেশ ভালো লিখেছেন!' : 'ভালো চেষ্টা — আরেকটু ঠিক করা যাক।',
    tip: 'অফলাইন মোডে শুধু যতিচিহ্ন ও গঠনের মৌলিক পরীক্ষা করা হয়েছে। AI সংযুক্ত থাকলে আরও বিস্তারিত ব্যাখ্যা পাবেন।',
  };
}

export default function SentenceBuilder() {
  const [sentence, setSentence] = useState('');
  const [result, setResult] = useState<CheckResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [offline, setOffline] = useState(false);
  const [history, setHistory] = useState<Array<{ sentence: string; result: CheckResult }>>([]);

  const checkSentence = async () => {
    const text = sentence.trim();
    if (!text) return;
    setLoading(true);
    setResult(null);
    setOffline(false);

    try {
      const resp = await apiClient.post('/api/sentence-check', { sentence: text });
      const res: CheckResult = resp.data;
      setResult(res);
      setHistory(prev => [{ sentence: text, result: res }, ...prev.slice(0, 4)]);
    } catch {
      // ব্যাকএন্ড/AI অনুপলব্ধ — অফলাইন নিয়মভিত্তিক পরীক্ষা দেখাই
      const res = offlineCheck(text);
      setOffline(true);
      setResult(res);
      setHistory(prev => [{ sentence: text, result: res }, ...prev.slice(0, 4)]);
    } finally {
      setLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      checkSentence();
    }
  };

  const scoreColor = (score: number) =>
    score >= 80 ? 'text-green-600' : score >= 60 ? 'text-amber-600' : 'text-red-500';

  const scoreBg = (score: number) =>
    score >= 80 ? 'bg-green-50 border-green-200' : score >= 60 ? 'bg-amber-50 border-amber-200' : 'bg-red-50 border-red-200';

  return (
    <div className="max-w-2xl mx-auto py-8 px-4 space-y-5">
      {/* Header */}
      <div className="bg-gradient-to-r from-rose-500 to-orange-500 rounded-2xl px-6 py-5 flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center">
          <PenLine size={22} className="text-white" />
        </div>
        <div>
          <h1 className="text-lg font-bold text-white">বাক্য নির্মাণ</h1>
          <p className="text-xs text-rose-100">AI দিয়ে ব্যাকরণ পরীক্ষা</p>
        </div>
      </div>

      {/* Input area */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5">
        <label className="block text-sm font-medium text-gray-700 mb-2">
          বাংলায় একটি বাক্য লিখুন
        </label>
        <textarea
          value={sentence}
          onChange={e => setSentence(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="এখানে আপনার বাক্য লিখুন…"
          rows={3}
          className="w-full resize-none rounded-xl border border-gray-200 px-4 py-3 text-sm text-gray-800 placeholder:text-gray-400 focus:outline-none focus:border-rose-400 focus:ring-1 focus:ring-rose-200 transition-colors"
        />

        {/* Quick starters */}
        <div className="flex flex-wrap gap-1.5 mt-2 mb-3">
          {STARTERS.map(s => (
            <button
              key={s}
              onClick={() => setSentence(prev => s.replace('…', ' ') + (prev.startsWith(s.replace('…', '').trim()) ? prev.slice(s.replace('…', '').length) : ''))}
              className="px-2.5 py-1 text-xs border border-rose-200 text-rose-600 rounded-full hover:bg-rose-50 transition-colors"
            >
              {s}
            </button>
          ))}
        </div>

        <button
          onClick={checkSentence}
          disabled={loading || !sentence.trim()}
          className="w-full py-2.5 bg-rose-500 hover:bg-rose-600 disabled:bg-gray-200 disabled:text-gray-400 text-white font-semibold rounded-xl transition-colors flex items-center justify-center gap-2"
        >
          {loading ? (
            <><Loader2 size={16} className="animate-spin" /> বিশ্লেষণ হচ্ছে…</>
          ) : (
            <><CheckCircle size={16} /> ব্যাকরণ পরীক্ষা করুন</>
          )}
        </button>

        {/* Example prompts */}
        <div className="mt-3">
          <p className="text-xs text-gray-400 mb-1.5">উদাহরণ বাক্য:</p>
          <div className="flex flex-wrap gap-1.5">
            {PROMPTS.map(p => (
              <button
                key={p}
                onClick={() => { setSentence(p); setResult(null); }}
                className="px-2.5 py-1 text-xs bg-gray-50 border border-gray-200 text-gray-600 rounded-full hover:bg-gray-100 transition-colors"
              >
                {p}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Result */}
      {result && (
        <div className={`bg-white rounded-2xl shadow-sm border overflow-hidden ${scoreBg(result.score)}`}>
          {/* Score header */}
          <div className={`px-5 py-4 flex items-center justify-between border-b ${scoreBg(result.score)}`}>
            <div className="flex items-center gap-2">
              {result.is_correct
                ? <CheckCircle size={20} className="text-green-500" />
                : <XCircle size={20} className="text-red-400" />}
              <span className="font-semibold text-gray-800">
                {result.is_correct ? 'বাক্যটি সঠিক!' : 'কিছু ভুল আছে'}
              </span>
              {offline && (
                <span title="অফলাইন মোড" className="flex items-center gap-1 text-[10px] bg-gray-100 text-gray-500 px-1.5 py-0.5 rounded-full">
                  <WifiOff size={10} /> অফলাইন
                </span>
              )}
            </div>
            <span className={`text-2xl font-bold ${scoreColor(result.score)}`}>{result.score}/100</span>
          </div>

          <div className="p-5 space-y-4">
            {/* Praise */}
            <p className="text-sm text-gray-700 italic">"{result.praise}"</p>

            {/* Corrected sentence */}
            {result.corrected && result.corrected !== sentence.trim() && (
              <div className="p-3 bg-green-50 border border-green-200 rounded-xl">
                <div className="text-xs font-medium text-green-700 mb-1">সংশোধিত বাক্য:</div>
                <div className="text-sm font-semibold text-green-800">{result.corrected}</div>
              </div>
            )}

            {/* Errors */}
            {result.errors.length > 0 && (
              <div className="space-y-2">
                <div className="text-xs font-medium text-gray-500 uppercase tracking-wide">ত্রুটি</div>
                {result.errors.map((err, i) => (
                  <div key={i} className="p-3 bg-red-50 border border-red-200 rounded-xl text-sm">
                    <div className="font-medium text-red-700">{err.type}</div>
                    <div className="text-gray-700 mt-0.5">{err.detail}</div>
                    {err.suggestion && (
                      <div className="text-green-700 mt-0.5">💡 {err.suggestion}</div>
                    )}
                  </div>
                ))}
              </div>
            )}

            {/* Grammar tip */}
            {result.tip && (
              <div className="flex gap-2 p-3 bg-amber-50 border border-amber-200 rounded-xl text-sm text-amber-800">
                <Lightbulb size={16} className="text-amber-500 flex-shrink-0 mt-0.5" />
                <span>{result.tip}</span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* History */}
      {history.length > 1 && (
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5">
          <h2 className="text-sm font-medium text-gray-700 mb-3">আগের অনুশীলন</h2>
          <div className="space-y-2">
            {history.slice(1).map((h, i) => (
              <button
                key={i}
                onClick={() => { setSentence(h.sentence); setResult(h.result); }}
                className="w-full text-left flex items-center justify-between px-3 py-2 rounded-lg hover:bg-gray-50 transition-colors"
              >
                <span className="text-sm text-gray-700 truncate">{h.sentence}</span>
                <span className={`text-xs font-semibold ml-2 flex-shrink-0 ${scoreColor(h.result.score)}`}>
                  {h.result.score}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
