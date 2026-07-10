import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import Banner from '@/components/Banner';
import { Card, CardContent, CardHeader } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { studySessionAPI } from '@/lib/api';
import { StudySession, WordReview } from '@/types';
import { ArrowLeft, CheckCircle, XCircle } from 'lucide-react';

export default function StudySessionShow() {
  const { id } = useParams<{ id: string }>();
  const [session, setSession] = useState<StudySession | null>(null);
  const [wordReviews, setWordReviews] = useState<WordReview[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const loadSessionData = async () => {
      try {
        setLoading(true);
        if (!id) return;

        const sessionId = parseInt(id);
        const [sessionData, reviewsData] = await Promise.all([
          studySessionAPI.getById(sessionId),
          studySessionAPI.getWords(sessionId),
        ]);

        setSession(sessionData);
        setWordReviews(reviewsData.items);
      } catch (err) {
        setError('সেশন লোড করতে ব্যর্থ হয়েছে');
        console.error(err);
      } finally {
        setLoading(false);
      }
    };

    loadSessionData();
  }, [id]);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen">
        <p className="text-gray-500">লোড হচ্ছে…</p>
      </div>
    );
  }

  if (!session) {
    return (
      <div className="flex items-center justify-center h-screen">
        <p className="text-red-500">স্টাডি সেশন পাওয়া যায়নি</p>
      </div>
    );
  }

  const successRate = session.review_items_count > 0
    ? ((session.correct_count / session.review_items_count) * 100).toFixed(1)
    : 0;

  const duration = session.end_time
    ? Math.round((new Date(session.end_time).getTime() - new Date(session.start_time).getTime()) / 1000 / 60)
    : '-';

  return (
    <>
      <Banner title="সেশনের বিস্তারিত" />

      <div className="max-w-6xl mx-auto px-4 md:px-6 pb-8">
        <Link to="/study_sessions" className="inline-flex items-center gap-2 mb-6 text-bengal-600 hover:underline">
          <ArrowLeft size={16} />
          স্টাডি সেশনে ফিরে যান
        </Link>

        {error && (
          <div className="mb-6 p-4 bg-red-50 border border-red-200 text-red-800 rounded-lg">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
          <Card>
            <CardContent className="pt-6">
              <p className="text-sm text-gray-600">কার্যক্রম</p>
              <p className="text-lg font-bold text-bengal-600">{session.activity_name}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-6">
              <p className="text-sm text-gray-600">সফলতার হার</p>
              <p className="text-lg font-bold text-bengal-600">{successRate}%</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-6">
              <p className="text-sm text-gray-600">পর্যালোচিত আইটেম</p>
              <p className="text-lg font-bold text-bengal-600">
                {session.review_items_count}
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-6">
              <p className="text-sm text-gray-600">সময়কাল</p>
              <p className="text-lg font-bold text-bengal-600">
                {duration === '-' ? '-' : `${duration} মিনিট`}
              </p>
            </CardContent>
          </Card>
        </div>

        <Card className="mb-8">
          <CardHeader>
            <h2 className="text-xl font-bold text-gray-900">সেশনের তথ্য</h2>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div>
                <p className="text-sm text-gray-600">গ্রুপ</p>
                <Link
                  to={`/groups/${session.group_id}`}
                  className="font-semibold text-bengal-600 hover:underline"
                >
                  {session.group_name}
                </Link>
              </div>
              <div>
                <p className="text-sm text-gray-600">শুরুর সময়</p>
                <p className="font-semibold text-gray-900">
                  {new Date(session.start_time).toLocaleString()}
                </p>
              </div>
              <div>
                <p className="text-sm text-gray-600">সঠিক উত্তর</p>
                <Badge variant="success">{session.correct_count}</Badge>
              </div>
              <div>
                <p className="text-sm text-gray-600">ভুল উত্তর</p>
                <Badge variant="error">{session.wrong_count}</Badge>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <h2 className="text-xl font-bold text-gray-900">শব্দ পর্যালোচনা</h2>
          </CardHeader>
          <CardContent>
            {wordReviews.length === 0 ? (
              <p className="text-center text-gray-500 py-8">এই সেশনে কোনো শব্দ পর্যালোচনা নেই</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-gray-200">
                      <th className="text-left py-3 px-4 font-semibold text-gray-700">বাংলা</th>
                      <th className="text-left py-3 px-4 font-semibold text-gray-700">উচ্চারণ</th>
                      <th className="text-left py-3 px-4 font-semibold text-gray-700">ইংরেজি</th>
                      <th className="text-left py-3 px-4 font-semibold text-gray-700">ফলাফল</th>
                      <th className="text-left py-3 px-4 font-semibold text-gray-700">সময়</th>
                    </tr>
                  </thead>
                  <tbody>
                    {wordReviews.map((review) => (
                      <tr key={review.id} className="border-b border-gray-200 hover:bg-gray-50">
                        <td className="py-3 px-4">
                          <Link
                            to={`/words/${review.word_id}`}
                            className="text-bengal-600 hover:underline font-semibold"
                          >
                            {review.bangla}
                          </Link>
                        </td>
                        <td className="py-3 px-4 text-gray-600">
                          {review.banglish || '-'}
                        </td>
                        <td className="py-3 px-4">{review.english}</td>
                        <td className="py-3 px-4">
                          {review.correct ? (
                            <div className="flex items-center gap-1 text-green-600">
                              <CheckCircle size={16} />
                              সঠিক
                            </div>
                          ) : (
                            <div className="flex items-center gap-1 text-red-600">
                              <XCircle size={16} />
                              ভুল
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 text-xs text-gray-500">
                          {new Date(review.timestamp).toLocaleTimeString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
