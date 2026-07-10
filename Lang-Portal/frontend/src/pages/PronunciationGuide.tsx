import { useState, useCallback, useEffect } from 'react';
import { Mic, Search, Volume2, Loader2, ChevronRight, WifiOff } from 'lucide-react';
import apiClient from '@/lib/apiClient';
import offlineWords from '@/data/bengali-words-dataset.json';

interface PhoneticPart {
  character: string;
  sound: string;
  note: string;
}

interface GuideResult {
  word: string;
  english: string;
  romanized: string;
  syllables: string[];
  phonetic_breakdown: PhoneticPart[];
  tips: string[];
  common_mistakes: string;
  example_sentence: string;
  example_translation: string;
  parts: Record<string, any>;
  error?: string;
}

interface WordOption {
  id: number;
  bangla: string;
  english: string;
}

// ব্যাকএন্ড/AI অনুপলব্ধ হলে বান্ডিল করা শব্দভাণ্ডার থেকে খোঁজে ও একটি সাধারণ গাইড দেখায়
const OFFLINE_WORD_OPTIONS: WordOption[] = (
  offlineWords as Array<{ id: number; bengali: string; english: string }>
).map((w) => ({ id: w.id, bangla: w.bengali, english: w.english }));

function searchOffline(q: string, limit: number): WordOption[] {
  const needle = q.trim().toLowerCase();
  const pool = needle
    ? OFFLINE_WORD_OPTIONS.filter((w) => w.bangla.includes(q.trim()) || w.english.toLowerCase().includes(needle))
    : OFFLINE_WORD_OPTIONS;
  return pool.slice(0, limit);
}

function buildOfflineGuide(word: WordOption): GuideResult {
  return {
    word: word.bangla,
    english: word.english,
    romanized: '',
    syllables: [],
    phonetic_breakdown: [],
    tips: ['ধীরে ধীরে শব্দটি উচ্চারণ করার অনুশীলন করুন।', 'স্থানীয় বক্তাদের উচ্চারণ মনোযোগ দিয়ে শুনুন।'],
    common_mistakes: '',
    example_sentence: '',
    example_translation: '',
    parts: {},
  };
}

export default function PronunciationGuide() {
  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [options, setOptions] = useState<WordOption[]>([]);
  const [randomWords, setRandomWords] = useState<WordOption[]>([]);
  const [selected, setSelected] = useState<WordOption | null>(null);
  const [guide, setGuide] = useState<GuideResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [offline, setOffline] = useState(false);

  // Load random words on mount so the page isn't blank
  useEffect(() => {
    apiClient.get('/api/pronunciation/search?limit=12')
      .then(r => setRandomWords(r.data.words || []))
      .catch(() => {
        setOffline(true);
        setRandomWords(searchOffline('', 12));
      });
  }, []);

  const searchWords = useCallback(async (q: string) => {
    setSearching(true);
    setOptions([]);
    try {
      const resp = await apiClient.get(`/api/pronunciation/search?q=${encodeURIComponent(q)}&limit=8`);
      setOptions(resp.data.words || []);
    } catch {
      setOffline(true);
      setOptions(searchOffline(q, 8));
    } finally {
      setSearching(false);
    }
  }, []);

  const handleSearch = () => {
    if (query.trim()) searchWords(query.trim());
  };

  const loadGuide = async (word: WordOption) => {
    setSelected(word);
    setOptions([]);
    setGuide(null);
    setLoading(true);

    if (offline) {
      setGuide(buildOfflineGuide(word));
      setLoading(false);
      return;
    }

    try {
      const resp = await apiClient.get(`/api/pronunciation/${word.id}`);
      setGuide(resp.data);
    } catch {
      // ব্যাকএন্ড পৌঁছানো যায়নি — সাধারণ অফলাইন গাইড দেখাই
      setOffline(true);
      setGuide(buildOfflineGuide(word));
    } finally {
      setLoading(false);
    }
  };

  // Speak using Web Speech API if available
  const speak = (text: string) => {
    if (!('speechSynthesis' in window)) return;
    const utt = new SpeechSynthesisUtterance(text);
    utt.lang = 'bn-BD';
    utt.rate = 0.8;
    window.speechSynthesis.speak(utt);
  };

  return (
    <div className="max-w-2xl mx-auto py-8 px-4 space-y-5">
      {/* Header */}
      <div className="bg-gradient-to-r from-sky-500 to-blue-600 rounded-2xl px-6 py-5 flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center">
          <Mic size={22} className="text-white" />
        </div>
        <div className="flex-1">
          <h1 className="text-lg font-bold text-white">উচ্চারণ গাইড</h1>
          <p className="text-xs text-sky-100">AI দিয়ে ধ্বনি বিশ্লেষণ</p>
        </div>
        {offline && (
          <span title="অফলাইন মোড" className="flex items-center gap-1 text-[10px] bg-white/20 text-white px-1.5 py-0.5 rounded-full">
            <WifiOff size={10} /> অফলাইন
          </span>
        )}
      </div>

      {/* Search */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5">
        <label className="block text-sm font-medium text-gray-700 mb-2">
          বাংলা বা ইংরেজিতে শব্দ খুঁজুন
        </label>
        <div className="flex gap-2">
          <input
            type="text"
            value={query}
            onChange={e => setQuery(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && handleSearch()}
            placeholder="যেমন: আম, water, ভালোবাসা…"
            className="flex-1 rounded-xl border border-gray-200 px-4 py-2.5 text-sm focus:outline-none focus:border-sky-400 focus:ring-1 focus:ring-sky-200 transition-colors"
          />
          <button
            onClick={handleSearch}
            disabled={searching || !query.trim()}
            className="px-4 py-2.5 bg-sky-500 hover:bg-sky-600 disabled:bg-gray-200 text-white rounded-xl transition-colors flex items-center gap-1.5"
          >
            {searching ? <Loader2 size={16} className="animate-spin" /> : <Search size={16} />}
            খুঁজুন
          </button>
        </div>

        {/* Search results */}
        {options.length > 0 && (
          <div className="mt-3 border border-gray-100 rounded-xl overflow-hidden divide-y divide-gray-50">
            {options.map(w => (
              <button
                key={w.id}
                onClick={() => loadGuide(w)}
                className="w-full text-left flex items-center justify-between px-4 py-2.5 hover:bg-sky-50 transition-colors"
              >
                <span className="text-sm">
                  <span className="font-semibold text-gray-800">{w.bangla}</span>
                  <span className="text-gray-400 ml-2">— {w.english}</span>
                </span>
                <ChevronRight size={14} className="text-gray-300" />
              </button>
            ))}
          </div>
        )}

        {options.length === 0 && !searching && query && (
          <p className="mt-3 text-sm text-gray-400 text-center">কোনো শব্দ পাওয়া যায়নি।</p>
        )}

        {/* Random word chips shown when no active search */}
        {!query && !selected && randomWords.length > 0 && (
          <div className="mt-4">
            <p className="text-xs text-gray-400 mb-2">বা এই শব্দগুলো চেষ্টা করুন:</p>
            <div className="flex flex-wrap gap-2">
              {randomWords.map(w => (
                <button
                  key={w.id}
                  onClick={() => loadGuide(w)}
                  className="px-3 py-1.5 text-xs bg-sky-50 border border-sky-200 text-sky-700 rounded-full hover:bg-sky-100 transition-colors"
                >
                  {w.bangla}
                  <span className="text-sky-400 ml-1">· {w.english}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Loading */}
      {loading && (
        <div className="flex items-center justify-center h-32 text-gray-400 gap-2">
          <Loader2 size={20} className="animate-spin" /> গাইড তৈরি হচ্ছে…
        </div>
      )}

      {/* Guide */}
      {guide && !loading && (
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
          {/* Word header */}
          <div className="bg-gradient-to-r from-sky-50 to-blue-50 px-6 py-5 border-b border-gray-100">
            <div className="flex items-start justify-between">
              <div>
                <div className="text-3xl font-bold text-sky-800">{guide.word}</div>
                <div className="text-gray-500 text-sm mt-0.5">{guide.english}</div>
                {guide.romanized && (
                  <div className="text-sky-600 text-sm mt-1 font-mono">/{guide.romanized}/</div>
                )}
              </div>
              <button
                onClick={() => speak(guide.word)}
                title="শুনুন"
                className="p-2 rounded-xl bg-sky-100 hover:bg-sky-200 text-sky-700 transition-colors"
              >
                <Volume2 size={20} />
              </button>
            </div>

            {/* Syllables */}
            {guide.syllables.length > 0 && (
              <div className="flex items-center gap-2 mt-3">
                <span className="text-xs text-gray-400">অক্ষর:</span>
                <div className="flex gap-1">
                  {guide.syllables.map((s, i) => (
                    <span key={i} className="px-2 py-0.5 bg-sky-100 text-sky-700 rounded-md text-sm font-medium">
                      {s}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="p-5 space-y-5">
            {/* Phonetic breakdown */}
            {guide.phonetic_breakdown.length > 0 && (
              <div>
                <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-2">
                  ধ্বনি বিশ্লেষণ
                </h3>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {guide.phonetic_breakdown.map((p, i) => (
                    <div key={i} className="p-3 bg-gray-50 rounded-xl border border-gray-100">
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-xl font-bold text-sky-700">{p.character}</span>
                        <span className="text-sm font-mono text-gray-500">{p.sound}</span>
                      </div>
                      {p.note && <div className="text-xs text-gray-500">{p.note}</div>}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Tips */}
            {guide.tips.length > 0 && (
              <div>
                <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-2">
                  উচ্চারণ টিপস
                </h3>
                <ul className="space-y-1.5">
                  {guide.tips.map((tip, i) => (
                    <li key={i} className="flex items-start gap-2 text-sm text-gray-700">
                      <span className="text-sky-400 mt-0.5">•</span> {tip}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Common mistakes */}
            {guide.common_mistakes && (
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-sm text-amber-800">
                <span className="font-semibold">সাধারণ ভুল: </span>{guide.common_mistakes}
              </div>
            )}

            {/* Example sentence */}
            {guide.example_sentence && (
              <div className="p-4 bg-sky-50 border border-sky-200 rounded-xl">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-sm font-semibold text-sky-800">{guide.example_sentence}</div>
                    {guide.example_translation && (
                      <div className="text-xs text-gray-500 mt-1">{guide.example_translation}</div>
                    )}
                  </div>
                  <button
                    onClick={() => speak(guide.example_sentence)}
                    className="p-1.5 rounded-lg bg-sky-100 hover:bg-sky-200 text-sky-600 flex-shrink-0"
                  >
                    <Volume2 size={14} />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
