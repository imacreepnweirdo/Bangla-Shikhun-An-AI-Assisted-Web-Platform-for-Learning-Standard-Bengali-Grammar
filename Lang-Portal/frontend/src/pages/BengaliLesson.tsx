// src/pages/BengaliLesson.tsx
// 3-phase lesson: পড়ুন → অনুশীলন → সম্পন্ন
// All exercises Bengali→Bengali. Level-aware difficulty.

import { useState, useCallback, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, CheckCircle, XCircle, BookOpen, Zap, Lock, Loader2 } from 'lucide-react';
import {
  CurriculumLesson,
  ReadingSection,
  LetterItem,
} from '@/data/curriculum';
import * as lessonsSource from '@/lib/lessonsSource';
import type { Unit } from '@/lib/lessonsSource';
import { useAuth } from '@/context/AuthContext';
import { getMaxAllowedLevel, isLessonLocked, LOCKED_HINT } from '@/lib/learnerLevel';

// ─── Types ────────────────────────────────────────────────────────────────────
type Phase = 'read' | 'exercise' | 'complete';

interface TapWordEx { type: 'tapword'; instruction: string; sentence: string[]; correctIdx: number; explanation: string; }
interface FillEx    { type: 'fill';    before: string; after?: string; opts: string[]; correct: string; explanation: string; }
interface ErrorEx   { type: 'error';   sentence: string; wrongWord: string; opts: string[]; correct: string; explanation: string; }
interface TFEx      { type: 'tf';      statement: string; isTrue: boolean; explanation: string; }
interface MCQEx     { type: 'mcq';     question: string; opts: string[]; correct: string; explanation: string; }
type Exercise = TapWordEx | FillEx | ErrorEx | TFEx | MCQEx;

// ─── Helpers ──────────────────────────────────────────────────────────────────
function shuffle<T>(arr: T[]): T[] { return [...arr].sort(() => Math.random() - 0.5); }

// ─── Exercise builder ─────────────────────────────────────────────────────────
function buildExercises(lesson: CurriculumLesson, _unit: Unit, level: number): Exercise[] {
  const exs: Exercise[] = [];

  if (lesson.practice?.tapSentences) {
    for (const s of lesson.practice.tapSentences) {
      const correctIdx = s.blanks.indexOf(s.answer);
      if (correctIdx === -1) continue;
      exs.push({ type: 'tapword', instruction: s.sentence, sentence: s.blanks, correctIdx, explanation: `সঠিক উত্তর: ${s.answer}` });
    }
  }
  if (lesson.practice?.fills) {
    for (const f of lesson.practice.fills) {
      const fany = f as any;
      if (fany.before !== undefined) {
        // Old format: { before, after, opts, correct, explanation }
        const opts = level <= 2 ? fany.opts.slice(0, 2) : fany.opts;
        exs.push({ type: 'fill', before: fany.before, after: fany.after, opts: shuffle(opts), correct: fany.correct, explanation: fany.explanation });
      } else {
        // New simplified format: { sentence: 'word__ (a/b)', answer: 'a', hint: '...' }
        const sf = f as { sentence: string; answer: string; hint?: string };
        const parts = sf.sentence.split('__');
        const before = (parts[0] || '').trim();
        const afterRaw = parts[1] || '';
        const optsMatch = afterRaw.match(/\(([^)]+)\)/);
        const rawOpts = optsMatch ? optsMatch[1].split('/') : [sf.answer, '?'];
        const after = afterRaw.replace(/\s*\([^)]+\)/, '').trim() || undefined;
        const opts = level <= 2 ? rawOpts.slice(0, 2) : rawOpts;
        exs.push({ type: 'fill', before, after, opts: shuffle(opts), correct: sf.answer, explanation: sf.hint || `সঠিক উত্তর: ${sf.answer}` });
      }
    }
  }
  if (lesson.practice?.errors) {
    for (const e of lesson.practice.errors) {
      const eany = e as any;
      const opts = level <= 2 ? eany.opts.slice(0, 2) : eany.opts;
      exs.push({ type: 'error', sentence: eany.sentence, wrongWord: eany.wrongWord, opts: shuffle(opts), correct: eany.correct, explanation: eany.explanation });
    }
  }
  // MCQs from lesson.practice
  if (lesson.practice?.mcqs) {
    for (const m of lesson.practice.mcqs) {
      const opts = level <= 2 ? m.opts.slice(0, 2) : m.opts;
      exs.push({ type: 'mcq', question: m.question, opts: shuffle(opts), correct: m.correct, explanation: m.explanation });
    }
  }
  // True/False from lesson.practice
  if (lesson.practice?.tfs) {
    for (const t of lesson.practice.tfs) {
      exs.push({ type: 'tf', statement: t.statement, isTrue: t.isTrue, explanation: t.explanation });
    }
  }

  // Auto-generate from items (alphabet lessons only — items with a `char` field)
  const isLetterItems = (items: typeof lesson.items): items is LetterItem[] =>
    Array.isArray(items) && items.length > 0 && 'char' in items[0];

  if (isLetterItems(lesson.items) && lesson.items.length >= 4) {
    const items = lesson.items;
    const picked = shuffle(items)[0];
    const wrongOpts = shuffle(items.filter(i => i.char !== picked.char)).slice(0, level <= 2 ? 1 : 3).map(i => i.char);
    exs.push({ type: 'mcq', question: `"${picked.example}" শব্দে কোন বর্ণের উদাহরণ?`, opts: shuffle([picked.char, ...wrongOpts]), correct: picked.char, explanation: `"${picked.example}" শব্দে "${picked.char}" (${picked.name}) বর্ণটি আছে।` });

    const picked2 = shuffle(items.filter(i => i !== picked))[0];
    if (picked2) {
      const wrong2 = shuffle(items.filter(i => i.char !== picked2.char)).slice(0, level <= 2 ? 1 : 3).map(i => i.example);
      exs.push({ type: 'mcq', question: `"${picked2.char}" (${picked2.name}) বর্ণের উদাহরণ কোনটি?`, opts: shuffle([picked2.example, ...wrong2]), correct: picked2.example, explanation: `"${picked2.char}"-এর উদাহরণ: "${picked2.example}"।` });
    }

    exs.push({ type: 'tf', statement: `"${items[0].char}" একটি বাংলা বর্ণ।`, isTrue: true, explanation: `"${items[0].char}" (${items[0].name}) বাংলা বর্ণমালার একটি বর্ণ।` });
  }

  // Auto-generate from reading table
  const tableSection = lesson.reading.find(s => s.table);
  if (tableSection?.table && tableSection.table.rows.length >= 3) {
    const rows = shuffle(tableSection.table.rows);
    const cr = rows[0];
    const wrong = rows.slice(1, level <= 2 ? 2 : 4).map(r => r[1]);
    if (tableSection.table.headers.length >= 2 && cr[1]) {
      exs.push({ type: 'mcq', question: `"${cr[0]}"-এর সঠিক ব্যাখ্যা কোনটি?`, opts: shuffle([cr[1], ...wrong]), correct: cr[1], explanation: `"${cr[0]}" → "${cr[1]}"।` });
    }
  }

  const limit = level <= 1 ? 3 : level <= 3 ? 5 : 7;
  return exs.slice(0, limit);
}

// ─── Section styles ───────────────────────────────────────────────────────────
const SSTY: Record<ReadingSection['type'], { bg: string; border: string; icon: string }> = {
  intro:      { bg: 'bg-blue-50',   border: 'border-blue-200',   icon: 'bg-blue-500' },
  definition: { bg: 'bg-violet-50', border: 'border-violet-200', icon: 'bg-violet-500' },
  rule:       { bg: 'bg-amber-50',  border: 'border-amber-200',  icon: 'bg-amber-500' },
  table:      { bg: 'bg-slate-50',  border: 'border-slate-200',  icon: 'bg-slate-600' },
  example:    { bg: 'bg-green-50',  border: 'border-green-200',  icon: 'bg-green-500' },
  mistake:    { bg: 'bg-red-50',    border: 'border-red-200',    icon: 'bg-red-500' },
  tip:        { bg: 'bg-teal-50',   border: 'border-teal-200',   icon: 'bg-teal-500' },
  paragraph:  { bg: 'bg-indigo-50', border: 'border-indigo-100', icon: 'bg-indigo-400' },
};

// ─── Reading Card ─────────────────────────────────────────────────────────────
function ReadingCard({ section }: { section: ReadingSection }) {
  const s = SSTY[section.type];
  return (
    <div className={`rounded-2xl border ${s.bg} ${s.border} p-4 mb-4`}>
      <div className="flex items-start gap-3">
        <div className={`${s.icon} text-white rounded-xl w-10 h-10 flex items-center justify-center text-lg shrink-0`}>{section.icon}</div>
        <div className="flex-1 min-w-0">
          <h3 className="font-black text-slate-800 text-base mb-2">{section.title}</h3>
          {section.body && <p className="text-slate-700 text-sm leading-relaxed">{section.body}</p>}
          {section.items && (
            <ul className="space-y-1 mt-1">
              {section.items.map((item, i) => (
                <li key={i} className="flex items-start gap-2 text-sm text-slate-700">
                  <span className="text-slate-400 mt-0.5 shrink-0">•</span><span>{item}</span>
                </li>
              ))}
            </ul>
          )}
          {section.table && (
            <div className="mt-2 overflow-x-auto">
              <table className="w-full text-sm border-collapse">
                <thead>
                  <tr>{section.table.headers.map(h => <th key={h} className="text-left px-2 py-1.5 bg-slate-200/70 text-slate-700 font-bold text-xs border-b border-slate-300">{h}</th>)}</tr>
                </thead>
                <tbody>
                  {section.table.rows.map((row, ri) => (
                    <tr key={ri} className={ri % 2 === 0 ? 'bg-white/50' : ''}>
                      {row.map((cell, ci) => <td key={ci} className="px-2 py-1.5 text-slate-700 border-b border-slate-100 text-xs">{cell}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ─── Progress Bar ─────────────────────────────────────────────────────────────
function ProgressBar({ current, total, color }: { current: number; total: number; color: string }) {
  return (
    <div className="h-3 bg-slate-200 rounded-full overflow-hidden">
      <div className="h-full rounded-full transition-all duration-500" style={{ width: `${Math.min((current / total) * 100, 100)}%`, background: color }} />
    </div>
  );
}

// ─── Feedback box ─────────────────────────────────────────────────────────────
function Feedback({ ok, text }: { ok: boolean; text: string }) {
  return (
    <div className={`mt-4 rounded-2xl px-4 py-3 text-sm font-medium flex items-start gap-2 ${ok ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}>
      {ok ? <CheckCircle size={16} className="shrink-0 mt-0.5" /> : <XCircle size={16} className="shrink-0 mt-0.5" />}
      {text}
    </div>
  );
}

// ─── TapWord ──────────────────────────────────────────────────────────────────
function TapWordEx({ ex, onDone }: { ex: TapWordEx; onDone: (ok: boolean) => void }) {
  const [picked, setPicked] = useState<number | null>(null);
  const ok = picked === ex.correctIdx;
  function tap(idx: number) {
    if (picked !== null) return;
    setPicked(idx);
    setTimeout(() => onDone(idx === ex.correctIdx), 900);
  }
  return (
    <div>
      <p className="text-slate-600 text-sm mb-4 text-center font-medium">{ex.instruction}</p>
      <div className="flex flex-wrap gap-3 justify-center mb-4">
        {ex.sentence.map((word, idx) => {
          let cls = 'bg-white border-2 border-slate-200 text-slate-800 hover:border-blue-400 hover:scale-105';
          if (picked !== null) {
            if (idx === ex.correctIdx) cls = 'bg-green-500 border-green-500 text-white scale-110';
            else if (idx === picked) cls = 'bg-red-400 border-red-400 text-white';
            else cls = 'bg-white border-slate-200 text-slate-300 opacity-50';
          }
          return <button key={idx} onClick={() => tap(idx)} className={`px-5 py-3 rounded-2xl font-black text-xl transition-all shadow-sm select-none ${cls}`}>{word}</button>;
        })}
      </div>
      {picked !== null && <Feedback ok={ok} text={ex.explanation} />}
    </div>
  );
}

// ─── Fill ────────────────────────────────────────────────────────────────────
function FillEx({ ex, onDone }: { ex: FillEx; onDone: (ok: boolean) => void }) {
  const [picked, setPicked] = useState<string | null>(null);
  const ok = picked === ex.correct;
  function pick(opt: string) {
    if (picked !== null) return;
    setPicked(opt);
    setTimeout(() => onDone(opt === ex.correct), 900);
  }
  return (
    <div>
      <div className="bg-blue-50 border border-blue-200 rounded-2xl px-5 py-4 text-center text-slate-800 text-base font-medium mb-5 leading-relaxed">
        {ex.before}{' '}
        <span className={`inline-block min-w-[80px] border-b-2 text-center font-black ${picked === null ? 'border-blue-400 text-blue-400' : ok ? 'text-green-600 border-green-400' : 'text-red-500 border-red-400'}`}>
          {picked ?? '___'}
        </span>
        {ex.after ? ` ${ex.after}` : ''}
      </div>
      <div className="flex flex-wrap gap-3 justify-center">
        {ex.opts.map(opt => {
          let cls = 'bg-white border-2 border-slate-200 text-slate-800 hover:border-blue-400';
          if (picked !== null) {
            if (opt === ex.correct) cls = 'bg-green-500 border-green-500 text-white';
            else if (opt === picked) cls = 'bg-red-400 border-red-400 text-white';
            else cls = 'bg-white border-slate-100 text-slate-300';
          }
          return <button key={opt} onClick={() => pick(opt)} className={`px-5 py-2.5 rounded-xl font-bold text-base transition-all shadow-sm ${cls}`}>{opt}</button>;
        })}
      </div>
      {picked !== null && <Feedback ok={ok} text={ex.explanation} />}
    </div>
  );
}

// ─── Error Spot ───────────────────────────────────────────────────────────────
function ErrorEx({ ex, onDone }: { ex: ErrorEx; onDone: (ok: boolean) => void }) {
  const [picked, setPicked] = useState<string | null>(null);
  const ok = picked === ex.correct;
  function pick(opt: string) {
    if (picked !== null) return;
    setPicked(opt);
    setTimeout(() => onDone(opt === ex.correct), 900);
  }
  const parts = ex.sentence.split(ex.wrongWord);
  return (
    <div>
      <p className="text-slate-500 text-sm text-center mb-3 font-medium">ভুল শব্দটি খুঁজে সঠিকটি বেছে নিন</p>
      <div className="bg-red-50 border border-red-200 rounded-2xl px-5 py-4 text-center text-base font-medium mb-5 leading-relaxed">
        {picked
          ? <span>{parts[0]}<span className={`font-black ${ok ? 'text-green-600' : 'text-red-600'}`}>{picked}</span>{parts.slice(1).join(ex.wrongWord)}</span>
          : <span>{parts[0]}<span className="underline decoration-wavy decoration-red-500 font-black text-red-600">{ex.wrongWord}</span>{parts.slice(1).join(ex.wrongWord)}</span>
        }
      </div>
      <div className="flex flex-wrap gap-3 justify-center">
        {ex.opts.map(opt => {
          let cls = 'bg-white border-2 border-slate-200 text-slate-800 hover:border-blue-400';
          if (picked !== null) {
            if (opt === ex.correct) cls = 'bg-green-500 border-green-500 text-white';
            else if (opt === picked) cls = 'bg-red-400 border-red-400 text-white';
            else cls = 'bg-white border-slate-100 text-slate-300';
          }
          return <button key={opt} onClick={() => pick(opt)} className={`px-5 py-2.5 rounded-xl font-bold text-base transition-all shadow-sm ${cls}`}>{opt}</button>;
        })}
      </div>
      {picked !== null && <Feedback ok={ok} text={ex.explanation} />}
    </div>
  );
}

// ─── TF ───────────────────────────────────────────────────────────────────────
function TFEx({ ex, onDone }: { ex: TFEx; onDone: (ok: boolean) => void }) {
  const [picked, setPicked] = useState<boolean | null>(null);
  const ok = picked === ex.isTrue;
  function pick(val: boolean) {
    if (picked !== null) return;
    setPicked(val);
    setTimeout(() => onDone(val === ex.isTrue), 900);
  }
  return (
    <div>
      <div className="bg-slate-50 border border-slate-200 rounded-2xl px-5 py-5 text-center text-slate-800 text-lg font-bold mb-6 leading-relaxed">{ex.statement}</div>
      <div className="flex gap-4 justify-center">
        {[{ label: '✓ সত্য', val: true }, { label: '✗ মিথ্যা', val: false }].map(({ label, val }) => {
          let cls = val ? 'border-green-300 text-green-700 bg-green-50 hover:bg-green-100' : 'border-red-300 text-red-700 bg-red-50 hover:bg-red-100';
          if (picked !== null) {
            if (val === ex.isTrue) cls = 'bg-green-500 border-green-500 text-white';
            else if (val === picked) cls = 'bg-red-400 border-red-400 text-white';
            else cls = 'opacity-40 border-slate-200 bg-white text-slate-400';
          }
          return <button key={String(val)} onClick={() => pick(val)} className={`flex-1 py-4 rounded-2xl font-black text-xl transition-all shadow-sm border-2 ${cls}`}>{label}</button>;
        })}
      </div>
      {picked !== null && <Feedback ok={ok} text={ex.explanation} />}
    </div>
  );
}

// ─── MCQ ─────────────────────────────────────────────────────────────────────
function MCQEx({ ex, onDone }: { ex: MCQEx; onDone: (ok: boolean) => void }) {
  const [picked, setPicked] = useState<string | null>(null);
  const ok = picked === ex.correct;
  function pick(opt: string) {
    if (picked !== null) return;
    setPicked(opt);
    setTimeout(() => onDone(opt === ex.correct), 900);
  }
  const labels = ['ক', 'খ', 'গ', 'ঘ', 'ঙ'];
  return (
    <div>
      <p className="text-slate-800 font-bold text-base text-center mb-5 leading-relaxed">{ex.question}</p>
      <div className="space-y-3">
        {ex.opts.map((opt, i) => {
          let cls = 'bg-white border-2 border-slate-200 text-slate-800 hover:border-blue-400 hover:bg-blue-50';
          if (picked !== null) {
            if (opt === ex.correct) cls = 'bg-green-500 border-green-500 text-white';
            else if (opt === picked) cls = 'bg-red-400 border-red-400 text-white';
            else cls = 'bg-white border-slate-100 text-slate-400 opacity-60';
          }
          return (
            <button key={opt} onClick={() => pick(opt)} className={`w-full text-left px-4 py-3 rounded-xl font-medium text-sm transition-all shadow-sm flex items-center gap-3 ${cls}`}>
              <span className="w-7 h-7 rounded-full border-2 flex items-center justify-center font-black text-xs shrink-0 border-current">{labels[i] || i + 1}</span>
              {opt}
            </button>
          );
        })}
      </div>
      {picked !== null && <Feedback ok={ok} text={ex.explanation} />}
    </div>
  );
}

// ─── Dispatcher ───────────────────────────────────────────────────────────────
function ExerciseRenderer({ ex, onDone }: { ex: Exercise; onDone: (ok: boolean) => void }) {
  switch (ex.type) {
    case 'tapword': return <TapWordEx ex={ex} onDone={onDone} />;
    case 'fill':    return <FillEx    ex={ex} onDone={onDone} />;
    case 'error':   return <ErrorEx   ex={ex} onDone={onDone} />;
    case 'tf':      return <TFEx      ex={ex} onDone={onDone} />;
    case 'mcq':     return <MCQEx     ex={ex} onDone={onDone} />;
  }
}

// ─── Main ─────────────────────────────────────────────────────────────────────
export default function BengaliLesson() {
  const { lessonId } = useParams<{ lessonId: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const id = parseInt(lessonId ?? '1', 10);
  const level = getMaxAllowedLevel(user);

  const [lesson, setLesson] = useState<CurriculumLesson | null>(null);
  const [unit, setUnit] = useState<Unit | null>(null);
  const [loading, setLoading] = useState(true);

  const locked = lesson ? isLessonLocked(lesson, user) : false;

  const [phase, setPhase] = useState<Phase>('read');
  const [readPage, setReadPage] = useState(0);
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [exIdx, setExIdx] = useState(0);
  const [score, setScore] = useState(0);
  const [hearts, setHearts] = useState(3);

  // Fetch the lesson + its unit whenever the lesson ID changes (handles "next
  // lesson" navigation). API-first with an offline fallback — see lessonsSource.ts.
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setPhase('read');
    setReadPage(0);
    setExIdx(0);
    setScore(0);
    setHearts(3);

    (async () => {
      const [lessonData, allLessons, allUnits] = await Promise.all([
        lessonsSource.getLesson(id, user?.trackId),
        lessonsSource.getLessons(undefined, undefined, user?.trackId),
        lessonsSource.getUnits(user?.trackId),
      ]);
      if (cancelled) return;
      const meta = allLessons.find((l) => l.id === id);
      const unitData = (meta ? allUnits.find((u) => u.id === meta.unit_id) : undefined) ?? null;
      setLesson(lessonData);
      setUnit(unitData);
      setLoading(false);
    })();

    return () => { cancelled = true; };
  }, [id]);

  // Build exercises once the lesson/unit have loaded (and it isn't locked)
  useEffect(() => {
    if (lesson && unit && !locked) setExercises(buildExercises(lesson, unit, level));
  }, [lesson, unit, locked, level]);

  const onDone = useCallback((ok: boolean) => {
    if (ok) setScore(s => s + 1);
    else setHearts(h => Math.max(0, h - 1));
    const next = exIdx + 1;
    if (next >= exercises.length) setPhase('complete');
    else setExIdx(next);
  }, [exercises.length, exIdx]);

  useEffect(() => {
    if (phase === 'complete' && lesson) {
      const xpEarned = score * 10 + 20;

      // 1. Mark lesson done
      const done: number[] = JSON.parse(localStorage.getItem('doneLessons') || '[]');
      if (!done.includes(lesson.id)) {
        localStorage.setItem('doneLessons', JSON.stringify([...done, lesson.id]));
      }

      // 2. Accumulate XP (only add once per completion; re-tries update the score entry)
      const prevXP = parseInt(localStorage.getItem('totalXP') || '0', 10);
      localStorage.setItem('totalXP', String(prevXP + xpEarned));

      // 3. Streak — record today's date
      const today = new Date().toISOString().split('T')[0];
      const streakDates: string[] = JSON.parse(localStorage.getItem('streakDates') || '[]');
      if (!streakDates.includes(today)) {
        localStorage.setItem('streakDates', JSON.stringify([...streakDates, today]));
      }

      // 4. Lesson history (upsert by lessonId so re-tries update the record)
      const history: Array<{ lessonId: number; date: string; score: number; total: number; xp: number }> =
        JSON.parse(localStorage.getItem('lessonHistory') || '[]');
      const existingIdx = history.findIndex(h => h.lessonId === lesson.id);
      const entry = { lessonId: lesson.id, date: new Date().toISOString(), score, total: exercises.length, xp: xpEarned };
      if (existingIdx >= 0) history[existingIdx] = entry;
      else history.push(entry);
      localStorage.setItem('lessonHistory', JSON.stringify(history));
    }
  }, [phase, lesson, score, exercises.length]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 size={28} className="animate-spin text-slate-400" />
      </div>
    );
  }

  if (!lesson || !unit) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <p className="text-2xl mb-2">😕</p>
          <p className="text-slate-600">পাঠ পাওয়া যায়নি</p>
          <button onClick={() => navigate('/study_activities')} className="mt-4 px-4 py-2 bg-blue-500 text-white rounded-xl font-bold">ফিরে যান</button>
        </div>
      </div>
    );
  }

  if (locked) {
    return (
      <div className="min-h-screen flex items-center justify-center px-4">
        <div className="text-center max-w-sm">
          <div className="w-16 h-16 rounded-2xl bg-gray-100 flex items-center justify-center mx-auto mb-4">
            <Lock size={28} className="text-gray-400" />
          </div>
          <p className="text-slate-700 font-bold mb-2">এই পাঠটি এখনো লক করা আছে</p>
          <p className="text-slate-500 text-sm">{LOCKED_HINT}</p>
          <button onClick={() => navigate('/study_activities')} className="mt-5 px-4 py-2 bg-blue-500 text-white rounded-xl font-bold">ফিরে যান</button>
        </div>
      </div>
    );
  }

  const readSections = lesson.reading;
  const totalReadPages = readSections.length;

  // ── READ PHASE ──────────────────────────────────────────────────────────────
  if (phase === 'read') {
    return (
      <div className="min-h-screen bg-gray-50">
        <div className="sticky top-0 z-10 px-4 py-3 bg-white border-b border-slate-100 flex items-center gap-3">
          <button onClick={() => navigate('/study_activities')} className="p-2 rounded-xl hover:bg-slate-100 transition-colors">
            <ArrowLeft size={20} className="text-slate-600" />
          </button>
          <div className="flex-1"><ProgressBar current={readPage} total={totalReadPages} color={unit.color} /></div>
          <div className="flex items-center gap-1.5">
            <BookOpen size={14} style={{ color: unit.color }} />
            <span className="text-xs font-bold" style={{ color: unit.color }}>{readPage + 1}/{totalReadPages}</span>
          </div>
        </div>

        <div className="px-5 pt-5 pb-2">
          <div className="flex items-center gap-2 mb-1">
            <span className="text-2xl">{unit.icon}</span>
            <span className="text-xs font-bold uppercase tracking-widest" style={{ color: unit.color }}>ইউনিট {unit.id} · পাঠ {lesson.id}</span>
          </div>
          <h1 className="text-2xl font-black text-slate-900">{lesson.title}</h1>
          <p className="text-slate-500 text-sm">{lesson.titleEn}</p>
        </div>

        <div className="px-5 pt-4">
          {readSections[readPage] && <ReadingCard section={readSections[readPage]} key={readPage} />}
        </div>

        <div className="px-5 pb-8 mt-4 flex gap-3">
          {readPage > 0 && (
            <button onClick={() => setReadPage(p => p - 1)} className="flex-1 py-3.5 rounded-2xl bg-slate-200 text-slate-700 font-bold flex items-center justify-center gap-2">
              <ArrowLeft size={16} /> আগে
            </button>
          )}
          {readPage < totalReadPages - 1 ? (
            <button onClick={() => setReadPage(p => p + 1)} className="flex-1 py-3.5 rounded-2xl font-black text-white flex items-center justify-center gap-2 shadow-md hover:scale-105 active:scale-95 transition-all" style={{ background: unit.color }}>
              পরবর্তী <ArrowRight size={16} />
            </button>
          ) : (
            <button onClick={() => setPhase('exercise')} className="flex-1 py-3.5 rounded-2xl font-black text-white flex items-center justify-center gap-2 shadow-md hover:scale-105 active:scale-95 transition-all" style={{ background: unit.color }}>
              অনুশীলন শুরু করুন <Zap size={16} />
            </button>
          )}
        </div>
      </div>
    );
  }

  // ── EXERCISE PHASE ──────────────────────────────────────────────────────────
  if (phase === 'exercise') {
    const ex = exercises[exIdx];
    const typeLabels: Record<string, string> = { tapword: '👆 পদ ছুঁয়ে দিন', fill: '📝 শূন্যস্থান পূরণ', error: '🔍 ভুল ধরুন', tf: '✓✗ সত্য/মিথ্যা', mcq: '🔘 সঠিক উত্তর' };
    return (
      <div className="min-h-screen bg-gray-50">
        <div className="sticky top-0 z-10 px-4 py-3 bg-white border-b border-slate-100">
          <div className="flex items-center gap-3 mb-2">
            <button onClick={() => setPhase('read')} className="p-2 rounded-xl hover:bg-slate-100 transition-colors">
              <ArrowLeft size={20} className="text-slate-600" />
            </button>
            <div className="flex-1"><ProgressBar current={exIdx} total={exercises.length} color={unit.color} /></div>
            <div className="flex gap-0.5">
              {Array.from({ length: 3 }).map((_, i) => <span key={i} className={`text-lg ${i < hearts ? '' : 'opacity-20 grayscale'}`}>❤️</span>)}
            </div>
          </div>
        </div>
        <div className="px-5 pt-5 pb-24">
          <div className="flex items-center justify-between mb-4">
            <span className="text-xs font-bold px-3 py-1.5 rounded-full bg-slate-100 text-slate-600">{ex ? typeLabels[ex.type] : ''}</span>
            <span className="text-xs text-slate-400 font-bold">{exIdx + 1} / {exercises.length}</span>
          </div>
          <div className="bg-white rounded-3xl shadow-sm border border-slate-100 p-5">
            {ex && <ExerciseRenderer ex={ex} onDone={onDone} key={exIdx} />}
          </div>
        </div>
      </div>
    );
  }

  // ── COMPLETE PHASE ──────────────────────────────────────────────────────────
  const xp = score * 10 + 20;
  const pct = Math.round((score / Math.max(exercises.length, 1)) * 100);
  const stars = pct >= 80 ? 3 : pct >= 50 ? 2 : 1;
  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-5 bg-gradient-to-br from-slate-50 to-blue-50">
      <div className="text-6xl mb-2 animate-bounce">{stars === 3 ? '🏆' : stars === 2 ? '⭐' : '👍'}</div>
      <h1 className="text-3xl font-black text-slate-900 mb-1">পাঠ সম্পন্ন!</h1>
      <p className="text-slate-500 mb-6">{lesson.title} · {lesson.titleEn}</p>

      <div className="w-full max-w-sm bg-white rounded-3xl shadow-md border border-slate-100 p-6 mb-6">
        <div className="flex justify-center gap-1 mb-4">
          {Array.from({ length: 3 }).map((_, i) => <span key={i} className={`text-3xl ${i < stars ? 'scale-110' : 'opacity-20 grayscale'}`}>⭐</span>)}
        </div>
        <div className="grid grid-cols-3 gap-3 text-center">
          <div className="bg-yellow-50 rounded-2xl py-3"><p className="text-2xl font-black text-yellow-600">+{xp}</p><p className="text-xs text-yellow-500 font-bold">XP</p></div>
          <div className="bg-green-50 rounded-2xl py-3"><p className="text-2xl font-black text-green-600">{score}/{exercises.length}</p><p className="text-xs text-green-500 font-bold">সঠিক</p></div>
          <div className="bg-blue-50 rounded-2xl py-3"><p className="text-2xl font-black text-blue-600">{pct}%</p><p className="text-xs text-blue-500 font-bold">স্কোর</p></div>
        </div>
      </div>

      <div className="w-full max-w-sm space-y-3">
        {id < 30 && (
          <button onClick={() => navigate(`/lessons/${id + 1}`)} className="w-full py-4 rounded-2xl font-black text-white text-lg shadow-lg hover:scale-105 active:scale-95 transition-all flex items-center justify-center gap-2" style={{ background: unit.color }}>
            পরবর্তী পাঠ <ArrowRight size={20} />
          </button>
        )}
        <button onClick={() => { setPhase('read'); setReadPage(0); setExIdx(0); setScore(0); setHearts(3); }} className="w-full py-3.5 rounded-2xl font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 transition-colors">
          আবার চেষ্টা করুন
        </button>
        <button onClick={() => navigate('/study_activities')} className="w-full py-3.5 rounded-2xl font-bold text-slate-500 hover:text-slate-700 transition-colors">
          পাঠ তালিকায় ফিরুন
        </button>
      </div>
    </div>
  );
}
