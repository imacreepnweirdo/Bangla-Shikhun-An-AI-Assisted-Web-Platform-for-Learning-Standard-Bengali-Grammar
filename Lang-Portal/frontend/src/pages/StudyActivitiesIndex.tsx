// src/pages/StudyActivitiesIndex.tsx
import { useEffect, useState, CSSProperties } from 'react';
import { useNavigate } from 'react-router-dom';
import { Play, Star, Zap, Lock, Loader2 } from 'lucide-react';
import { CurriculumLesson } from '@/data/curriculum';
import * as lessonsSource from '@/lib/lessonsSource';
import { useAuth } from '@/context/AuthContext';
import {
  LEVEL_META,
  LOCKED_HINT,
  MAX_LEVEL,
  GatedUnit,
  getGatedCurriculum,
  getAllowedLessonCount,
  getNextUnlockedLesson,
  getMaxAllowedLevel,
  getLevelOverride,
  setLevelOverride,
} from '@/lib/learnerLevel';

// ─── Helpers ──────────────────────────────────────────────────────────────────

function loadDone(): Set<number> {
  try {
    const arr = JSON.parse(localStorage.getItem('doneLessons') || '[]');
    return new Set<number>(arr);
  } catch {
    return new Set();
  }
}

// ─── Lesson Bubble ────────────────────────────────────────────────────────────

function LessonBubble({
  lesson,
  unit,
  done,
  locked,
  isCurrent,
  onClick,
}: {
  lesson: CurriculumLesson;
  unit: GatedUnit;
  done: boolean;
  locked: boolean;
  isCurrent: boolean;
  onClick: () => void;
}) {
  return (
    <div className="flex flex-col items-center gap-1.5" style={{ width: 80 }}>
      <button
        onClick={onClick}
        disabled={locked}
        title={locked ? 'এই পাঠটি এখনো উন্মুক্ত নয়' : lesson.titleEn}
        className={`relative flex flex-col items-center justify-center rounded-2xl border-4 font-black transition-all select-none
          ${locked ? 'bg-gray-100 opacity-70 cursor-not-allowed' : 'hover:scale-110 active:scale-95'}
          ${done
            ? 'text-white shadow-lg'
            : locked ? '' : 'bg-white shadow-md hover:shadow-lg'}
          ${isCurrent ? 'ring-4 ring-offset-2' : ''}
        `}
        style={{
          width: 72,
          height: 72,
          borderColor: locked ? '#D1D5DB' : unit.color,
          background: done ? unit.color : undefined,
          color: done ? 'white' : locked ? '#9CA3AF' : unit.color,
          ['--tw-ring-color' as string]: isCurrent ? unit.color : undefined,
          animation: isCurrent && !done ? 'pulse 2s infinite' : undefined,
        } as CSSProperties}
      >
        {locked ? (
          <Lock size={22} />
        ) : done ? (
          <span className="text-2xl">✓</span>
        ) : (
          <span className="text-xl leading-none">{lesson.icon.length <= 2 ? lesson.icon : '📖'}</span>
        )}
        {isCurrent && !done && !locked && (
          <span
            className="absolute -top-2 -right-2 rounded-full px-1.5 py-0.5 text-[9px] font-black text-white shadow-md"
            style={{ background: unit.color }}
          >
            GO
          </span>
        )}
        {done && (
          <span className="absolute -bottom-1 -right-1 text-sm">⭐</span>
        )}
      </button>
      <p
        className={`text-[10px] text-center font-bold leading-tight px-1 ${locked ? 'text-gray-400' : ''}`}
        style={{ color: locked ? undefined : unit.textColor }}
      >
        {lesson.title}
      </p>
    </div>
  );
}

// ─── Unit Section ─────────────────────────────────────────────────────────────

function UnitSection({
  unit,
  done,
  navigate,
}: {
  unit: GatedUnit;
  done: Set<number>;
  navigate: ReturnType<typeof useNavigate>;
}) {
  const unlockedLessons = unit.lessons.filter((gl) => !gl.locked);
  const completedInUnit = unlockedLessons.filter((gl) => done.has(gl.lesson.id)).length;
  const totalInUnit = unlockedLessons.length;
  const progress = totalInUnit > 0 ? completedInUnit / totalInUnit : 0;
  const allDone = totalInUnit > 0 && completedInUnit === totalInUnit;
  const hasAnyUnlocked = totalInUnit > 0;

  if (!hasAnyUnlocked) return null;

  return (
    <div className="rounded-3xl overflow-hidden shadow-md border border-gray-100">
      {/* Unit header */}
      <div className="px-6 py-5 relative overflow-hidden" style={{ background: unit.color }}>
        {/* Decorative circles */}
        <div className="absolute -top-6 -right-6 w-24 h-24 rounded-full opacity-20" style={{ background: 'white' }} />
        <div className="absolute -bottom-4 right-10 w-16 h-16 rounded-full opacity-10" style={{ background: 'white' }} />

        <div className="relative flex items-start justify-between">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="text-2xl">{unit.icon}</span>
              <span className="text-white/80 text-xs font-bold uppercase tracking-widest">
                Unit {unit.id}
              </span>
              {allDone && <span className="bg-white/30 text-white text-xs font-black px-2 py-0.5 rounded-full">✓ সম্পন্ন!</span>}
            </div>
            <h2 className="text-2xl font-black text-white">{unit.title}</h2>
            <p className="text-white/80 text-sm mt-0.5">{unit.titleEn} · {unit.subtitle}</p>
          </div>
          <div className="text-right shrink-0 ml-4">
            <p className="text-white font-black text-3xl">{completedInUnit}/{totalInUnit}</p>
            <p className="text-white/70 text-xs">সম্পন্ন</p>
          </div>
        </div>

        {/* Progress bar */}
        <div className="mt-4 h-2.5 rounded-full bg-white/30">
          <div
            className="h-full rounded-full bg-white transition-all duration-700"
            style={{ width: `${progress * 100}%` }}
          />
        </div>
      </div>

      {/* Lessons grid */}
      <div className="bg-white px-6 py-6">
        <div className="flex flex-wrap gap-4 justify-start">
          {unit.lessons.map(({ lesson, locked }) => {
            const isDone = done.has(lesson.id);
            const firstUndone = unlockedLessons.find((gl) => !done.has(gl.lesson.id));
            const isCurrent = !locked && lesson.id === firstUndone?.lesson.id;
            return (
              <LessonBubble
                key={lesson.id}
                lesson={lesson}
                unit={unit}
                done={isDone}
                locked={locked}
                isCurrent={isCurrent}
                onClick={() => navigate(`/lessons/${lesson.id}`)}
              />
            );
          })}
        </div>
        {unit.lessons.some((gl) => gl.locked) && (
          <p className="mt-4 text-xs text-gray-400 flex items-center gap-1.5">
            <Lock size={12} /> {LOCKED_HINT}
          </p>
        )}
      </div>
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────

export default function StudyActivitiesIndex() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [done, setDone] = useState<Set<number>>(loadDone);
  const [xp, setXp] = useState(0);
  const [overrideOpen, setOverrideOpen] = useState(false);
  const [override, setOverride] = useState<number | null>(getLevelOverride());
  // Total lesson count, sourced from the backend (API-first, bundled fallback
  // offline — see lessonsSource.ts). Gating itself still runs on the bundled
  // CURRICULUM via learnerLevel.ts until Phase 6.
  const [totalLessons, setTotalLessons] = useState<number | null>(null);

  useEffect(() => {
    const refreshed = loadDone();
    setDone(refreshed);
    setXp(refreshed.size * 20);
  }, []);

  useEffect(() => {
    let cancelled = false;
    lessonsSource.getLessons(undefined, undefined, user?.trackId).then((lessons) => {
      if (!cancelled) setTotalLessons(lessons.length);
    });
    return () => { cancelled = true; };
  }, []);

  // Gating now uses API-derived track metadata when available, with the
  // local override still taking precedence.
  if (totalLessons === null) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 size={28} className="animate-spin text-gray-400" />
      </div>
    );
  }

  const maxLevel = getMaxAllowedLevel(user);
  const gatedCurriculum = getGatedCurriculum(user);
  const allowedTotal = getAllowedLessonCount(user);
  const totalDone = Array.from(done).filter((id) =>
    gatedCurriculum.some((u) => u.lessons.some((gl) => gl.lesson.id === id && !gl.locked))
  ).length;
  const streak = Math.min(totalDone, 7);
  const nextLesson = getNextUnlockedLesson(done, user);
  const overallPercent = allowedTotal > 0 ? Math.round((totalDone / allowedTotal) * 100) : 0;
  const levelMeta = LEVEL_META[maxLevel];

  function handleOverrideChange(value: string) {
    const level = value === 'profile' ? null : parseInt(value, 10);
    setLevelOverride(level);
    setOverride(level);
    setOverrideOpen(false);
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Hero header */}
      <div className="bg-gradient-to-br from-blue-600 via-blue-500 to-teal-400 px-4 py-10 relative overflow-hidden">
        {/* Decorative bubbles */}
        <div className="absolute top-4 right-4 w-32 h-32 rounded-full bg-white/10" />
        <div className="absolute -bottom-8 left-8 w-24 h-24 rounded-full bg-white/10" />
        <div className="absolute top-12 left-1/2 w-16 h-16 rounded-full bg-white/5" />

        <div className="max-w-3xl mx-auto relative">
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="text-3xl font-black text-white">বাংলা শেখার পথ</h1>
            {levelMeta && (
              <div className="relative">
                <button
                  onClick={() => setOverrideOpen((v) => !v)}
                  title="স্তর পরিবর্তন করুন"
                  className="flex items-center gap-1.5 bg-white/20 backdrop-blur border border-white/30 rounded-full px-3 py-1 text-sm font-bold text-white hover:bg-white/30 transition-colors"
                >
                  {levelMeta.emoji} {levelMeta.label}
                  <span className="text-white/60 text-xs ml-0.5">✎</span>
                </button>
                {overrideOpen && (
                  <div className="absolute z-10 mt-2 w-56 rounded-2xl bg-white shadow-xl border border-gray-100 p-2">
                    <p className="text-[11px] text-gray-400 px-2 pt-1 pb-2">স্তর পরিবর্তন করুন (ঐচ্ছিক)</p>
                    <button
                      onClick={() => handleOverrideChange('profile')}
                      className={`w-full text-left px-2 py-1.5 rounded-lg text-sm font-semibold hover:bg-gray-50 ${override === null ? 'text-blue-600' : 'text-gray-700'}`}
                    >
                      প্রোফাইল অনুযায়ী (ডিফল্ট)
                    </button>
                    {Object.entries(LEVEL_META).map(([lvl, meta]) => (
                      <button
                        key={lvl}
                        onClick={() => handleOverrideChange(lvl)}
                        className={`w-full text-left px-2 py-1.5 rounded-lg text-sm font-semibold hover:bg-gray-50 ${override === Number(lvl) ? 'text-blue-600' : 'text-gray-700'}`}
                      >
                        {meta.emoji} {meta.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
          <p className="text-white/80 mt-1">Bengali Learning Path · {allowedTotal} টি পাঠ উন্মুক্ত{allowedTotal < totalLessons ? ` (মোট ${totalLessons})` : ''}</p>

          {/* Stats */}
          <div className="mt-5 flex gap-3 flex-wrap">
            <div className="flex items-center gap-2 rounded-2xl bg-white/20 backdrop-blur px-4 py-2 border border-white/20">
              <Zap size={16} className="text-yellow-300" />
              <span className="text-white font-bold text-sm">{xp} XP</span>
            </div>
            <div className="flex items-center gap-2 rounded-2xl bg-white/20 backdrop-blur px-4 py-2 border border-white/20">
              <span className="text-lg">🔥</span>
              <span className="text-white font-bold text-sm">{streak} streak</span>
            </div>
            <div className="flex items-center gap-2 rounded-2xl bg-white/20 backdrop-blur px-4 py-2 border border-white/20">
              <Star size={16} className="text-yellow-300" />
              <span className="text-white font-bold text-sm">{totalDone}/{allowedTotal} সম্পন্ন</span>
            </div>
          </div>

          {/* Overall progress */}
          <div className="mt-5">
            <div className="flex justify-between text-white/70 text-xs mb-1.5">
              <span>সার্বিক অগ্রগতি</span>
              <span className="font-bold">{overallPercent}%</span>
            </div>
            <div className="h-3 rounded-full bg-white/20">
              <div
                className="h-full rounded-full bg-white transition-all duration-700 shadow-sm"
                style={{ width: `${overallPercent}%` }}
              />
            </div>
          </div>

          {/* Continue / Start button */}
          {nextLesson ? (
            <button
              onClick={() => navigate(`/lessons/${nextLesson.id}`)}
              className="mt-6 flex items-center gap-2 rounded-2xl bg-white px-7 py-3.5 font-black text-blue-600 shadow-lg hover:bg-blue-50 hover:scale-105 active:scale-95 transition-all"
            >
              <Play size={18} />
              {totalDone === 0 ? 'শুরু করুন' : 'চালিয়ে যান'} — পাঠ {nextLesson.id}
            </button>
          ) : (
            <div className="mt-6 inline-flex items-center gap-2 rounded-2xl bg-white px-7 py-3.5 font-black text-emerald-600 shadow-lg">
              🏆 {maxLevel < MAX_LEVEL ? 'এই স্তরের সব পাঠ সম্পন্ন!' : 'সব পাঠ সম্পন্ন! অসাধারণ!'}
            </div>
          )}
        </div>
      </div>

      {/* Curriculum units */}
      <div className="max-w-3xl mx-auto px-4 py-8 space-y-6">
        {gatedCurriculum.map((unit) => (
          <UnitSection
            key={unit.id}
            unit={unit}
            done={done}
            navigate={navigate}
          />
        ))}

        <p className="text-center text-xs text-gray-400 pb-4">
          আপনার প্রোফাইল অনুযায়ী পাঠ দেখানো হচ্ছে · প্রতিটি পাঠ শেষে XP অর্জন করুন
        </p>
      </div>
    </div>
  );
}
