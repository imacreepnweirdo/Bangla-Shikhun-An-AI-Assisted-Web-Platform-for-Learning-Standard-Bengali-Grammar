import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import Banner from '@/components/Banner';
import { Card, CardContent } from '@/components/ui/Card';
import { groupAPI } from '@/lib/api';
import { Group, Word, StudySession } from '@/types';
import { ArrowLeft } from 'lucide-react';
import { t } from '@/lib/i18n';

export default function GroupShow() {
  const { id } = useParams<{ id: string }>();
  const [group, setGroup] = useState<Group | null>(null);
  const [words, setWords] = useState<Word[]>([]);
  const [sessions, setSessions] = useState<StudySession[]>([]);
  const [activeTab, setActiveTab] = useState<'words' | 'sessions'>('words');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const loadGroupData = async () => {
      try {
        setLoading(true);
        if (!id) return;

        const groupId = parseInt(id);
        const [groupData, wordsData, sessionsData] = await Promise.all([
          groupAPI.getById(groupId),
          groupAPI.getWords(groupId),
          groupAPI.getSessions(groupId),
        ]);

        setGroup(groupData);
        setWords(wordsData.items);
        setSessions(sessionsData.items);
      } catch (err) {
        setError('গ্রুপের তথ্য লোড করা যায়নি।');
        console.error(err);
      } finally {
        setLoading(false);
      }
    };

    loadGroupData();
  }, [id]);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen">
        <p className="text-gray-500">{t('common.loading')}</p>
      </div>
    );
  }

  if (!group) {
    return (
      <div className="flex items-center justify-center h-screen">
        <p className="text-red-500">গ্রুপ পাওয়া যায়নি</p>
      </div>
    );
  }

  return (
    <>
      <Banner title={group.name} />

      <div className="max-w-6xl mx-auto px-4 md:px-6 pb-8">
        <Link to="/groups" className="inline-flex items-center gap-2 mb-6 text-bengal-600 hover:underline">
          <ArrowLeft size={16} />
          শব্দ গ্রুপে ফিরে যান
        </Link>

        {error && (
          <div className="mb-6 p-4 bg-red-50 border border-red-200 text-red-800 rounded-lg">
            {error}
          </div>
        )}

        <Card className="mb-6">
          <CardContent className="pt-6">
            <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
              <div>
                <p className="text-sm text-gray-600">গ্রুপের নাম</p>
                <p className="text-lg font-semibold text-gray-900">{group.name}</p>
              </div>
              <div>
                <p className="text-sm text-gray-600">{t('groups.words_count')}</p>
                <p className="text-lg font-semibold text-gray-900">
                  {group.words_count || 0}
                </p>
              </div>
              {group.review_count && (
                <div>
                  <p className="text-sm text-gray-600">পর্যালোচনা</p>
                  <p className="text-lg font-semibold text-gray-900">
                    {group.review_count}
                  </p>
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Tabs */}
        <div className="flex gap-4 mb-6 border-b border-gray-200">
          <button
            onClick={() => setActiveTab('words')}
            className={`px-4 py-2 font-semibold border-b-2 transition-colors ${
              activeTab === 'words'
                ? 'border-bengal-600 text-bengal-600'
                : 'border-transparent text-gray-600 hover:text-gray-900'
            }`}
          >
            {t('words.title')} ({words.length})
          </button>
          <button
            onClick={() => setActiveTab('sessions')}
            className={`px-4 py-2 font-semibold border-b-2 transition-colors ${
              activeTab === 'sessions'
                ? 'border-bengal-600 text-bengal-600'
                : 'border-transparent text-gray-600 hover:text-gray-900'
            }`}
          >
            {t('sessions.title')} ({sessions.length})
          </button>
        </div>

        {/* Words Tab */}
        {activeTab === 'words' && (
          <Card>
            <CardContent className="pt-6">
              {words.length === 0 ? (
                <p className="text-center text-gray-500 py-8">এই গ্রুপে কোনো শব্দ নেই</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-gray-200">
                        <th className="text-left py-3 px-4 font-semibold text-gray-700">{t('words.bengali')}</th>
                        <th className="text-left py-3 px-4 font-semibold text-gray-700">{t('words.pronunciation')}</th>
                        <th className="text-left py-3 px-4 font-semibold text-gray-700">অর্থ</th>
                        <th className="text-left py-3 px-4 font-semibold text-gray-700">{t('words.part_of_speech')}</th>
                        <th className="text-center py-3 px-4 font-semibold text-gray-700">{t('words.performance')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {words.map((word) => (
                        <tr key={word.id} className="border-b border-gray-200 hover:bg-gray-50">
                          <td className="py-3 px-4">
                            <Link
                              to={`/words/${word.id}`}
                              className="text-bengal-600 hover:underline font-semibold"
                            >
                              {word.bangla}
                            </Link>
                          </td>
                          <td className="py-3 px-4 text-gray-600">{word.banglish || '-'}</td>
                          <td className="py-3 px-4">{word.english}</td>
                          <td className="py-3 px-4 text-xs text-gray-600">
                            {word.part_of_speech || '-'}
                          </td>
                          <td className="py-3 px-4 text-center">
                            <span className="text-green-600 font-semibold">{word.correct_count}</span>
                            <span className="text-gray-400">/</span>
                            <span className="text-red-600 font-semibold">{word.wrong_count}</span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {/* Sessions Tab */}
        {activeTab === 'sessions' && (
          <Card>
            <CardContent className="pt-6">
              {sessions.length === 0 ? (
                <p className="text-center text-gray-500 py-8">{t('sessions.no_sessions')}</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-gray-200">
                        <th className="text-left py-3 px-4 font-semibold text-gray-700">{t('sessions.activity')}</th>
                        <th className="text-left py-3 px-4 font-semibold text-gray-700">{t('sessions.date')}</th>
                        <th className="text-left py-3 px-4 font-semibold text-gray-700">{t('sessions.items')}</th>
                        <th className="text-left py-3 px-4 font-semibold text-gray-700">{t('sessions.correct')}</th>
                        <th className="text-left py-3 px-4 font-semibold text-gray-700">{t('sessions.wrong')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {sessions.map((session) => (
                        <tr key={session.id} className="border-b border-gray-200 hover:bg-gray-50">
                          <td className="py-3 px-4">
                            <Link
                              to={`/study_sessions/${session.id}`}
                              className="text-bengal-600 hover:underline"
                            >
                              {session.activity_name}
                            </Link>
                          </td>
                          <td className="py-3 px-4">
                            {new Date(session.start_time).toLocaleDateString('bn-BD')}
                          </td>
                          <td className="py-3 px-4">{session.review_items_count}</td>
                          <td className="py-3 px-4 text-green-600 font-semibold">
                            {session.correct_count}
                          </td>
                          <td className="py-3 px-4 text-red-600 font-semibold">
                            {session.wrong_count}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        )}
      </div>
    </>
  );
}
