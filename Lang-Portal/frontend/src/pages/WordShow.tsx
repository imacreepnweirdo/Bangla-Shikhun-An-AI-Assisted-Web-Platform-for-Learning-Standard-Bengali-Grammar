import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import Banner from '@/components/Banner';
import { Card, CardContent, CardHeader } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { WordDetails } from '@/types';
import { ChevronLeft, Volume2 } from 'lucide-react';
import { t } from '@/lib/i18n';
import apiClient from '@/lib/apiClient';
import bengaliWords from '@/data/bengali-words-dataset.json';

// ব্যাকএন্ড অনুপলব্ধ হলে বান্ডিল করা শব্দভাণ্ডার থেকে সেরা অনুমান খুঁজে বের করে
function findOfflineWord(id: number): WordDetails | null {
  const w = (bengaliWords as Array<{
    id: number; bengali: string; english: string; transliteration?: string;
    part_of_speech?: string; grammar_tags?: string[]; correct_count?: number; wrong_count?: number;
  }>).find((entry) => entry.id === id);
  if (!w) return null;
  return {
    id: w.id,
    bangla: w.bengali,
    banglish: w.transliteration,
    english: w.english,
    part_of_speech: w.part_of_speech,
    grammar_tags: w.grammar_tags,
    correct_count: w.correct_count || 0,
    wrong_count: w.wrong_count || 0,
    stats: { correct_count: w.correct_count || 0, wrong_count: w.wrong_count || 0 },
    examples: [],
    groups: [],
  };
}

export default function WordShow() {
  const { id } = useParams<{ id: string }>();
  const [word, setWord] = useState<WordDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const loadWord = async () => {
      if (!id) return;
      setLoading(true);
      setError(null);
      try {
        const response = await apiClient.get(`/api/words/${id}`);
        setWord({ ...response.data, stats: { correct_count: response.data.correct_count, wrong_count: response.data.wrong_count } });
      } catch (err: any) {
        if (err.response?.status === 404) {
          setWord(null);
        } else {
          // ব্যাকএন্ড অনুপলব্ধ — অফলাইন ডেটাসেট থেকে দেখানোর চেষ্টা করি
          const offlineWord = findOfflineWord(parseInt(id, 10));
          if (offlineWord) setWord(offlineWord);
          else setError(t('common.error'));
        }
      } finally {
        setLoading(false);
      }
    };

    loadWord();
  }, [id]);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen">
        <p className="text-gray-500">{t('common.loading')}</p>
      </div>
    );
  }

  if (!word) {
    return (
      <div className="flex items-center justify-center h-screen">
        <p className="text-red-500">{t('words.word_not_found')}</p>
      </div>
    );
  }

  return (
    <>
      <Banner title="শব্দের বিস্তারিত" />

      <div className="max-w-2xl mx-auto px-4 md:px-6 pb-8">
        <Link to="/words" className="inline-flex items-center gap-2 mb-6 text-bengal-600 hover:underline">
          <ChevronLeft size={16} />
          {t('words.back_to_words')}
        </Link>

        {error && (
          <div className="mb-6 p-4 bg-red-50 border border-red-200 text-red-800 rounded-lg">
            {error}
          </div>
        )}

        <Card className="mb-6">
          <CardContent className="pt-8">
            <div className="flex items-start justify-between">
              <div className="flex-1">
                <h1 className="text-4xl font-bold text-bengal-600 mb-2">
                  {word.bangla}
                </h1>
                {word.banglish && (
                  <p className="text-xl text-gray-600 mb-2">{word.banglish}</p>
                )}
              </div>
              <button className="text-gray-400 hover:text-bengal-600">
                <Volume2 size={28} />
              </button>
            </div>
          </CardContent>
        </Card>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
          <Card>
            <CardHeader>
              <h3 className="font-semibold text-gray-900">{t('words.part_of_speech')}</h3>
            </CardHeader>
            <CardContent>
              {word.part_of_speech ? (
                <Badge variant="secondary">{word.part_of_speech}</Badge>
              ) : (
                <p className="text-gray-500">-</p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <h3 className="font-semibold text-gray-900">{t('words.practice_stats')}</h3>
            </CardHeader>
            <CardContent>
              <div className="flex gap-4">
                <div>
                  <p className="text-sm text-gray-600">{t('dashboard.correct')}</p>
                  <p className="text-2xl font-bold text-green-600">
                    {word.stats?.correct_count ?? 0}
                  </p>
                </div>
                <div>
                  <p className="text-sm text-gray-600">{t('dashboard.wrong')}</p>
                  <p className="text-2xl font-bold text-red-600">
                    {word.stats?.wrong_count ?? 0}
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {word.grammar_tags && word.grammar_tags.length > 0 && (
          <Card className="mb-6">
            <CardHeader>
              <h3 className="font-semibold text-gray-900">{t('words.grammar_tags')}</h3>
            </CardHeader>
            <CardContent>
              <div className="flex flex-wrap gap-2">
                {word.grammar_tags.map((tag: string) => (
                  <Badge key={tag}>{tag}</Badge>
                ))}
              </div>
            </CardContent>
          </Card>
        )}

        {word.examples && word.examples.length > 0 && (
          <Card className="mb-6">
            <CardHeader>
              <h3 className="font-semibold text-gray-900">{t('words.example_sentences')}</h3>
            </CardHeader>
            <CardContent>
              <ul className="space-y-3">
                {word.examples.map((example: string, idx: number) => (
                  <li key={idx} className="p-3 bg-gray-50 rounded">
                    <p className="text-gray-900">{example}</p>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        )}

        {word.groups && word.groups.length > 0 && (
          <Card>
            <CardHeader>
              <h3 className="font-semibold text-gray-900">{t('words.groups')}</h3>
            </CardHeader>
            <CardContent>
              <div className="flex flex-wrap gap-2">
                {word.groups.map((group: any) => (
                  <Link
                    key={group.id}
                    to={`/groups/${group.id}`}
                    className="inline-block"
                  >
                    <Badge variant="secondary" className="cursor-pointer hover:bg-gray-200">
                      {group.name}
                    </Badge>
                  </Link>
                ))}
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </>
  );
}
