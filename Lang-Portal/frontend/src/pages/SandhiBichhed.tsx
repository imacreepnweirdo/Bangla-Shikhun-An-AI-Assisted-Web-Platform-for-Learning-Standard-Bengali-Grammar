import React, { useState, useEffect } from 'react';
import apiClient from '@/lib/apiClient';

// Types for our exercise system
type ExerciseType = 'TYPE_INPUT' | 'MULTIPLE_CHOICE' | 'MATCHING';

interface Exercise {
  id: number;
  type: ExerciseType;
  question: string;
  correctAnswer: string;
  options?: string[];
  leftItems?: string[];
  rightItems?: string[];
  matches?: {[key: string]: string};
  formula?: string;
  example?: string;
  category?: string;
  description?: string;
}

const SandhiBichhed = () => {
  // Game state
  const [streak, setStreak] = useState(5);
  const [xp, setXp] = useState(120);
  const [progress, setProgress] = useState(40);
  const [feedback, setFeedback] = useState<null | 'correct' | 'wrong'>(null);
  const [currentExercise, setCurrentExercise] = useState<Exercise | null>(null);
  const [userAnswer, setUserAnswer] = useState('');
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [matchedPairs, setMatchedPairs] = useState<{[key: number]: number}>({});
  const [activeLeftIndex, setActiveLeftIndex] = useState<number | null>(null);
  const [showResult, setShowResult] = useState(false);
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [shuffledExercises, setShuffledExercises] = useState<Exercise[]>([]);
  const [currentExerciseIndex, setCurrentExerciseIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const parseMatchingAnswer = (answer: string): Record<string, string> => {
    // Accept common formats like "1-A, 2-B, 3-C" (commas optional)
    const out: Record<string, string> = {};
    const raw = (answer || '').trim();
    if (!raw) return out;
    const parts = raw.split(',').map((p) => p.trim()).filter(Boolean);
    for (const part of parts) {
      const m = part.match(/^(\d+)\s*(?:-|:|=)\s*([A-Za-z])$/);
      if (m) out[m[1]] = m[2].toUpperCase();
    }
    return out;
  };

  const isMatchingComplete = (exercise: Exercise | null, pairs: {[key: number]: number}) => {
    if (!exercise || exercise.type !== 'MATCHING') return true;
    const leftCount = exercise.leftItems?.length ?? 0;
    if (leftCount === 0) return false;
    for (let i = 0; i < leftCount; i++) {
      if (pairs[i] === undefined || pairs[i] === null) return false;
    }
    return true;
  };

  const getRightIndexToLeftIndex = (pairs: {[key: number]: number}) => {
    const map: {[key: number]: number} = {};
    Object.entries(pairs).forEach(([leftStr, right]) => {
      const left = Number(leftStr);
      if (Number.isFinite(left) && typeof right === 'number') {
        map[right] = left;
      }
    });
    return map;
  };

  const handleTapLeft = (leftIndex: number) => {
    if (!currentExercise || currentExercise.type !== 'MATCHING' || showResult) return;

    // If already paired, tapping again unpairs.
    if (matchedPairs[leftIndex] !== undefined) {
      setMatchedPairs((prev) => {
        const next = { ...prev };
        delete next[leftIndex];
        return next;
      });
      setActiveLeftIndex(null);
      return;
    }

    setActiveLeftIndex((prev) => (prev === leftIndex ? null : leftIndex));
  };

  const handleTapRight = (rightIndex: number) => {
    if (!currentExercise || currentExercise.type !== 'MATCHING' || showResult) return;
    if (activeLeftIndex === null) {
      // If right is already paired, allow unpairing by tapping it.
      const rightToLeft = getRightIndexToLeftIndex(matchedPairs);
      const pairedLeft = rightToLeft[rightIndex];
      if (pairedLeft !== undefined) {
        setMatchedPairs((prev) => {
          const next = { ...prev };
          delete next[pairedLeft];
          return next;
        });
      }
      return;
    }

    setMatchedPairs((prev) => {
      const next = { ...prev };

      // If this right item is already used by another left, unpair that left first.
      const rightToLeft = getRightIndexToLeftIndex(prev);
      const existingLeft = rightToLeft[rightIndex];
      if (existingLeft !== undefined) {
        delete next[existingLeft];
      }

      next[activeLeftIndex] = rightIndex;
      return next;
    });
    setActiveLeftIndex(null);
  };

  // Fisher-Yates shuffle algorithm
  const shuffleArray = (array: Exercise[]): Exercise[] => {
    const shuffled = [...array];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    return shuffled;
  };

  // Fetch exercises from backend
  useEffect(() => {
    const fetchExercises = async () => {
      try {
        setLoading(true);
        const response = await apiClient.get('/api/sandhi/exercises');
        const data = response.data;
        if (data.status === 'success') {
          setExercises(data.exercises);
          // Shuffle the exercises and set up deck
          const shuffled = shuffleArray(data.exercises);
          setShuffledExercises(shuffled);
          // Set first exercise from shuffled deck
          if (shuffled.length > 0) {
            setCurrentExercise(shuffled[0]);
            setCurrentExerciseIndex(0);
          }
        } else {
          throw new Error('Failed to fetch exercises');
        }
      } catch (err) {
        const errorMsg = (err as Error).message;
        setError(errorMsg);
        console.error('Error fetching exercises:', errorMsg);
      } finally {
        setLoading(false);
      }
    };

    fetchExercises();
  }, []);

  const handleAnswer = (isCorrect: boolean) => {
    setFeedback(isCorrect ? 'correct' : 'wrong');
    setShowResult(true);
    
    if (isCorrect) {
      setXp(xp + 10);
      setStreak(streak + 1);
      setProgress(Math.min(100, progress + 20));
    } else {
      setStreak(0);
    }
  };

  const handleSubmit = () => {
    if (!currentExercise) return;

    let isCorrect = false;

    switch (currentExercise.type) {
      case 'MULTIPLE_CHOICE':
        isCorrect = selectedOption !== null && 
                   currentExercise.options?.[selectedOption] === currentExercise.correctAnswer;
        break;
      case 'TYPE_INPUT':
        isCorrect = userAnswer.toLowerCase().trim() === currentExercise.correctAnswer.toLowerCase();
        break;
      case 'MATCHING':
        {
          const expected = currentExercise.matches ?? parseMatchingAnswer(currentExercise.correctAnswer);
          const leftCount = currentExercise.leftItems?.length ?? 0;
          const userMap: Record<string, string> = {};
          for (let leftIdx = 0; leftIdx < leftCount; leftIdx++) {
            const rightIdx = matchedPairs[leftIdx];
            if (typeof rightIdx !== 'number') continue;
            userMap[String(leftIdx + 1)] = String.fromCharCode(65 + rightIdx);
          }

          const allAnswered = leftCount > 0 && Object.keys(userMap).length === leftCount;
          const allMatch = Object.entries(expected).every(([k, v]) => userMap[k] === String(v).toUpperCase());
          isCorrect = allAnswered && allMatch;
        }
        break;
    }

    handleAnswer(isCorrect);
  };

  const handleContinue = () => {
    // Move to next exercise in shuffled deck
    const nextIndex = (currentExerciseIndex + 1) % shuffledExercises.length;
    setCurrentExerciseIndex(nextIndex);
    setCurrentExercise(shuffledExercises[nextIndex]);
    
    // Reset state
    setFeedback(null);
    setUserAnswer('');
    setSelectedOption(null);
    setMatchedPairs({});
    setActiveLeftIndex(null);
    setShowResult(false);
  };

  const renderExercise = () => {
    if (!currentExercise) return null;

    switch (currentExercise.type) {
      case 'MULTIPLE_CHOICE':
        return (
          <div className="space-y-3">
            {currentExercise.options?.map((option, index) => (
              <button
                key={index}
                onClick={() => setSelectedOption(index)}
                disabled={showResult}
                className={`w-full p-4 border-2 rounded-xl transition-all text-left font-medium
                  ${selectedOption === index 
                    ? 'border-indigo-500 bg-indigo-50' 
                    : 'border-gray-200 hover:bg-blue-50'}
                  ${showResult && option === currentExercise.correctAnswer
                    ? 'border-green-500 bg-green-50'
                    : ''}
                  ${showResult && selectedOption === index && option !== currentExercise.correctAnswer
                    ? 'border-red-500 bg-red-50'
                    : ''}
                `}
              >
                {option}
              </button>
            ))}
          </div>
        );

      case 'TYPE_INPUT':
        return (
          <div className="space-y-4">
            <input
              type="text"
              value={userAnswer}
              onChange={(e) => setUserAnswer(e.target.value)}
              placeholder="????? ????? ?????..."
              disabled={showResult}
              className="w-full p-4 border-2 border-blue-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 text-lg bg-blue-50 focus:bg-blue-100 transition-colors duration-200"
              onKeyPress={(e) => e.key === 'Enter' && handleSubmit()}
            />
          </div>
        );

      case 'MATCHING':
        return (
          <div className="space-y-6">
            <div className="bg-gradient-to-r from-blue-50 to-indigo-50 p-4 rounded-2xl border border-blue-100">
              <p className="text-sm text-gray-700">
                বাম দিকের সূত্রে ট্যাপ করুন, তারপর ডান দিকের উদাহরণে ট্যাপ করে মিলিয়ে দিন। জোড়া খুলতে আবার ট্যাপ করুন।
              </p>
            </div>
            <div className="grid grid-cols-2 gap-6 mb-6">
              <div className="bg-white p-4 rounded-xl border border-gray-200">
                <p className="font-semibold text-gray-700 mb-3">Rules/Items:</p>
                <div className="space-y-2">
                  {currentExercise.leftItems?.map((item, index) => {
                    const pairedRight = matchedPairs[index];
                    const isActive = activeLeftIndex === index;
                    const hasPair = pairedRight !== undefined;

                    let resultClass = '';
                    if (showResult) {
                      const expected = currentExercise.matches ?? parseMatchingAnswer(currentExercise.correctAnswer);
                      const expectedLetter = expected[String(index + 1)];
                      const expectedRight = typeof expectedLetter === 'string'
                        ? expectedLetter.toUpperCase().charCodeAt(0) - 65
                        : null;
                      const isThisCorrect = expectedRight !== null && pairedRight === expectedRight;
                      resultClass = isThisCorrect ? 'border-green-500 bg-green-50' : 'border-red-500 bg-red-50';
                    }

                    return (
                      <button
                        key={index}
                        type="button"
                        onClick={() => handleTapLeft(index)}
                        disabled={showResult}
                        className={[
                          'w-full p-3 border-2 rounded-xl transition-all text-left font-medium flex items-center gap-3',
                          showResult
                            ? resultClass
                            : isActive
                              ? 'border-indigo-500 bg-indigo-50'
                              : hasPair
                                ? 'border-indigo-200 bg-indigo-50/50 hover:bg-indigo-50'
                                : 'border-gray-200 hover:bg-blue-50',
                          showResult ? 'cursor-default' : '',
                        ].join(' ')}
                      >
                        <span className="bg-indigo-100 text-indigo-700 w-7 h-7 rounded-full flex items-center justify-center text-sm font-semibold">
                          {index + 1}
                        </span>
                        <span className="text-gray-800 flex-1">{item}</span>
                        {hasPair && (
                          <span className="text-sm font-semibold text-indigo-700">
                            {String.fromCharCode(65 + pairedRight)}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="bg-white p-4 rounded-xl border border-gray-200">
                <p className="font-semibold text-gray-700 mb-3">Options:</p>
                <div className="space-y-2">
                  {currentExercise.rightItems?.map((item, index) => {
                    const rightToLeft = getRightIndexToLeftIndex(matchedPairs);
                    const pairedLeft = rightToLeft[index];
                    const isPaired = pairedLeft !== undefined;

                    let resultClass = '';
                    if (showResult) {
                      const expected = currentExercise.matches ?? parseMatchingAnswer(currentExercise.correctAnswer);
                      const expectedLetter = expected[String((pairedLeft ?? -999) + 1)];
                      const expectedRight = typeof expectedLetter === 'string'
                        ? expectedLetter.toUpperCase().charCodeAt(0) - 65
                        : null;
                      const isThisCorrect = expectedRight !== null && expectedRight === index && pairedLeft !== undefined;
                      resultClass = isThisCorrect ? 'border-green-500 bg-green-50' : (isPaired ? 'border-red-500 bg-red-50' : 'border-gray-200');
                    }

                    return (
                      <button
                        key={index}
                        type="button"
                        onClick={() => handleTapRight(index)}
                        disabled={showResult}
                        className={[
                          'w-full p-3 border-2 rounded-xl transition-all text-left font-medium flex items-center gap-3',
                          showResult
                            ? resultClass
                            : isPaired
                              ? 'border-green-200 bg-green-50/50 hover:bg-green-50'
                              : 'border-gray-200 hover:bg-blue-50',
                          showResult ? 'cursor-default' : '',
                        ].join(' ')}
                      >
                        <span className="bg-green-100 text-green-700 w-7 h-7 rounded-full flex items-center justify-center text-sm font-semibold">
                          {String.fromCharCode(65 + index)}
                        </span>
                        <span className="text-gray-800 flex-1">{item}</span>
                        {isPaired && (
                          <span className="text-sm font-semibold text-gray-600">
                            {pairedLeft + 1}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        );

      default:
        return null;
    }
  };

  // Loading state
  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-50 to-blue-50 p-6 flex flex-col items-center justify-center">
        <div className="text-center">
          <div className="text-2xl font-bold text-gray-800 mb-4">Loading...</div>
          <div className="text-gray-600">Fetching exercises...</div>
        </div>
      </div>
    );
  }

  // Error state
  if (error) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-50 to-blue-50 p-6 flex flex-col items-center justify-center">
        <div className="text-center">
          <div className="text-2xl font-bold text-red-800 mb-4">Error</div>
          <div className="text-red-600">{error}</div>
        </div>
      </div>
    );
  }

  // No exercises state
  if (exercises.length === 0) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-50 to-blue-50 p-6 flex flex-col items-center justify-center">
        <div className="text-center">
          <div className="text-2xl font-bold text-gray-800 mb-4">No Exercises Available</div>
          <div className="text-gray-600">Please try again later.</div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-blue-50 p-6 flex flex-col items-center">
      {/* Header with Progress and Stats */}
      <div className="w-full max-w-2xl mb-8">
        <div className="bg-white/80 backdrop-blur-sm rounded-2xl p-4 shadow-lg border border-white/20">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <span className="text-2xl">{'\ud83d\udd25'}</span>
              <span className="font-bold text-lg">{streak} দিনের ধারা</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-2xl">{'\ud83d\udc8e'}</span>
              <span className="font-bold text-lg">{xp} পয়েন্ট</span>
            </div>
          </div>
          <div className="w-full bg-gray-200 rounded-full h-3">
            <div 
              className="bg-gradient-to-r from-green-400 to-green-600 h-3 rounded-full transition-all"
              style={{ width: `${progress}%` }}
            ></div>
          </div>
          <p className="text-center text-sm text-gray-600 mt-2">অগ্রগতি</p>
        </div>
      </div>

      {/* Main Exercise Card */}
      <div className="bg-white/90 backdrop-blur-md p-8 rounded-3xl shadow-2xl w-full max-w-2xl border border-white/30">
        <div className="mb-6">
          <div className="flex items-center justify-between mb-4">
            <span className="bg-indigo-100 text-indigo-700 px-3 py-1 rounded-full text-sm font-semibold">
              {currentExercise?.type === 'MULTIPLE_CHOICE' ? 'বহুনির্বাচনী' : currentExercise?.type === 'TYPE_INPUT' ? 'টাইপ ইনপুট' : currentExercise?.type.replace('_', ' ')}
            </span>
            <span className="text-gray-500 text-sm">Question {currentExerciseIndex + 1} of {shuffledExercises.length}</span>
          </div>
          <h2 className="text-2xl font-bold text-gray-800 mb-2">Sandhi Practice</h2>
          {currentExercise?.category && (
            <p className="text-sm text-gray-600 mb-2">Category: {currentExercise.category}</p>
          )}
          {currentExercise?.formula && (
            <p className="text-sm text-indigo-600 mb-2">Formula: {currentExercise.formula}</p>
          )}
        </div>
        <div className="bg-gradient-to-r from-blue-50 to-indigo-50 p-6 rounded-2xl text-xl text-center mb-8 font-semibold border border-blue-100">
          {currentExercise?.question}
        </div>
        
        {renderExercise()}

        {!showResult && (
          <button
            onClick={handleSubmit}
            disabled={
              (currentExercise?.type === 'MULTIPLE_CHOICE' && selectedOption === null) ||
              (currentExercise?.type === 'TYPE_INPUT' && !userAnswer.trim()) ||
              (currentExercise?.type === 'MATCHING' && !isMatchingComplete(currentExercise, matchedPairs))
            }
            className="w-full mt-6 bg-gradient-to-r from-indigo-500 to-purple-600 text-white p-4 rounded-xl font-semibold text-lg
                     hover:from-indigo-600 hover:to-purple-700 transition-all duration-200 shadow-lg
                     disabled:opacity-50 disabled:cursor-not-allowed"
          >
            উত্তর যাচাই করুন
          </button>
        )}
      </div>

      {/* Feedback Bar */}
      {feedback && (
        <div className={`fixed bottom-0 w-full p-6 text-center font-bold text-lg transition-all duration-300
          ${feedback === 'correct' 
            ? 'bg-gradient-to-r from-green-500 to-emerald-600 text-white' 
            : 'bg-gradient-to-r from-red-500 to-pink-600 text-white'}`}
        >
          <div className="max-w-2xl mx-auto">
            {feedback === 'correct' 
              ? 'সঠিক হয়েছে! \ud83c\udf89' 
              : 'সঠিক হয়নি। আবার চেষ্টা করুন! \ud83d\udcaa'
            }
            {showResult && (
              <button 
                onClick={handleContinue}
                className="ml-4 underline hover:no-underline transition-all"
              >
                চালিয়ে যান
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default SandhiBichhed;
