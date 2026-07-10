import { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Gamepad2, ArrowRight, RotateCcw, CheckCircle2, XCircle, BookOpen,
  Trophy, Sparkles, Home, Newspaper, PenLine,
} from 'lucide-react';
import apiClient from '@/lib/apiClient';
import { ADVENTURES, Adventure, Scene, DecisionOption } from '@/data/adventures';

// Best XP per adventure, persisted locally (offline-first).
const bestKey = (adventureId: string) => `adventureBest:${adventureId}`;

function getBest(adventureId: string): number | null {
  const raw = localStorage.getItem(bestKey(adventureId));
  if (raw === null) return null;
  const parsed = parseInt(raw, 10);
  return Number.isFinite(parsed) ? parsed : null;
}

function saveBest(adventureId: string, xp: number) {
  const prev = getBest(adventureId);
  if (prev === null || xp > prev) localStorage.setItem(bestKey(adventureId), String(xp));
}

// Dashboard XP rate — must match the backend's (routes/adventure.py).
const SERVER_XP_PER_CORRECT = 5;

/**
 * Report a finished adventure to the authoritative progress system so the
 * award shows on the Dashboard. Offline (the game itself needs no backend),
 * fall back to the localStorage counter the progress fallback reads.
 */
async function awardDashboardXp(adventureId: string, correct: number, total: number): Promise<'server' | 'local' | 'none'> {
  if (correct <= 0) return 'none';
  try {
    await apiClient.post('/api/adventure/complete', { scenario_id: adventureId, correct, total });
    return 'server';
  } catch {
    const prev = parseInt(localStorage.getItem('totalXP') || '0', 10) || 0;
    localStorage.setItem('totalXP', String(prev + correct * SERVER_XP_PER_CORRECT));
    return 'local';
  }
}

// Length of the main spine (walking `next` from the start). Fork arms hang off
// nextOnWrong and reconverge one scene later, so both play paths visit the
// same number of scenes — this is the per-run total for the progress bar.
function spineLength(adventure: Adventure): number {
  let count = 0;
  let id: string | null = adventure.startScene;
  const seen = new Set<string>();
  while (id && !seen.has(id)) {
    seen.add(id);
    count += 1;
    id = adventure.scenes[id]?.next ?? null;
  }
  return count;
}

// Total XP available in a run (every decision is on the spine).
function totalXp(adventure: Adventure): number {
  return Object.values(adventure.scenes)
    .filter(s => s.kind === 'decision')
    .reduce((sum, s) => sum + (s.xp ?? 0), 0);
}

function countDecisions(adventure: Adventure): number {
  return Object.values(adventure.scenes).filter(s => s.kind === 'decision').length;
}

type Phase = 'select' | 'play' | 'complete';

export default function TextAdventurePlay() {
  const navigate = useNavigate();
  const [phase, setPhase] = useState<Phase>('select');
  const [adventure, setAdventure] = useState<Adventure | null>(null);
  const [sceneId, setSceneId] = useState<string>('');
  const [visited, setVisited] = useState(0);
  const [picked, setPicked] = useState<DecisionOption | null>(null);
  const [firstTryCorrect, setFirstTryCorrect] = useState(0);
  const [xpEarned, setXpEarned] = useState(0);
  const [typesSeen, setTypesSeen] = useState<string[]>([]);
  const [xpDest, setXpDest] = useState<'server' | 'local' | 'none' | 'pending'>('pending');
  const [, setBestVersion] = useState(0); // refresh best badges after a run

  const scene: Scene | undefined = adventure?.scenes[sceneId];
  const runLength = useMemo(() => (adventure ? spineLength(adventure) : 1), [adventure]);
  const decisionsTotal = useMemo(() => (adventure ? countDecisions(adventure) : 0), [adventure]);
  const xpTotal = useMemo(() => (adventure ? totalXp(adventure) : 0), [adventure]);

  useEffect(() => {
    if (phase === 'complete' && adventure) {
      saveBest(adventure.id, xpEarned);
      setBestVersion(v => v + 1);
      setXpDest('pending');
      awardDashboardXp(adventure.id, firstTryCorrect, decisionsTotal).then(setXpDest);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  const start = (a: Adventure) => {
    setAdventure(a);
    setSceneId(a.startScene);
    setVisited(1);
    setPicked(null);
    setFirstTryCorrect(0);
    setXpEarned(0);
    setTypesSeen([]);
    setPhase('play');
  };

  const pick = (option: DecisionOption) => {
    if (picked || !scene) return;
    setPicked(option);
    if (option.correct) {
      setFirstTryCorrect(c => c + 1);
      setXpEarned(x => x + (scene.xp ?? 0));
    }
    if (scene.errorType) {
      setTypesSeen(prev => (prev.includes(scene.errorType!) ? prev : [...prev, scene.errorType!]));
    }
  };

  const advance = () => {
    if (!scene) return;
    const wrongPick = picked !== null && !picked.correct;
    const nextId = wrongPick && scene.nextOnWrong ? scene.nextOnWrong : scene.next;
    setPicked(null);
    if (nextId === null || nextId === undefined) {
      setPhase('complete');
    } else {
      setSceneId(nextId);
      setVisited(v => v + 1);
    }
  };

  // ── Adventure select ─────────────────────────────────────────────────────
  if (phase === 'select') {
    return (
      <div className="max-w-2xl mx-auto py-8 px-4">
        <div className="flex items-center gap-2 mb-1 text-bengal-600">
          <Newspaper size={22} />
          <h1 className="text-xl font-black">টেক্সট অ্যাডভেঞ্চার</h1>
        </div>
        <p className="text-sm text-gray-500 mb-6">
          গল্পের ভেতরে ঢুকে পড়ো — প্রতিটি মোড়ে পাণ্ডুলিপির একটি ভুল তোমাকে শুধরাতে হবে।
          সংশোধনগুলোই গল্পের ঘটনা।
        </p>
        <div className="space-y-4">
          {ADVENTURES.map(a => {
            const best = getBest(a.id);
            return (
              <button
                key={a.id}
                onClick={() => start(a)}
                className="w-full text-left bg-white rounded-2xl shadow-sm border border-gray-100 p-5 hover:border-bengal-300 transition-colors"
              >
                <div className="flex items-start gap-4">
                  <div className="text-4xl">{a.emoji}</div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="font-bold text-gray-900">{a.title}</h2>
                      <span className="text-[11px] text-gray-400">{a.subtitle}</span>
                      {best !== null && (
                        <span className="flex items-center gap-1 text-[11px] bg-amber-50 text-amber-700 border border-amber-200 px-1.5 py-0.5 rounded-full">
                          <Trophy size={11} /> সেরা: {best} XP
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-gray-500 mt-1 leading-relaxed">{a.intro}</p>
                    <div className="flex flex-wrap gap-1.5 mt-3">
                      {a.grammarFocus.map(g => (
                        <span key={g} className="px-2 py-0.5 bg-bengal-50 border border-bengal-200 rounded-full text-[11px] text-bengal-700">
                          {g}
                        </span>
                      ))}
                    </div>
                  </div>
                  <ArrowRight size={18} className="text-gray-300 shrink-0 mt-1" />
                </div>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  // ── Completion ───────────────────────────────────────────────────────────
  if (phase === 'complete' && adventure) {
    const best = getBest(adventure.id);
    const accuracy = decisionsTotal > 0 ? Math.round((firstTryCorrect / decisionsTotal) * 100) : 0;
    return (
      <div className="max-w-md mx-auto py-8 px-4">
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
          <div className="bg-gradient-to-r from-bengal-600 to-bengal-500 px-6 py-8 text-center">
            <div className="text-5xl mb-3">{adventure.emoji}</div>
            <div className="text-white font-bold text-lg mb-1">সংস্করণ ছাপা হলো — নির্ভুল!</div>
            <div className="text-3xl font-bold text-white">{xpEarned} <span className="text-lg font-semibold text-bengal-100">/ {xpTotal} XP</span></div>
            <div className="text-bengal-100 mt-1 text-sm">
              {firstTryCorrect}/{decisionsTotal} সিদ্ধান্ত প্রথম চেষ্টায় শুদ্ধ ({accuracy}%)
            </div>
            {best !== null && (
              <div className="flex items-center justify-center gap-1.5 mt-3 text-white text-sm">
                <Trophy size={15} className="text-amber-200" /> সেরা: {best} XP
              </div>
            )}
            {xpDest !== 'none' && xpDest !== 'pending' && (
              <div className="flex items-center justify-center gap-1.5 mt-2 text-bengal-100 text-xs">
                <Sparkles size={13} />
                ড্যাশবোর্ডে +{firstTryCorrect * SERVER_XP_PER_CORRECT} XP {xpDest === 'local' ? '(অফলাইনে সংরক্ষিত)' : ''}
              </div>
            )}
          </div>
          <div className="p-5">
            <p className="flex items-center gap-1.5 text-xs font-black uppercase tracking-widest text-gray-400 mb-2">
              <BookOpen size={13} /> যে নিয়মগুলো তুমি প্রয়োগ করলে
            </p>
            <div className="flex flex-wrap gap-1.5 mb-5">
              {typesSeen.map(t => (
                <span key={t} className="px-2 py-0.5 bg-bengal-50 border border-bengal-200 rounded-full text-[11px] text-bengal-700">
                  {t}
                </span>
              ))}
            </div>
            <div className="space-y-3">
              <button
                onClick={() => start(adventure)}
                className="w-full py-3 bg-bengal-600 hover:bg-bengal-700 text-white font-semibold rounded-xl transition-colors flex items-center justify-center gap-2"
              >
                <RotateCcw size={16} /> আবার খেলো
              </button>
              <button
                onClick={() => setPhase('select')}
                className="w-full py-3 bg-gray-50 hover:bg-gray-100 border border-gray-200 text-gray-600 font-semibold rounded-xl transition-colors flex items-center justify-center gap-2"
              >
                <Gamepad2 size={16} /> অভিযান তালিকায় ফেরো
              </button>
              <button
                onClick={() => navigate('/dashboard')}
                className="w-full py-3 text-gray-400 hover:text-gray-600 font-medium rounded-xl transition-colors flex items-center justify-center gap-2 text-sm"
              >
                <Home size={15} /> ড্যাশবোর্ডে ফিরে যাও
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ── Play ─────────────────────────────────────────────────────────────────
  if (!adventure || !scene) return null;
  const progress = Math.min((visited / runLength) * 100, 100);

  return (
    <div className="max-w-md mx-auto py-8 px-4">
      {/* Masthead */}
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2 text-bengal-600">
          <span className="text-lg">{adventure.emoji}</span>
          <span className="font-bold">{adventure.title}</span>
        </div>
        <div className="flex items-center gap-3 text-xs text-gray-400">
          <span className="flex items-center gap-1"><Sparkles size={12} className="text-amber-500" /> {xpEarned} XP</span>
          <span>{visited} / {runLength}</span>
        </div>
      </div>

      {/* Progress bar */}
      <div className="h-1.5 bg-gray-100 rounded-full mb-5 overflow-hidden">
        <div className="h-full bg-bengal-500 rounded-full transition-all duration-300" style={{ width: `${progress}%` }} />
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="px-6 py-5">
          {/* Narrative scene */}
          {scene.kind === 'narrative' && (
            <>
              {scene.speaker && (
                <p className="text-[11px] font-black uppercase tracking-widest text-bengal-500 mb-2">
                  {scene.speaker}
                </p>
              )}
              <p className="text-gray-700 leading-relaxed">{scene.body}</p>
            </>
          )}

          {/* Decision scene */}
          {scene.kind === 'decision' && (
            <>
              <p className="text-gray-700 leading-relaxed mb-3">{scene.setup}</p>

              {/* Manuscript snippet */}
              <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3">
                <p className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest text-amber-600 mb-1.5">
                  <PenLine size={11} /> পাণ্ডুলিপি · {scene.errorType}
                </p>
                <p className="font-serif text-gray-800 leading-relaxed">"{scene.excerpt}"</p>
              </div>

              <p className="font-semibold text-gray-900 mb-3">{scene.prompt}</p>

              <div className="space-y-2">
                {scene.options?.map(option => {
                  let cls = 'border-gray-200 hover:border-bengal-300';
                  if (picked) {
                    if (option === picked) {
                      cls = option.correct
                        ? 'border-green-400 bg-green-50 text-green-800'
                        : 'border-red-400 bg-red-50 text-red-800';
                    } else if (option.correct) {
                      cls = 'border-green-300 bg-green-50/50 text-green-700';
                    } else {
                      cls = 'border-gray-200 opacity-50';
                    }
                  }
                  return (
                    <button
                      key={option.text}
                      disabled={!!picked}
                      onClick={() => pick(option)}
                      className={`w-full text-left px-4 py-3 rounded-xl border-2 transition-colors ${cls}`}
                    >
                      {option.text}
                    </button>
                  );
                })}
              </div>

              {/* Explanation after pick */}
              {picked && (
                <div className={`mt-4 rounded-xl p-4 ${picked.correct ? 'bg-green-50' : 'bg-orange-50'}`}>
                  <div className={`flex items-center gap-2 font-semibold ${picked.correct ? 'text-green-700' : 'text-orange-700'}`}>
                    {picked.correct ? <CheckCircle2 size={18} /> : <XCircle size={18} />}
                    {picked.correct ? `শুদ্ধ! +${scene.xp ?? 0} XP` : 'সম্পাদকের কলম চলল'}
                  </div>
                  <p className="mt-1.5 text-sm text-gray-700 leading-relaxed">{picked.explanation}</p>
                  {!picked.correct && (
                    <p className="mt-2 text-sm text-gray-600 leading-relaxed">
                      শুদ্ধ রূপ: <b>{scene.options?.find(o => o.correct)?.text}</b>{' '}
                      — {scene.options?.find(o => o.correct)?.explanation}
                    </p>
                  )}
                </div>
              )}
            </>
          )}
        </div>

        {/* Advance */}
        {(scene.kind === 'narrative' || picked) && (
          <div className="px-6 pb-5">
            <button
              onClick={advance}
              className="w-full py-3 bg-gray-800 hover:bg-gray-900 text-white font-semibold rounded-xl transition-colors flex items-center justify-center gap-2"
            >
              {scene.next === null ? 'সংস্করণ ছাপতে দাও' : 'পরবর্তী'} <ArrowRight size={16} />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
