import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import Banner from '@/components/Banner';
import { Card, CardContent } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { groupAPI } from '@/lib/api';
import { Group } from '@/types';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { t } from '@/lib/i18n';

export default function GroupsIndex() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [groups, setGroups] = useState<Group[]>([]);
  const [pagination, setPagination] = useState({ page: 1, per_page: 100, total: 0, total_pages: 1 });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const currentPage = parseInt(searchParams.get('page') || '1');

  useEffect(() => {
    const loadGroups = async () => {
      try {
        setLoading(true);
        
        // Timeout after 1 second if backend not responding
        const timeoutPromise = new Promise<null>((resolve) =>
          setTimeout(() => resolve(null), 1000)
        );
        
        const data = await Promise.race([
          groupAPI.getAll(currentPage, 100),
          timeoutPromise
        ]).catch(() => null);
        
        if (data) {
          setGroups(data.items);
          setPagination(data.pagination);
        } else {
          setGroups([]);
          setPagination({ page: 1, per_page: 100, total: 0, total_pages: 1 });
        }
      } catch (err) {
        console.log('Groups loading failed');
        setGroups([]);
      } finally {
        setLoading(false);
      }
    };

    loadGroups();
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
      <Banner title="শব্দ গ্রুপ" subtitle="বাংলা শব্দগুলি গ্রুপ অনুযায়ী সংগঠিত করুন এবং অধ্যয়ন করুন" />

      <div className="max-w-6xl mx-auto px-4 md:px-6 pb-8">
        {error && (
          <div className="mb-6 p-4 bg-red-50 border border-red-200 text-red-800 rounded-lg">
            {error}
          </div>
        )}

        {groups.length === 0 ? (
          <Card>
            <CardContent className="py-12 text-center">
              <p className="text-gray-500 mb-4">কোনো গ্রুপ উপলব্ধ নেই</p>
            </CardContent>
          </Card>
        ) : (
          <>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 mb-6">
              {groups.map((group) => (
                <Link key={group.id} to={`/groups/${group.id}`}>
                  <Card className="hover:shadow-lg transition-shadow h-full cursor-pointer">
                    <CardContent className="pt-6">
                      <h3 className="text-lg font-bold text-bengal-600 mb-2">
                        {group.name}
                      </h3>
                      <p className="text-sm text-gray-600">
                        {group.words_count || 0} শব্দ
                      </p>
                    </CardContent>
                  </Card>
                </Link>
              ))}
            </div>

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
