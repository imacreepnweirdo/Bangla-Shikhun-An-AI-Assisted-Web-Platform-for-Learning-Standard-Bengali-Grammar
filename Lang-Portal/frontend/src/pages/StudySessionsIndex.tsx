import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import Banner from '@/components/Banner';
import { Card, CardContent } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { studySessionAPI } from '@/lib/api';
import { StudySession } from '@/types';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { t } from '@/lib/i18n';

export default function StudySessionsIndex() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [sessions, setSessions] = useState<StudySession[]>([]);
  const [pagination, setPagination] = useState({ page: 1, per_page: 100, total: 0, total_pages: 1 });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const currentPage = parseInt(searchParams.get('page') || '1');

  useEffect(() => {
    const loadSessions = async () => {
      try {
        setLoading(true);
        
        // Timeout after 1 second if backend not responding
        const timeoutPromise = new Promise<null>((resolve) =>
          setTimeout(() => resolve(null), 1000)
        );
        
        const data = await Promise.race([
          studySessionAPI.getAll(currentPage, 100),
          timeoutPromise
        ]).catch(() => null);
        
        if (data) {
          setSessions(data.items);
          setPagination(data.pagination);
        } else {
          setSessions([]);
          setPagination({ page: 1, per_page: 100, total: 0, total_pages: 1 });
        }
      } catch (err) {
        console.log('Sessions loading failed');
        setSessions([]);
      } finally {
        setLoading(false);
      }
    };

    loadSessions();
  }, [currentPage]);

  const handlePageChange = (newPage: number) => {
    setSearchParams({ page: newPage.toString() });
    window.scrollTo(0, 0);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen">
        <p className="text-gray-500">{t('common.loading')}</p>
      </div>
    );
  }

  return (
    <>
      <Banner title={t('sessions.title')} subtitle={t('sessions.subtitle')} />

      <div className="max-w-6xl mx-auto px-4 md:px-6 pb-8">
        {error && (
          <div className="mb-6 p-4 bg-red-50 border border-red-200 text-red-800 rounded-lg">
            {error}
          </div>
        )}

        {sessions.length === 0 ? (
          <Card>
            <CardContent className="py-12 text-center">
              <p className="text-gray-500 mb-4">{t('sessions.no_sessions')}</p>
              <Link to="/study_activities">
                <Button>{t('dashboard.start_studying')}</Button>
              </Link>
            </CardContent>
          </Card>
        ) : (
          <>
            <Card className="mb-6">
              <CardContent className="pt-6">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-gray-200">
                        <th className="text-left py-3 px-4 font-semibold text-gray-700">কার্যক্রম</th>
                        <th className="text-left py-3 px-4 font-semibold text-gray-700">গ্রুপ</th>
                        <th className="text-left py-3 px-4 font-semibold text-gray-700">তারিখ</th>
                        <th className="text-left py-3 px-4 font-semibold text-gray-700">প্রশ্নসংখ্যা</th>
                        <th className="text-left py-3 px-4 font-semibold text-gray-700">সঠিক</th>
                        <th className="text-left py-3 px-4 font-semibold text-gray-700">ভুল</th>
                      </tr>
                    </thead>
                    <tbody>
                      {sessions.map((session) => (
                        <tr key={session.id} className="border-b border-gray-200 hover:bg-gray-50">
                          <td className="py-3 px-4">
                            <Link
                              to={`/study_sessions/${session.id}`}
                              className="text-bengal-600 hover:underline font-semibold"
                            >
                              {session.activity_name}
                            </Link>
                          </td>
                          <td className="py-3 px-4">
                            <Link
                              to={`/groups/${session.group_id}`}
                              className="text-bengal-600 hover:underline"
                            >
                              {session.group_name}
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
              </CardContent>
            </Card>

            {/* Pagination */}
            <div className="flex justify-between items-center">
              <p className="text-sm text-gray-600">
                পৃষ্ঠা {pagination.page} দেখানো হচ্ছে {pagination.total_pages} এর মধ্যে (মোট {pagination.total})
              </p>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handlePageChange(currentPage - 1)}
                  disabled={currentPage === 1}
                >
                  <ChevronLeft size={16} />
                </Button>
                {Array.from({ length: Math.min(5, pagination.total_pages) }, (_, i) => {
                  const pageNum = Math.max(1, currentPage - 2) + i;
                  return pageNum <= pagination.total_pages ? (
                    <Button
                      key={pageNum}
                      variant={pageNum === currentPage ? 'default' : 'outline'}
                      size="sm"
                      onClick={() => handlePageChange(pageNum)}
                    >
                      {pageNum}
                    </Button>
                  ) : null;
                })}
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handlePageChange(currentPage + 1)}
                  disabled={currentPage === pagination.total_pages}
                >
                  <ChevronRight size={16} />
                </Button>
              </div>
            </div>
          </>
        )}
      </div>
    </>
  );
}
