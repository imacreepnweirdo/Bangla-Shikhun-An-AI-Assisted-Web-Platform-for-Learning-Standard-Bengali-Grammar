import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import { Card, CardContent, CardHeader } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Progress } from '@/components/ui/Progress';
import Banner from '@/components/Banner';
import { grammarLessonAPI } from '@/lib/api';
import type { GrammarLesson, GrammarLessonPractice, GrammarLessonTerm } from '@/types';

type FlashcardStep = {
  type: 'flashcard';
  term: GrammarLessonTerm;
};

type MCQStep = {
  type: 'mcq';
  term: GrammarLessonTerm;
  options: string[];
  answer: string;
};

type FillStep = {
  type: 'fill';
  prompt: string;
  answerHint?: string;
};

type LessonStep = FlashcardStep | MCQStep | FillStep;

const shuffleArray = <T,>(items: T[]): T[] => {
  const array = [...items];
  for (let i = array.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [array[i], array[j]] = [array[j], array[i]];
  }
  return array;
};

const buildMCQSteps = (terms: GrammarLessonTerm[]) => {
  const candidates = terms.slice(0, Math.min(4, terms.length));
  return candidates.map((term) => {
    const distractors = terms
      .filter((other) => other.bangla !== term.bangla && other.english)
      .map((other) => other.english)
      .slice(0, 3);

    return {
      type: 'mcq' as const,
      term,
      options: shuffleArray([term.english, ...distractors].slice(0, 4)),
      answer: term.english,
    };
  });
};

const buildFillSteps = (practice: GrammarLessonPractice[]) => {
  return practice.slice(0, 3).map((item) => ({
    type: 'fill' as const,
    prompt: item.prompt,
    answerHint: item.answer_hint,
  }));
};

export default function GrammarLesson() {
  const navigate = useNavigate();
  const { groupId } = useParams<{ groupId: string }>();
  const [lesson, setLesson] = useState<GrammarLesson | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [stepIndex, setStepIndex] = useState(0);
  const [showAnswer, setShowAnswer] = useState(false);
  const [selectedOption, setSelectedOption] = useState<string | null>(null);
  const [fillAnswer, setFillAnswer] = useState('');
  const [feedback, setFeedback] = useState<string>('');

  useEffect(() => {
    const loadLesson = async () => {
      if (!groupId) {
        setError('Invalid lesson group');
        setLoading(false);
        return;
      }

      try {
        const data = await grammarLessonAPI.getByGroupId(Number(groupId));
        setLesson(data);
      } catch (err: any) {
        console.error(err);
        setError(err?.response?.data?.error || err?.message || 'Unable to load lesson.');
      } finally {
        setLoading(false);
      }
    };

    loadLesson();
  }, [groupId]);

  const steps: LessonStep[] = useMemo(() => {
    if (!lesson) return [];

    const flashcards: FlashcardStep[] = lesson.terms.map((term) => ({ type: 'flashcard', term }));
    const mcqs = buildMCQSteps(lesson.terms);
    const fills = buildFillSteps(lesson.practice);

    return [...flashcards, ...mcqs, ...fills];
  }, [lesson]);

  const currentStep = steps[stepIndex];
  const isComplete = lesson && steps.length > 0 && stepIndex >= steps.length;
  const progressValue = lesson ? Math.min(steps.length ? stepIndex : 0, steps.length) : 0;

  const resetStepState = () => {
    setShowAnswer(false);
    setSelectedOption(null);
    setFillAnswer('');
    setFeedback('');
  };

  const goNext = () => {
    resetStepState();
    setStepIndex((prev) => Math.min(prev + 1, steps.length));
  };

  const goBack = () => {
    resetStepState();
    setStepIndex((prev) => Math.max(prev - 1, 0));
  };

  const handleOptionSelect = (option: string) => {
    setSelectedOption(option);
    const correct = currentStep && currentStep.type === 'mcq' && option === currentStep.answer;
    setFeedback(correct ? 'Correct!' : 'Try again');
  };

  const handleFillSubmit = () => {
    if (!currentStep || currentStep.type !== 'fill') return;
    const normalized = fillAnswer.trim().toLowerCase();
    const isCorrect = currentStep.answerHint
      ? normalized.includes(currentStep.answerHint.trim().toLowerCase())
      : normalized.length > 0;

    setFeedback(isCorrect ? 'Nice! That looks right.' : 'Keep trying — check the hint and try again.');
  };

  if (loading) {
    return (
      <div className="max-w-6xl mx-auto px-4 md:px-6 py-10">
        <Card>
          <CardContent className="space-y-4">
            <div className="h-6 w-3/5 rounded bg-gray-200 animate-pulse" />
            <div className="h-5 w-2/5 rounded bg-gray-200 animate-pulse" />
            <div className="h-72 rounded bg-gray-200 animate-pulse" />
          </CardContent>
        </Card>
      </div>
    );
  }

  if (error || !lesson) {
    return (
      <div className="max-w-5xl mx-auto px-4 md:px-6 py-10">
        <Card>
          <CardContent className="space-y-4 text-center">
            <h2 className="text-xl font-semibold text-gray-900">Unable to load lesson</h2>
            <p className="text-gray-600">{error || 'Lesson data is unavailable at this time.'}</p>
            <Button onClick={() => navigate('/study_activities')}>Back to Lessons</Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (isComplete) {
    return (
      <div className="max-w-6xl mx-auto px-4 md:px-6 py-10">
        <Banner title={lesson.group.title} subtitle="পাঠ সম্পন্ন হয়েছে!" />
        <Card className="mt-6">
          <CardContent className="space-y-4 text-center">
            <p className="text-gray-700">চমৎকার — আপনি পাঠ অনুশীলন সম্পন্ন করেছেন।</p>
            <div className="flex flex-col gap-3 sm:flex-row justify-center">
              <Button onClick={() => { setStepIndex(0); resetStepState(); }}>আবার অনুশীলন করুন</Button>
              <Link to="/study_activities">
                <Button variant="outline">পাঠ তালিকায় ফিরে যান</Button>
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 md:px-6 py-10">
      <Banner title={lesson.group.title} subtitle={lesson.group.objective} />
      <div className="mt-6 grid gap-6 lg:grid-cols-[2fr_1fr]">
        <div>
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs uppercase tracking-[0.2em] text-bengal-600">Lesson</p>
                  <h2 className="text-2xl font-semibold text-gray-900">{lesson.group.title}</h2>
                </div>
                <span className="rounded-full bg-bengal-100 px-3 py-1 text-sm font-medium text-bengal-700">
                  {lesson.group.words_count} terms
                </span>
              </div>
            </CardHeader>

            <CardContent className="space-y-6">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-4 text-sm text-gray-600">
                  <span>Step {stepIndex + 1} of {steps.length}</span>
                  <span>{currentStep?.type === 'flashcard' ? 'Flashcard' : currentStep?.type === 'mcq' ? 'Multiple choice' : 'Fill in the blank'}</span>
                </div>
                <Progress value={progressValue} max={steps.length} />
              </div>

              <div className="space-y-4">
                {currentStep?.type === 'flashcard' && (
                  <div className="rounded-3xl border border-gray-200 bg-white p-6 shadow-sm">
                    <p className="text-sm uppercase tracking-[0.2em] text-gray-500">Flashcard</p>
                    <div className="mt-4 space-y-2">
                      <p className="text-3xl font-semibold text-gray-900">{currentStep.term.bangla}</p>
                      <p className="text-lg text-gray-600">{currentStep.term.banglish}</p>
                      <Button variant="outline" size="sm" onClick={() => setShowAnswer((prev) => !prev)}>
                        {showAnswer ? 'Hide meaning' : 'Show meaning'}
                      </Button>
                      {showAnswer && (
                        <div className="rounded-2xl bg-gray-50 p-4 text-gray-700">
                          <p className="font-medium">Meaning</p>
                          <p>{currentStep.term.english}</p>
                          {currentStep.term.part_of_speech && (
                            <p className="text-sm text-gray-500">{currentStep.term.part_of_speech}</p>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {currentStep?.type === 'mcq' && (
                  <div className="rounded-3xl border border-gray-200 bg-white p-6 shadow-sm">
                    <p className="text-sm uppercase tracking-[0.2em] text-gray-500">Practice</p>
                    <div className="mt-4">
                      <p className="text-xl font-semibold text-gray-900">
                        What is the best meaning of "{currentStep.term.bangla}"?
                      </p>
                      <div className="mt-5 grid gap-3">
                        {currentStep.options.map((option) => {
                          const isSelected = selectedOption === option;
                          const correct = currentStep.answer === option;
                          return (
                            <button
                              key={option}
                              type="button"
                              onClick={() => handleOptionSelect(option)}
                              className={`w-full rounded-2xl border px-4 py-3 text-left transition ${isSelected ? 'border-bengal-500 bg-bengal-50' : 'border-gray-200 bg-white hover:border-gray-300'} ${selectedOption && correct ? 'ring-2 ring-emerald-200' : ''}`}
                            >
                              {option}
                            </button>
                          );
                        })}
                      </div>
                      {feedback && <p className="mt-4 text-sm text-gray-700">{feedback}</p>}
                    </div>
                  </div>
                )}

                {currentStep?.type === 'fill' && (
                  <div className="rounded-3xl border border-gray-200 bg-white p-6 shadow-sm">
                    <p className="text-sm uppercase tracking-[0.2em] text-gray-500">Fill in the blank</p>
                    <div className="mt-4 space-y-4">
                      <p className="text-xl font-semibold text-gray-900">{currentStep.prompt}</p>
                      <textarea
                        value={fillAnswer}
                        onChange={(event) => setFillAnswer(event.target.value)}
                        rows={4}
                        className="w-full rounded-2xl border border-gray-200 bg-gray-50 px-4 py-3 text-gray-900 outline-none focus:border-bengal-500 focus:bg-white"
                        placeholder="Write your answer here"
                      />
                      <div className="flex flex-wrap gap-3">
                        <Button onClick={handleFillSubmit} size="sm">Check answer</Button>
                        {currentStep.answerHint && (
                          <span className="text-sm text-gray-500">Hint: {currentStep.answerHint}</span>
                        )}
                      </div>
                      {feedback && <p className="text-sm text-gray-700">{feedback}</p>}
                    </div>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          <div className="mt-6 flex flex-col gap-3 sm:flex-row">
            <Button onClick={goBack} variant="outline" disabled={stepIndex === 0}>Previous</Button>
            <Button onClick={goNext} className="flex-1">{stepIndex + 1 === steps.length ? 'Finish Lesson' : 'Next'}</Button>
          </div>

          <Card className="mt-6 bg-bengal-50 border-bengal-100">
            <CardContent>
              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <p className="text-sm text-gray-500">Term count</p>
                  <p className="font-semibold text-gray-900">{lesson.terms.length}</p>
                </div>
                <div>
                  <p className="text-sm text-gray-500">Practice items</p>
                  <p className="font-semibold text-gray-900">{lesson.practice.length}</p>
                </div>
                <div>
                  <p className="text-sm text-gray-500">Source files</p>
                  <p className="font-semibold text-gray-900">{lesson.group.source_files.length}</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <h3 className="text-lg font-semibold text-gray-900">Lesson Summary</h3>
            </CardHeader>
            <CardContent className="space-y-3">
              <p className="text-gray-600">{lesson.group.objective}</p>
              <div className="space-y-2">
                <div className="rounded-2xl bg-white p-4 border border-gray-200">
                  <p className="text-sm text-gray-500">Lesson group</p>
                  <p className="font-medium text-gray-900">{lesson.group.name}</p>
                </div>
                <div className="rounded-2xl bg-white p-4 border border-gray-200">
                  <p className="text-sm text-gray-500">Steps</p>
                  <p className="font-medium text-gray-900">{steps.length}</p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <h3 className="text-lg font-semibold text-gray-900">Lesson goals</h3>
            </CardHeader>
            <CardContent className="space-y-2 text-sm text-gray-600">
              <p>Practice key grammar terms.</p>
              <p>Learn Bengali meanings and structure.</p>
              <p>Build confidence with quick review steps.</p>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
