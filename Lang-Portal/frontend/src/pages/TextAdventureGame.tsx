import { useState } from 'react';
import { Card, CardContent, CardHeader } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Progress } from '@/components/ui/Progress';
import { adventureGame, Scene, Choice, locations, GameItem } from '@/data/textAdventureMissions';
import { ArrowRight, CheckCircle, XCircle, Trophy, RotateCcw, MapPin, Backpack, MessageSquare } from 'lucide-react';

export default function TextAdventureGame() {
  const [currentSceneId, setCurrentSceneId] = useState(1);
  const [currentLocationId, setCurrentLocationId] = useState('desk');
  const [inventory, setInventory] = useState<GameItem[]>([]);
  const [totalXP, setTotalXP] = useState(0);
  const [showExplanation, setShowExplanation] = useState(false);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [isCorrect, setIsCorrect] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [topicsLearned, setTopicsLearned] = useState<string[]>([]);
  const [gameLog, setGameLog] = useState<string[]>([]);

  const currentScene = adventureGame.find(scene => scene.id === currentSceneId);
  const currentLocation = locations.find(loc => loc.id === currentLocationId);
  const progress = Math.min(((currentSceneId - 1) / (adventureGame.length - 1)) * 100, 100);

  const addLog = (message: string) => {
    setGameLog(prev => [...prev.slice(-4), message]);
  };

  const handleChoice = (choice: Choice, index: number) => {
    if (choice.requiresItem && !inventory.find(item => item.id === choice.requiresItem)) {
      addLog('এই কাজের জন্য প্রয়োজনীয় আইটেম নেই!');
      return;
    }

    if (choice.givesItem) {
      const item = currentLocation?.items?.find(i => i.id === choice.givesItem);
      if (item && !inventory.find(i => i.id === choice.givesItem)) {
        setInventory(prev => [...prev, item]);
        addLog(`${item.name} সংগ্রহ করা হলো।`);
      }
    }

    if (choice.removesItem) {
      setInventory(prev => prev.filter(item => item.id !== choice.removesItem));
    }

    if (choice.xpReward) {
      setTotalXP(prev => prev + choice.xpReward!);
    }

    if (choice.topics) {
      setTopicsLearned(prev => [...new Set([...prev, ...choice.topics])]);
    }

    if (choice.action === 'move' && choice.target) {
      setCurrentLocationId(choice.target);
      const targetLocation = locations.find(loc => loc.id === choice.target);
      if (targetLocation) {
        addLog(`${targetLocation.name}-এ চলে গেলেন।`);
      }
    }

    if (choice.nextScene) {
      setCurrentSceneId(choice.nextScene);
      setShowExplanation(false);
      setSelectedOption(null);
    }

    if (choice.action === 'answer') {
      setSelectedOption(index);
      setIsCorrect(choice.isCorrect!);
      setShowExplanation(true);

      if (!choice.isCorrect) {
        addLog('ভুল উত্তর! আবার চেষ্টা করুন।');
      } else {
        addLog('সঠিক উত্তর!');
      }
    }
  };

  const handleRestart = () => {
    setCurrentSceneId(1);
    setCurrentLocationId('desk');
    setInventory([]);
    setTotalXP(0);
    setShowExplanation(false);
    setSelectedOption(null);
    setCompleted(false);
    setTopicsLearned([]);
    setGameLog([]);
  };

  if (!currentScene) {
    return (
      <div className="flex items-center justify-center h-full">
        <p className="text-gray-500">লোড হচ্ছে...</p>
      </div>
    );
  }

  if (currentScene.type === 'ending') {
    return (
      <div className="max-w-2xl mx-auto">
        <Card>
          <CardHeader>
            <div className="flex items-center justify-center mb-4">
              <Trophy className="w-16 h-16 text-yellow-500" />
            </div>
            <h1 className="text-3xl font-bold text-center text-bengal-600">
              অভিনন্দন!
            </h1>
            <p className="text-center text-gray-600 mt-2">
              আপনি সফলভাবে সহকারী সম্পাদক হয়েছেন
            </p>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="bg-gradient-to-r from-bengal-50 to-indigo-50 p-6 rounded-lg">
              <div className="text-center">
                <p className="text-sm text-gray-600 mb-2">মোট XP</p>
                <p className="text-4xl font-bold text-bengal-600">{totalXP}</p>
              </div>
            </div>

            <div className="space-y-3">
              <h3 className="font-semibold text-gray-700">শেখা বিষয়:</h3>
              <div className="flex flex-wrap gap-2">
                {topicsLearned.map((topic, index) => (
                  <span
                    key={index}
                    className="px-3 py-1 bg-emerald-100 text-emerald-700 rounded-full text-sm"
                  >
                    {topic}
                  </span>
                ))}
              </div>
            </div>

            <div className="bg-gray-50 p-4 rounded-lg">
              <p className="text-sm text-gray-600 leading-relaxed">
                আপনি আজকের পত্রিকার সব প্রতিবেদন নিখুঁতভাবে সংশোধন করেছেন।
                আপনার কাজের প্রতি প্রধান সম্পাদক সন্তুষ্ট।
                আপনি এখন আমাদের পত্রিকার সহকারী সম্পাদক!
              </p>
            </div>

            <Button
              onClick={handleRestart}
              className="w-full"
              variant="outline"
            >
              <RotateCcw className="w-4 h-4 mr-2" />
              আবার খেলুন
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-bengal-600">সম্পাদক: শেষ সংস্করণ</h1>
          <p className="text-sm text-gray-500 mt-1">টেক্সট-ভিত্তিক অ্যাডভেঞ্চার গেম</p>
        </div>
        <div className="text-right">
          <p className="text-sm text-gray-500">XP</p>
          <p className="text-2xl font-bold text-bengal-600">{totalXP}</p>
        </div>
      </div>

      {/* Status Bar */}
      <div className="grid grid-cols-3 gap-4">
        <div className="flex items-center gap-2 bg-blue-50 p-3 rounded-lg">
          <MapPin className="w-5 h-5 text-blue-600" />
          <div>
            <p className="text-xs text-gray-500">অবস্থান</p>
            <p className="text-sm font-semibold text-blue-700">{currentLocation?.name}</p>
          </div>
        </div>
        <div className="flex items-center gap-2 bg-purple-50 p-3 rounded-lg">
          <Backpack className="w-5 h-5 text-purple-600" />
          <div>
            <p className="text-xs text-gray-500">আইটেম</p>
            <p className="text-sm font-semibold text-purple-700">{inventory.length}</p>
          </div>
        </div>
        <div className="flex items-center gap-2 bg-green-50 p-3 rounded-lg">
          <Trophy className="w-5 h-5 text-green-600" />
          <div>
            <p className="text-xs text-gray-500">XP</p>
            <p className="text-sm font-semibold text-green-700">{totalXP}</p>
          </div>
        </div>
      </div>

      {/* Progress Bar */}
      <div className="space-y-2">
        <Progress value={progress} />
        <p className="text-xs text-gray-500 text-right">
          অগ্রগতি {Math.round(progress)}%
        </p>
      </div>

      {/* Game Log */}
      {gameLog.length > 0 && (
        <div className="bg-gray-900 text-gray-100 p-3 rounded-lg text-sm space-y-1">
          {gameLog.map((log, index) => (
            <p key={index} className="text-gray-300">• {log}</p>
          ))}
        </div>
      )}

      {/* Inventory */}
      {inventory.length > 0 && (
        <div className="bg-purple-50 border border-purple-200 p-3 rounded-lg">
          <p className="text-sm font-semibold text-purple-700 mb-2">আপনার আইটেম:</p>
          <div className="flex flex-wrap gap-2">
            {inventory.map((item, index) => (
              <span key={index} className="px-3 py-1 bg-purple-100 text-purple-700 rounded-full text-sm">
                {item.name}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Main Card */}
      <Card>
        <CardContent className="p-6">
          {/* Location Scene */}
          {currentScene.type === 'location' && currentScene.description && (
            <div className="space-y-4">
              {currentScene.description.map((paragraph, index) => (
                <p key={index} className="text-gray-700 leading-relaxed text-bengali text-lg">
                  {paragraph}
                </p>
              ))}

              {currentScene.choices && (
                <div className="space-y-3 pt-4">
                  {currentScene.choices.map((choice, index) => (
                    <Button
                      key={index}
                      onClick={() => handleChoice(choice, index)}
                      className="w-full text-left justify-start h-auto py-4 px-6"
                      variant="outline"
                      disabled={choice.requiresItem && !inventory.find(i => i.id === choice.requiresItem)}
                    >
                      <span className="flex items-center gap-3">
                        <span className="flex items-center justify-center w-8 h-8 rounded-full bg-bengal-100 text-bengal-600 font-semibold text-sm">
                          {index + 1}
                        </span>
                        <span className="text-bengali">{choice.text}</span>
                        {choice.requiresItem && !inventory.find(i => i.id === choice.requiresItem) && (
                          <span className="ml-auto text-xs text-red-500">(আইটেম প্রয়োজন)</span>
                        )}
                        <ArrowRight className="w-4 h-4 ml-auto" />
                      </span>
                    </Button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Dialogue Scene */}
          {currentScene.type === 'dialogue' && currentScene.dialogue && (
            <div className="space-y-4">
              {currentScene.dialogue.map((line, index) => (
                <div key={index} className="bg-blue-50 border-l-4 border-blue-500 p-4 rounded-r-lg">
                  <p className="text-sm font-semibold text-blue-700 mb-1">{line.speaker}</p>
                  <p className="text-gray-700 leading-relaxed text-bengali">{line.text}</p>
                </div>
              ))}

              {currentScene.choices && (
                <div className="space-y-3 pt-4">
                  {currentScene.choices.map((choice, index) => (
                    <Button
                      key={index}
                      onClick={() => handleChoice(choice, index)}
                      className="w-full text-left justify-start h-auto py-4 px-6"
                      variant="outline"
                    >
                      <span className="flex items-center gap-3">
                        <MessageSquare className="w-5 h-5 text-blue-600" />
                        <span className="text-bengali">{choice.text}</span>
                        <ArrowRight className="w-4 h-4 ml-auto" />
                      </span>
                    </Button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Puzzle Scene */}
          {currentScene.type === 'puzzle' && currentScene.puzzle && (
            <div className="space-y-6">
              <div className="bg-amber-50 border border-amber-200 rounded-lg p-4">
                <p className="text-xs text-amber-600 font-semibold mb-2">প্রতিবেদন</p>
                <p className="text-gray-800 leading-relaxed text-bengali text-lg">
                  {currentScene.puzzle.article}
                </p>
              </div>

              <div className="space-y-4">
                <p className="text-lg font-semibold text-gray-800">{currentScene.puzzle.question}</p>
                
                <div className="space-y-3">
                  {currentScene.puzzle.options.map((option, index) => (
                    <Button
                      key={index}
                      onClick={() => handleChoice({
                        ...currentScene.choices[index],
                        action: 'answer',
                        isCorrect: option.isCorrect,
                        explanation: option.explanation
                      }, index)}
                      disabled={showExplanation}
                      className={`w-full text-left justify-start h-auto py-4 px-6 ${
                        showExplanation && selectedOption === index
                          ? option.isCorrect
                            ? 'bg-emerald-100 border-emerald-500 text-emerald-700'
                            : 'bg-red-100 border-red-500 text-red-700'
                          : showExplanation && option.isCorrect
                          ? 'bg-emerald-100 border-emerald-500 text-emerald-700'
                          : ''
                      }`}
                      variant={showExplanation && selectedOption === index ? 'default' : 'outline'}
                    >
                      <span className="flex items-center gap-3">
                        {showExplanation && selectedOption === index && (
                          <>
                            {option.isCorrect ? (
                              <CheckCircle className="w-5 h-5 text-emerald-600" />
                            ) : (
                              <XCircle className="w-5 h-5 text-red-600" />
                            )}
                          </>
                        )}
                        <span className="text-bengali">{option.text}</span>
                      </span>
                    </Button>
                  ))}
                </div>

                {showExplanation && selectedOption !== null && (
                  <div className={`p-4 rounded-lg ${
                    isCorrect ? 'bg-emerald-50 border border-emerald-200' : 'bg-red-50 border border-red-200'
                  }`}>
                    <p className={`text-sm ${
                      isCorrect ? 'text-emerald-700' : 'text-red-700'
                    }`}>
                      {currentScene.puzzle.options[selectedOption].explanation}
                    </p>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Completion Scene */}
          {currentScene.type === 'completion' && currentScene.description && (
            <div className="space-y-4">
              {currentScene.description.map((paragraph, index) => (
                <p key={index} className="text-gray-700 leading-relaxed text-bengali">
                  {paragraph}
                </p>
              ))}

              {currentScene.xpReward && (
                <div className="bg-gradient-to-r from-bengal-50 to-indigo-50 p-4 rounded-lg">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm text-gray-600">এই অধ্যায়ের XP</p>
                      <p className="text-2xl font-bold text-bengal-600">+{currentScene.xpReward}</p>
                    </div>
                    <Trophy className="w-10 h-10 text-yellow-500" />
                  </div>
                </div>
              )}

              {currentScene.topics && (
                <div className="space-y-2">
                  <p className="text-sm font-semibold text-gray-700">শেখা বিষয়:</p>
                  <div className="flex flex-wrap gap-2">
                    {currentScene.topics.map((topic, index) => (
                      <span
                        key={index}
                        className="px-3 py-1 bg-emerald-100 text-emerald-700 rounded-full text-sm"
                      >
                        {topic}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {currentScene.choices && (
                <div className="space-y-3 pt-4">
                  {currentScene.choices.map((choice, index) => (
                    <Button
                      key={index}
                      onClick={() => handleChoice(choice, index)}
                      className="w-full text-left justify-start h-auto py-4 px-6"
                      variant="outline"
                    >
                      <span className="flex items-center gap-3">
                        <span className="text-bengali">{choice.text}</span>
                        <ArrowRight className="w-4 h-4 ml-auto" />
                      </span>
                    </Button>
                  ))}
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
