import { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Check,
  Heart,
  Keyboard,
  Maximize2,
  Minimize2,
  Newspaper,
  Sparkles,
  Trophy,
  Zap,
} from 'lucide-react';
import BengalScape from '@/components/BengalScape';
import { getWordsForLevel, type TypingWord } from '@/data/typingWords';

interface FallingWord {
  id: number;
  word: TypingWord;
  x: number;
  y: number;
  speed: number;
}

interface ClearedWord {
  id: number;
  text: string;
  x: number;
  y: number;
}

const LEVELS = [
  { level: 1, speed: 42, spawnMs: 4400, maxWords: 1, wordsToNext: 5 },
  { level: 2, speed: 58, spawnMs: 3900, maxWords: 2, wordsToNext: 8 },
  { level: 3, speed: 76, spawnMs: 3300, maxWords: 2, wordsToNext: 10 },
  { level: 4, speed: 98, spawnMs: 2800, maxWords: 3, wordsToNext: 12 },
  { level: 5, speed: 122, spawnMs: 2300, maxWords: 3, wordsToNext: 15 },
  { level: 6, speed: 145, spawnMs: 1900, maxWords: 4, wordsToNext: Infinity },
];

const HIGH_SCORE_KEY = 'wordFallHigh';

type Phase = 'menu' | 'playing' | 'gameover';

function normalizeBangla(value: string) {
  return value.normalize('NFC').replace(/\s+/g, ' ').trim();
}

export default function TypingTutorPlay() {
  const navigate = useNavigate();
  const gameShellRef = useRef<HTMLDivElement>(null);

  const [phase, setPhase] = useState<Phase>('menu');
  const [fallingWords, setFallingWords] = useState<FallingWord[]>([]);
  const [lives, setLives] = useState(3);
  const [score, setScore] = useState(0);
  const [level, setLevel] = useState(1);
  const [caught, setCaught] = useState(0);
  const [totalCleared, setTotalCleared] = useState(0);
  const [inputVal, setInputVal] = useState('');
  const [flash, setFlash] = useState<{ id: number; correct: boolean } | null>(null);
  const [clearedWord, setClearedWord] = useState<ClearedWord | null>(null);
  const [missShake, setMissShake] = useState(false);
  const [levelUpBanner, setLevelUpBanner] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isFocusMode, setIsFocusMode] = useState(false);
  const [highScore, setHighScore] = useState(() =>
    parseInt(localStorage.getItem(HIGH_SCORE_KEY) || '0', 10)
  );

  const fallingRef = useRef<FallingWord[]>([]);
  const livesRef = useRef(3);
  const scoreRef = useRef(0);
  const levelRef = useRef(1);
  const caughtRef = useRef(0);
  const totalClearedRef = useRef(0);
  const attemptsRef = useRef(0);
  const correctAttemptsRef = useRef(0);
  const phaseRef = useRef<Phase>('menu');
  const nextIdRef = useRef(0);
  const containerH = useRef(600);
  const lastTickRef = useRef<number>(0);
  const rafRef = useRef<number>(0);
  const spawnTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    const update = () => {
      const el = document.getElementById('typing-tutor-game-area');
      if (el) containerH.current = el.clientHeight;
    };

    update();
    window.addEventListener('resize', update);
    document.addEventListener('fullscreenchange', update);

    return () => {
      window.removeEventListener('resize', update);
      document.removeEventListener('fullscreenchange', update);
    };
  }, []);

  useEffect(() => {
    const syncFullscreen = () => {
      const active = document.fullscreenElement === gameShellRef.current;
      setIsFullscreen(active);
      if (active) setIsFocusMode(false);
    };
    document.addEventListener('fullscreenchange', syncFullscreen);
    return () => document.removeEventListener('fullscreenchange', syncFullscreen);
  }, []);

  useEffect(() => {
    const exitFocusMode = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsFocusMode(false);
    };

    window.addEventListener('keydown', exitFocusMode);
    return () => window.removeEventListener('keydown', exitFocusMode);
  }, []);

  const toggleFullscreen = useCallback(async () => {
    const shell = gameShellRef.current;
    if (!shell) return;

    try {
      if (isFocusMode && !document.fullscreenElement) {
        setIsFocusMode(false);
        return;
      }

      if (document.fullscreenElement) {
        setIsFocusMode(false);
        await document.exitFullscreen();
      } else {
        await shell.requestFullscreen();
        if (document.fullscreenElement !== shell) setIsFocusMode(true);
      }
    } catch {
      setIsFullscreen(false);
      setIsFocusMode((current) => !current);
    }
  }, [isFocusMode]);

  const spawnWord = useCallback(() => {
    if (phaseRef.current !== 'playing') return;
    const cfg = LEVELS[levelRef.current - 1];
    if (fallingRef.current.length >= cfg.maxWords) return;

    const bank = getWordsForLevel(levelRef.current);
    const word = bank[Math.floor(Math.random() * bank.length)];
    const id = nextIdRef.current++;
    const fw: FallingWord = {
      id,
      word,
      x: 6 + Math.random() * 76,
      y: -64,
      speed: cfg.speed + Math.random() * 12,
    };

    fallingRef.current = [...fallingRef.current, fw];
    setFallingWords([...fallingRef.current]);
  }, []);

  const endGame = useCallback(() => {
    phaseRef.current = 'gameover';
    setPhase('gameover');
    cancelAnimationFrame(rafRef.current);
    if (spawnTimerRef.current) clearInterval(spawnTimerRef.current);
    fallingRef.current = [];
    setFallingWords([]);

    const finalScore = scoreRef.current;
    setHighScore((prev) => {
      const next = Math.max(prev, finalScore);
      localStorage.setItem(HIGH_SCORE_KEY, String(next));
      return next;
    });
  }, []);

  const tick = useCallback(
    (now: number) => {
      if (phaseRef.current !== 'playing') return;
      const dt = lastTickRef.current ? Math.min((now - lastTickRef.current) / 1000, 0.1) : 0.016;
      lastTickRef.current = now;

      const H = containerH.current;
      let livesLost = 0;
      const updated = fallingRef.current
        .map((fw) => ({ ...fw, y: fw.y + fw.speed * dt }))
        .filter((fw) => {
          if (fw.y > H + 20) {
            livesLost += 1;
            return false;
          }
          return true;
        });

      fallingRef.current = updated;
      setFallingWords([...updated]);

      if (livesLost > 0) {
        const newLives = Math.max(0, livesRef.current - livesLost);
        livesRef.current = newLives;
        setLives(newLives);
        setMissShake(true);
        setTimeout(() => setMissShake(false), 420);
        if (newLives <= 0) {
          endGame();
          return;
        }
      }

      rafRef.current = requestAnimationFrame(tick);
    },
    [endGame]
  );

  const startGame = useCallback(() => {
    fallingRef.current = [];
    livesRef.current = 3;
    scoreRef.current = 0;
    levelRef.current = 1;
    caughtRef.current = 0;
    totalClearedRef.current = 0;
    attemptsRef.current = 0;
    correctAttemptsRef.current = 0;
    phaseRef.current = 'playing';
    nextIdRef.current = 0;
    lastTickRef.current = 0;

    setFallingWords([]);
    setLives(3);
    setScore(0);
    setLevel(1);
    setCaught(0);
    setTotalCleared(0);
    setInputVal('');
    setFlash(null);
    setClearedWord(null);
    setLevelUpBanner(false);
    setPhase('playing');

    if (spawnTimerRef.current) clearInterval(spawnTimerRef.current);
    spawnTimerRef.current = setInterval(spawnWord, LEVELS[0].spawnMs);
    setTimeout(spawnWord, 300);
    rafRef.current = requestAnimationFrame(tick);
  }, [spawnWord, tick]);

  useEffect(() => {
    return () => {
      cancelAnimationFrame(rafRef.current);
      if (spawnTimerRef.current) clearInterval(spawnTimerRef.current);
    };
  }, []);

  const handleSubmit = useCallback(() => {
    const typed = normalizeBangla(inputVal);
    if (!typed || phaseRef.current !== 'playing') return;
    setInputVal('');
    attemptsRef.current += 1;

    const match = fallingRef.current.find((fw) => normalizeBangla(fw.word.bengali) === typed);

    if (match) {
      fallingRef.current = fallingRef.current.filter((fw) => fw.id !== match.id);
      setFallingWords([...fallingRef.current]);
      correctAttemptsRef.current += 1;

      const heightBonus = Math.max(
        0,
        Math.floor(((containerH.current - match.y) / containerH.current) * 20)
      );
      const points = 10 + heightBonus;
      scoreRef.current += points;
      setScore(scoreRef.current);

      setFlash({ id: match.id, correct: true });
      setTimeout(() => setFlash(null), 500);

      setClearedWord({ id: match.id, text: match.word.bengali, x: match.x, y: match.y });
      setTimeout(() => setClearedWord((cur) => (cur?.id === match.id ? null : cur)), 550);

      totalClearedRef.current += 1;
      setTotalCleared(totalClearedRef.current);

      caughtRef.current += 1;
      setCaught(caughtRef.current);

      const cfg = LEVELS[levelRef.current - 1];
      if (caughtRef.current >= cfg.wordsToNext && levelRef.current < LEVELS.length) {
        levelRef.current += 1;
        caughtRef.current = 0;
        setLevel(levelRef.current);
        setCaught(0);
        setLevelUpBanner(true);
        setTimeout(() => setLevelUpBanner(false), 1500);

        if (spawnTimerRef.current) clearInterval(spawnTimerRef.current);
        const nextCfg = LEVELS[levelRef.current - 1];
        spawnTimerRef.current = setInterval(spawnWord, nextCfg.spawnMs);
      }
    } else {
      setFlash({ id: -1, correct: false });
      setTimeout(() => setFlash(null), 350);
    }
  }, [inputVal, spawnWord]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleSubmit();
    }
  };

  const cfg = LEVELS[level - 1];
  const levelProgress = cfg.wordsToNext === Infinity ? 100 : (caught / cfg.wordsToNext) * 100;
  const accuracy =
    attemptsRef.current > 0 ? Math.round((correctAttemptsRef.current / attemptsRef.current) * 100) : 0;

  const immersiveMode = isFullscreen || isFocusMode;

  const shellClass = isFocusMode
    ? 'fixed inset-0 z-50 w-screen h-screen overflow-hidden flex flex-col select-none bg-[#1c1830]'
    : isFullscreen
    ? 'relative w-screen h-screen overflow-hidden flex flex-col select-none bg-[#1c1830]'
    : 'relative w-full h-[calc(100vh-8.25rem)] min-h-[540px] max-h-[860px] overflow-hidden flex flex-col select-none rounded-lg border border-[#8a5b7a]/25 shadow-sm bg-[#1c1830]';
  const shellFrameClass = shellClass;

  const FullscreenButton = (
    <button
      type="button"
      onClick={toggleFullscreen}
      className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-white/20 bg-white/15 text-white transition hover:bg-white/25 focus:outline-none focus:ring-2 focus:ring-white/60"
      aria-label={immersiveMode ? 'ফুলস্ক্রিন বন্ধ করুন' : 'ফুলস্ক্রিন চালু করুন'}
      title={immersiveMode ? 'ফুলস্ক্রিন বন্ধ করুন' : 'ফুলস্ক্রিন চালু করুন'}
    >
      {immersiveMode ? <Minimize2 size={17} /> : <Maximize2 size={17} />}
    </button>
  );

  if (phase === 'menu') {
    return (
      <div ref={gameShellRef} className={shellFrameClass}>
        <BengalScape />
        <div className="relative z-10 flex items-center justify-between px-4 py-3">
          <button
            onClick={() => navigate(-1)}
            className="inline-flex items-center gap-2 rounded-md border border-[#8a5b7a]/20 bg-[#f4e3c8]/85 px-3 py-2 text-sm font-semibold text-[#2d3e4a] shadow-sm backdrop-blur transition hover:bg-[#f4e3c8]"
          >
            <ArrowLeft size={16} />
            ফিরে যান
          </button>
          {FullscreenButton}
        </div>

        <div className="relative z-10 mx-auto flex w-full max-w-xl flex-1 flex-col items-center justify-center px-6 py-6 text-center">
          <div className="mb-4 inline-flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-[#3d6e78] to-[#264653] text-[#f4e3c8] shadow-lg shadow-black/25">
            <Keyboard size={34} />
          </div>
          <h1 className="mb-3 text-4xl font-black leading-tight text-[#f4e3c8] drop-shadow-sm">
            বাংলা টাইপিং অনুশীলন
          </h1>
          <p className="mb-5 text-base font-medium leading-7 text-[#f4e3c8]/85">
            নদীর তীরে বসে পড়তে থাকা বাংলা শব্দটি ঠিক বানানে টাইপ করুন — ছোট শব্দ দিয়ে শুরু, ধাপে
            ধাপে দীর্ঘ ও যুক্তাক্ষরের শব্দে পৌঁছাবেন।
          </p>

          {highScore > 0 && (
            <div className="mb-4 inline-flex items-center gap-2 rounded-md bg-[#f4e3c8]/90 px-4 py-2 text-sm font-semibold text-[#2d3e4a] shadow-sm">
              <Trophy size={16} className="text-amber-600" />
              সেরা স্কোর: {highScore}
            </div>
          )}

          <div className="mb-5 grid w-full grid-cols-3 gap-2">
            {LEVELS.slice(0, 3).map((item) => (
              <div key={item.level} className="rounded-md border border-[#8a5b7a]/25 bg-[#f4e3c8]/75 p-3 shadow-sm">
                <div className="text-sm font-bold text-[#2d3e4a]">লেভেল {item.level}</div>
                <div className="text-xs text-[#3d6e78]">{item.wordsToNext} শব্দ</div>
              </div>
            ))}
          </div>

          <div className="flex w-full flex-col gap-2 sm:flex-row">
            <button
              onClick={startGame}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-md bg-[#3d6e78] px-5 py-3.5 text-lg font-black text-[#f4e3c8] shadow-lg shadow-black/20 transition hover:bg-[#345d66] active:scale-[0.98]"
            >
              <Newspaper size={20} />
              শুরু করুন
            </button>
            <button
              onClick={toggleFullscreen}
              className="inline-flex items-center justify-center gap-2 rounded-md border border-[#8a5b7a]/25 bg-[#f4e3c8]/85 px-5 py-3.5 text-sm font-bold text-[#2d3e4a] shadow-sm transition hover:bg-[#f4e3c8]"
            >
              <Maximize2 size={17} />
              ফুলস্ক্রিন
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (phase === 'gameover') {
    const isNewHigh = score >= highScore && score > 0;
    return (
      <div ref={gameShellRef} className={shellFrameClass}>
        <BengalScape />
        <div className="relative z-10 flex items-center justify-end px-4 py-3">
          {FullscreenButton}
        </div>

        <div className="relative z-10 mx-auto flex w-full max-w-sm flex-1 flex-col items-center justify-center px-6 py-6 text-center">
          <div className="mb-4 inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-[#f4e3c8]/90 text-amber-600 shadow-sm">
            {isNewHigh ? <Trophy size={30} /> : <Keyboard size={30} />}
          </div>
          <h2 className="mb-2 text-3xl font-black text-[#f4e3c8]">
            {isNewHigh ? 'নতুন রেকর্ড!' : 'অনুশীলন শেষ'}
          </h2>
          <p className="mb-5 text-sm font-medium text-[#f4e3c8]/80">লেভেল {level} পর্যন্ত পৌঁছেছেন</p>

          <div className="mb-5 w-full rounded-md border border-[#8a5b7a]/25 bg-[#f4e3c8]/90 p-4 text-left shadow-sm">
            <div className="flex justify-between py-2 text-sm border-b border-[#2d3e4a]/10">
              <span className="text-[#2d3e4a]/70">স্কোর</span>
              <span className="text-lg font-black text-[#2d3e4a]">{score}</span>
            </div>
            <div className="flex justify-between py-2 text-sm border-b border-[#2d3e4a]/10">
              <span className="text-[#2d3e4a]/70">সেরা স্কোর</span>
              <span className="font-bold text-amber-700">{highScore}</span>
            </div>
            <div className="flex justify-between py-2 text-sm border-b border-[#2d3e4a]/10">
              <span className="text-[#2d3e4a]/70">লেভেল</span>
              <span className="font-bold text-[#3d6e78]">{level}</span>
            </div>
            <div className="flex justify-between py-2 text-sm border-b border-[#2d3e4a]/10">
              <span className="text-[#2d3e4a]/70">শব্দ সাফ হয়েছে</span>
              <span className="font-bold text-[#2d3e4a]">{totalCleared}</span>
            </div>
            <div className="flex justify-between py-2 text-sm">
              <span className="text-[#2d3e4a]/70">নির্ভুলতা</span>
              <span className="font-bold text-[#2d3e4a]">{accuracy}%</span>
            </div>
          </div>

          <button
            onClick={startGame}
            className="mb-2 w-full rounded-md bg-[#3d6e78] px-5 py-3.5 text-lg font-black text-[#f4e3c8] shadow-lg shadow-black/20 transition hover:bg-[#345d66] active:scale-[0.98]"
          >
            আবার খেলুন
          </button>
          <button
            onClick={() => setPhase('menu')}
            className="w-full rounded-md bg-[#f4e3c8]/75 px-5 py-2.5 text-sm font-bold text-[#2d3e4a] transition hover:bg-[#f4e3c8]"
          >
            মেনুতে যান
          </button>
        </div>
      </div>
    );
  }

  return (
    <div ref={gameShellRef} className={shellFrameClass}>
      <BengalScape />

      {/* Level-up flourish */}
      {levelUpBanner && (
        <div className="pointer-events-none absolute inset-x-0 top-1/3 z-30 flex justify-center">
          <div className="tt-banner-in flex items-center gap-2 rounded-full border border-amber-200/60 bg-[#2d3e4a]/85 px-6 py-2.5 text-lg font-black text-amber-200 shadow-xl backdrop-blur-sm">
            <Sparkles size={20} className="text-amber-300" />
            লেভেল {level} — এগিয়ে চলুন!
            <Sparkles size={20} className="text-amber-300" />
          </div>
        </div>
      )}

      <div className="relative z-10 flex items-center justify-between gap-3 border-b border-[#8a5b7a]/20 bg-[#2d3e4a]/80 px-4 py-2.5 text-white shadow-sm backdrop-blur-md">
        <div className="flex min-w-[92px] items-center gap-1">
          {Array.from({ length: 3 }, (_, i) => (
            <Heart
              key={i}
              size={19}
              className={i < lives ? 'fill-red-400 text-red-400' : 'fill-white/15 text-white/15'}
            />
          ))}
        </div>

        <div className="flex items-center gap-5">
          <div className="text-center">
            <div className="text-[11px] font-semibold text-[#f4e3c8]/80">স্কোর</div>
            <div className="text-lg font-black leading-none">{score}</div>
          </div>
          <div className="text-center">
            <div className="text-[11px] font-semibold text-[#f4e3c8]/80">লেভেল</div>
            <div className="flex items-center gap-1 text-lg font-black leading-none text-amber-300">
              <Zap size={14} className="fill-amber-300" />
              {level}
            </div>
          </div>
        </div>

        <div className="flex min-w-[112px] items-center justify-end gap-3">
          <div className="hidden w-24 sm:block">
            <div className="mb-1 text-right text-[11px] font-semibold text-[#f4e3c8]/80">
              {caught}/{cfg.wordsToNext === Infinity ? '∞' : cfg.wordsToNext}
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-white/15">
              <div
                className="h-full rounded-full bg-amber-300 transition-all duration-300"
                style={{ width: `${levelProgress}%` }}
              />
            </div>
          </div>
          {FullscreenButton}
        </div>
      </div>

      <div
        id="typing-tutor-game-area"
        className={`relative z-10 flex-1 overflow-hidden ${missShake ? 'tt-shake' : ''}`}
      >
        {flash && !flash.correct && <div className="absolute inset-0 z-20 bg-red-500/14 pointer-events-none" />}

        {fallingWords.map((fw) => (
          <div
            key={fw.id}
            className="absolute pointer-events-none"
            style={{ left: `${fw.x}%`, top: fw.y }}
          >
            <div className="whitespace-nowrap rounded-full border border-amber-100/40 bg-[#2d3e4a]/85 px-4 py-2 text-xl font-black text-[#f4e3c8] shadow-[0_0_18px_rgba(244,227,200,0.18)] backdrop-blur-sm">
              {fw.word.bengali}
            </div>
          </div>
        ))}

        {/* "Cleared" pop/fade animation at the caught word's last position */}
        {clearedWord && (
          <div
            key={clearedWord.id}
            className="tt-clear-pop absolute pointer-events-none whitespace-nowrap rounded-full border border-emerald-200/60 bg-emerald-500/90 px-4 py-2 text-xl font-black text-white shadow-lg"
            style={{ left: `${clearedWord.x}%`, top: clearedWord.y }}
          >
            {clearedWord.text}
          </div>
        )}

        <div className="absolute bottom-0 left-0 right-0 h-1 bg-gradient-to-r from-transparent via-red-500/55 to-transparent" />
      </div>

      <div className="relative z-10 border-t border-[#8a5b7a]/20 bg-[#2d3e4a]/75 p-2.5 backdrop-blur-md">
        <p className="mb-1.5 min-h-[1.5rem] px-1 text-center text-lg font-bold text-[#f4e3c8]">
          {inputVal || <span className="text-[#f4e3c8]/35">শব্দটি এখানে টাইপ হবে…</span>}
        </p>
        <div
          className={`flex overflow-hidden rounded-md border-2 bg-[#f4e3c8] shadow-sm transition-colors ${
            flash ? (flash.correct ? 'border-emerald-400' : 'border-red-400') : 'border-[#3d6e78]'
          }`}
        >
          <input
            autoFocus
            type="text"
            value={inputVal}
            onChange={(e) => setInputVal(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="পড়তে থাকা বাংলা শব্দটি টাইপ করুন..."
            className="min-w-0 flex-1 bg-[#f4e3c8] px-4 py-3 text-base font-bold text-[#2d3e4a] outline-none placeholder:text-[#2d3e4a]/40"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
          />
          <button
            onClick={handleSubmit}
            className="inline-flex w-14 items-center justify-center bg-[#3d6e78] text-[#f4e3c8] transition hover:bg-[#345d66]"
            aria-label="উত্তর জমা দিন"
            title="উত্তর জমা দিন"
          >
            <Check size={20} strokeWidth={3} />
          </button>
        </div>
        <p className="mt-1.5 text-center text-xs font-semibold text-[#f4e3c8]/70">
          Enter চাপুন। ফুলস্ক্রিন থেকে বের হতে Esc চাপুন।
        </p>
      </div>

      <style>{`
        .tt-clear-pop { animation: tt-clear-pop-kf .55s ease-out forwards; }
        @keyframes tt-clear-pop-kf {
          0% { transform: scale(1); opacity: 1; }
          60% { transform: scale(1.28); opacity: .9; }
          100% { transform: scale(1.5); opacity: 0; }
        }
        .tt-shake { animation: tt-shake-kf .42s ease-in-out; }
        @keyframes tt-shake-kf {
          0%, 100% { transform: translateX(0); }
          20% { transform: translateX(-6px); }
          40% { transform: translateX(5px); }
          60% { transform: translateX(-4px); }
          80% { transform: translateX(3px); }
        }
        .tt-banner-in { animation: tt-banner-kf 1.5s ease-out forwards; }
        @keyframes tt-banner-kf {
          0% { transform: translateY(10px) scale(.9); opacity: 0; }
          15% { transform: translateY(0) scale(1); opacity: 1; }
          80% { transform: translateY(0) scale(1); opacity: 1; }
          100% { transform: translateY(-6px) scale(.96); opacity: 0; }
        }
        @media (prefers-reduced-motion: reduce) {
          .tt-clear-pop, .tt-shake, .tt-banner-in { animation-duration: .01ms !important; }
        }
      `}</style>
    </div>
  );
}
