import { useEffect, useState, useRef, useCallback } from 'react';
import { Card, CardContent } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { RotateCcw } from 'lucide-react';
import bengaliWords from '@/data/bengali-words-dataset.json';
import { wordsAPI, studySessionAPI } from '@/lib/api';

interface FallingWord {
  id: string;
  wordId?: number;
  word: string;
  x: number;
  y: number;
  speed: number;
}

interface TypingTutorProps {
  groupId: number;
  sessionId?: number;
}

export default function TypingTutor({ groupId, sessionId }: TypingTutorProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [gameState, setGameState] = useState<'ready' | 'playing' | 'gameover'>('ready');
  const [score, setScore] = useState(0);
  const [lives, setLives] = useState(3);
  const [currentInput, setCurrentInput] = useState('');
  const [fallingWords, setFallingWords] = useState<FallingWord[]>([]);
  const [feedback, setFeedback] = useState<string>('');
  const [correctCount, setCorrectCount] = useState(0);
  const [missedCount, setMissedCount] = useState(0);
  const [difficulty, setDifficulty] = useState<'easy' | 'medium' | 'hard'>('medium');
  const [wordPool, setWordPool] = useState<Array<{ id?: number; bengali: string }>>([]);
  const gameLoopRef = useRef<NodeJS.Timeout | null>(null);
  const spawnIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const CANVAS_WIDTH = 1000;
  const CANVAS_HEIGHT = 600;
  const FONT_SIZE = 28;
  const WORD_SPAWN_RATE = { easy: 2500, medium: 1800, hard: 1000 };
  const WORD_SPEED = { easy: 1.5, medium: 2.5, hard: 4 };

  useEffect(() => {
    // Load words from DB via API. Fallback to bundled dataset.
    const loadWords = async () => {
      try {
        const data = await wordsAPI.getAll(1, 500);
        const items = (data.items || [])
          .map((w: any) => ({
            id: typeof w.id === 'number' ? w.id : undefined,
            bengali: (w.bengali || '').toString().trim(),
          }))
          .filter((w: any) => w.bengali);
        if (items.length > 0) {
          setWordPool(items);
          return;
        }
      } catch {
        // ignore
      }
      setWordPool(
        (bengaliWords as any[])
          .map((w: any, idx: number) => ({ id: undefined, bengali: (w?.bengali || '').toString().trim(), _idx: idx }))
          .filter((w: any) => w.bengali)
      );
    };
    loadWords();
  }, []);

  // Get random word
  const getRandomWord = useCallback(() => {
    const pool = wordPool.length > 0 ? wordPool : (bengaliWords as any[]);
    return pool[Math.floor(Math.random() * pool.length)];
  }, [wordPool]);

  // Start game
  const startGame = useCallback(() => {
    setGameState('playing');
    setScore(0);
    setLives(3);
    setCorrectCount(0);
    setMissedCount(0);
    setFallingWords([]);
    setCurrentInput('');
    setFeedback('');
    inputRef.current?.focus();
  }, []);

  // Game over
  const handleGameOver = useCallback(() => {
    setGameState('gameover');
    if (gameLoopRef.current) clearInterval(gameLoopRef.current);
    if (spawnIntervalRef.current) clearInterval(spawnIntervalRef.current);
  }, []);

  // Spawn words
  useEffect(() => {
    if (gameState !== 'playing') return;

    spawnIntervalRef.current = setInterval(() => {
      const word = getRandomWord();
      const newWord: FallingWord = {
        id: Math.random().toString(),
        wordId: typeof (word as any).id === 'number' ? (word as any).id : undefined,
        word: (word as any).bengali,
        x: Math.random() * (CANVAS_WIDTH - 150),
        y: -FONT_SIZE,
        speed: WORD_SPEED[difficulty] * (0.85 + Math.random() * 0.4),
      };
      setFallingWords((prev) => [...prev, newWord]);
    }, WORD_SPAWN_RATE[difficulty]);

    return () => {
      if (spawnIntervalRef.current) clearInterval(spawnIntervalRef.current);
    };
  }, [gameState, difficulty, getRandomWord]);

  // Game loop
  useEffect(() => {
    if (gameState !== 'playing') return;

    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    gameLoopRef.current = setInterval(() => {
      // Clear canvas with gradient
      const gradient = ctx.createLinearGradient(0, 0, 0, CANVAS_HEIGHT);
      gradient.addColorStop(0, '#e0f2fe');
      gradient.addColorStop(1, '#f0f9ff');
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

      // Draw bottom danger zone
      ctx.fillStyle = 'rgba(255, 0, 0, 0.1)';
      ctx.fillRect(0, CANVAS_HEIGHT - 80, CANVAS_WIDTH, 80);

      // Draw border
      ctx.strokeStyle = '#0369a1';
      ctx.lineWidth = 3;
      ctx.strokeRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

      // Update and draw words
      setFallingWords((prevWords) => {
        const updatedWords = prevWords
          .map((word) => ({
            ...word,
            y: word.y + word.speed,
          }))
          .filter((word) => {
            // Check if word reached bottom (lost)
            if (word.y > CANVAS_HEIGHT) {
              setMissedCount((prev) => prev + 1);
              if (sessionId && word.wordId) {
                studySessionAPI.addReviewItem(sessionId, word.wordId, false).catch(() => {});
              }
              setLives((prev) => {
                const newLives = prev - 1;
                if (newLives <= 0) {
                  handleGameOver();
                }
                return newLives;
              });
              return false;
            }
            return true;
          });

        // Draw words
        ctx.font = `bold ${FONT_SIZE}px 'Arial', sans-serif`;
        ctx.fillStyle = '#1e40af';
        ctx.textAlign = 'center';
        ctx.shadowColor = 'rgba(0, 0, 0, 0.3)';
        ctx.shadowBlur = 5;
        ctx.shadowOffsetX = 2;
        ctx.shadowOffsetY = 2;

        updatedWords.forEach((word) => {
          const textWidth = ctx.measureText(word.word).width;
          
          // Draw background box
          ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
          ctx.fillRect(word.x - textWidth / 2 - 10, word.y - FONT_SIZE, textWidth + 20, FONT_SIZE + 5);
          
          // Draw border
          if (word.y > CANVAS_HEIGHT - 100) {
            ctx.strokeStyle = '#dc2626';
            ctx.lineWidth = 3;
          } else {
            ctx.strokeStyle = '#0369a1';
            ctx.lineWidth = 2;
          }
          ctx.strokeRect(word.x - textWidth / 2 - 10, word.y - FONT_SIZE, textWidth + 20, FONT_SIZE + 5);

          // Draw word
          ctx.fillStyle = word.y > CANVAS_HEIGHT - 100 ? '#dc2626' : '#1e40af';
          ctx.font = `bold ${FONT_SIZE}px 'Arial', sans-serif`;
          ctx.fillText(word.word, word.x, word.y);
        });

        return updatedWords;
      });
    }, 50);

    return () => {
      if (gameLoopRef.current) clearInterval(gameLoopRef.current);
    };
  }, [gameState, handleGameOver]);

  // Handle input
  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setCurrentInput(e.target.value);
  };

  const handleKeyPress = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter' || gameState !== 'playing') return;

    const input = currentInput.trim();
    if (!input) return;

    // Find matching word
    const matchingWordIndex = fallingWords.findIndex(
      (word) => word.word.toLowerCase() === input.toLowerCase()
    );

    if (matchingWordIndex !== -1) {
      // Correct!
      const removedWord = fallingWords[matchingWordIndex];
      const points = Math.max(10, Math.floor(100 * (1 - removedWord.y / CANVAS_HEIGHT)));
      setScore((prev) => prev + points);
      setCorrectCount((prev) => prev + 1);
      setFeedback('✓ সঠিক! +' + points);
      if (sessionId && removedWord.wordId) {
        studySessionAPI.addReviewItem(sessionId, removedWord.wordId, true).catch(() => {});
      }
      setFallingWords((prev) => prev.filter((_, i) => i !== matchingWordIndex));
      setCurrentInput('');

      setTimeout(() => setFeedback(''), 500);
    } else {
      // Wrong
      setFeedback('✗ ভুল শব্দ');
      setCurrentInput('');

      setTimeout(() => setFeedback(''), 1000);
    }

    inputRef.current?.focus();
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 via-cyan-50 to-blue-100 p-4 md:p-8">
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <div className="mb-8">
          <h1 className="text-4xl md:text-5xl font-bold text-blue-900 mb-2">বাংলা টাইপিং গেম</h1>
          <p className="text-blue-700 text-lg">ওপর থেকে পড়ে আসা শব্দগুলি টাইপ করুন তার আগে তা নিচে পৌঁছায়!</p>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-8">
          <Card className="bg-white shadow-md">
            <CardContent className="pt-4 text-center">
              <p className="text-sm text-gray-600 font-semibold">স্কোর</p>
              <p className="text-4xl font-bold text-blue-600">{score}</p>
            </CardContent>
          </Card>
          <Card className="bg-white shadow-md">
            <CardContent className="pt-4 text-center">
              <p className="text-sm text-gray-600 font-semibold">সঠিক</p>
              <p className="text-4xl font-bold text-green-600">{correctCount}</p>
            </CardContent>
          </Card>
          <Card className="bg-white shadow-md">
            <CardContent className="pt-4 text-center">
              <p className="text-sm text-gray-600 font-semibold">মিস</p>
              <p className="text-4xl font-bold text-red-600">{missedCount}</p>
            </CardContent>
          </Card>
          <Card className="bg-white shadow-md">
            <CardContent className="pt-4 text-center">
              <p className="text-sm text-gray-600 font-semibold">জীবন</p>
              <p className="text-3xl font-bold text-orange-600">{"❤️ ".repeat(lives)}</p>
            </CardContent>
          </Card>
        </div>

        {/* Game */}
        {gameState === 'ready' && (
          <Card className="shadow-2xl">
            <CardContent className="pt-12 pb-12 text-center">
              <h2 className="text-4xl font-bold text-gray-900 mb-4">বাংলা টাইপিং গেম শুরু করুন</h2>
              <p className="text-gray-600 mb-8 text-lg max-w-2xl mx-auto">
                পড়ে আসা বাংলা শব্দগুলি দ্রুত টাইপ করুন এবং তা নিচে পৌঁছানোর আগে সম্পূর্ণ করুন। 
                প্রতিটি সঠিক উত্তরে পয়েন্ট পাবেন। তবে ৩টি ভুল হলে গেম শেষ!
              </p>

              <div className="mb-8">
                <label className="block text-lg font-semibold mb-4 text-gray-700">অসুবিধা স্তর বেছে নিন:</label>
                <div className="flex gap-3 justify-center flex-wrap">
                  {(['easy', 'medium', 'hard'] as const).map((level) => (
                    <Button
                      key={level}
                      onClick={() => setDifficulty(level)}
                      variant={difficulty === level ? 'default' : 'outline'}
                      className="px-6 py-3 text-lg capitalize"
                    >
                      {level === 'easy' ? '🟢 সহজ' : level === 'medium' ? '🟡 মধ্যম' : '🔴 কঠিন'}
                    </Button>
                  ))}
                </div>
              </div>

              <Button onClick={startGame} size="lg" className="gap-2 text-lg px-8 py-6">
                🎮 গেম শুরু করুন
              </Button>
            </CardContent>
          </Card>
        )}

        {gameState === 'playing' && (
          <>
            <Card className="mb-6 shadow-2xl border-2 border-blue-300 overflow-hidden">
              <CardContent className="pt-0 pb-0 p-0 bg-white">
                <canvas
                  ref={canvasRef}
                  width={CANVAS_WIDTH}
                  height={CANVAS_HEIGHT}
                  className="w-full block"
                />
              </CardContent>
            </Card>

            <Card className="shadow-2xl">
              <CardContent className="pt-6">
                <div className="mb-4">
                  <label className="block text-sm font-semibold text-gray-700 mb-2">
                    বাংলা শব্দ টাইপ করুন এবং Enter চাপুন:
                  </label>
                  <input
                    ref={inputRef}
                    type="text"
                    value={currentInput}
                    onChange={handleInputChange}
                    onKeyPress={handleKeyPress}
                    placeholder="এখানে বাংলা শব্দ লিখুন..."
                    className="w-full px-4 py-4 text-xl border-3 border-blue-300 rounded-lg focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-200 font-semibold"
                    autoFocus
                  />
                </div>

                <div className="text-center">
                  {feedback && (
                    <p
                      className={`text-2xl font-bold transition-all ${
                        feedback.includes('✓') ? 'text-green-600 scale-110' : 'text-red-600 animate-pulse'
                      }`}
                    >
                      {feedback}
                    </p>
                  )}
                </div>

                <div className="text-sm text-blue-600 text-center mt-4 font-semibold">
                  💡 টিপস: শব্দটি দ্রুত লিখুন যখন উপরে থাকে - বেশি পয়েন্ট পাবেন!
                </div>
              </CardContent>
            </Card>
          </>
        )}

        {gameState === 'gameover' && (
          <Card className="shadow-2xl">
            <CardContent className="pt-12 pb-12 text-center">
              <h2 className="text-5xl font-bold text-red-600 mb-2">🎮 গেম ওভার!</h2>
              <p className="text-gray-600 text-lg mb-8">আপনার পারফরম্যান্স দেখুন</p>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
                <div className="bg-blue-50 p-8 rounded-lg border-2 border-blue-200">
                  <p className="text-sm text-gray-600 font-semibold mb-2">চূড়ান্ত স্কোর</p>
                  <p className="text-5xl font-bold text-blue-600">{score}</p>
                </div>
                <div className="bg-green-50 p-8 rounded-lg border-2 border-green-200">
                  <p className="text-sm text-gray-600 font-semibold mb-2">সঠিক উত্তর</p>
                  <p className="text-5xl font-bold text-green-600">{correctCount}</p>
                </div>
                <div className="bg-red-50 p-8 rounded-lg border-2 border-red-200">
                  <p className="text-sm text-gray-600 font-semibold mb-2">মিস করা</p>
                  <p className="text-5xl font-bold text-red-600">{missedCount}</p>
                </div>
              </div>

              <div className="bg-gradient-to-r from-yellow-50 to-orange-50 p-6 rounded-lg mb-8 border-2 border-yellow-200">
                <p className="text-gray-700 text-lg mb-2">সাফল্যের হার</p>
                <p className="text-5xl font-bold text-orange-600">
                  {correctCount + missedCount > 0
                    ? ((correctCount / (correctCount + missedCount)) * 100).toFixed(1)
                    : 0}%
                </p>
              </div>

              <div className="flex gap-3 justify-center">
                <Button onClick={startGame} size="lg" className="gap-2 text-lg px-8 py-6">
                  <RotateCcw size={24} />
                  আবার খেলুন
                </Button>
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
