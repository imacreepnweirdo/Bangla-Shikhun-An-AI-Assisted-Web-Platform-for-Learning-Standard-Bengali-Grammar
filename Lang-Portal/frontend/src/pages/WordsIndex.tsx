import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import Banner from '@/components/Banner';
import { Card, CardContent, CardHeader } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Word } from '@/types';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { t } from '@/lib/i18n';
import apiClient from '@/lib/apiClient';

export default function WordsIndex() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [words, setWords] = useState<Word[]>([]);
  const [pagination, setPagination] = useState({ page: 1, per_page: 100, total: 0, total_pages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const currentPage = parseInt(searchParams.get('page') || '1');

  useEffect(() => {
    const loadWords = async () => {
      try {
        setLoading(true);
        const response = await apiClient.get('/api/words', {
          params: { page: currentPage, per_page: 100 }
        });
        setWords(response.data.items);
        setPagination(response.data.pagination);
      } catch (err) {
        setError(t('common.error'));
        console.error(err);
      } finally {
        setLoading(false);
      }
    };

    loadWords();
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
      <Banner title={t('words.title')} subtitle={t('words.subtitle')} />

      <div className="max-w-6xl mx-auto px-4 md:px-6 pb-8">
        {error && (
          <div className="mb-6 p-4 bg-red-50 border border-red-200 text-red-800 rounded-lg">
            {error}
          </div>
        )}

        <Card className="mb-6">
          <CardContent className="pt-6">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-200">
                    <th className="text-left py-3 px-4 font-semibold text-gray-700">{t('words.bengali')}</th>
                    <th className="text-left py-3 px-4 font-semibold text-gray-700">{t('words.pronunciation')}</th>
                    <th className="text-left py-3 px-4 font-semibold text-gray-700">{t('words.part_of_speech')}</th>
                    <th className="text-left py-3 px-4 font-semibold text-gray-700">{t('words.grammar_tags')}</th>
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
                      <td className="py-3 px-4 text-xs text-gray-600">
                        {word.part_of_speech || '-'}
                      </td>
                      <td className="py-3 px-4">
                        {word.grammar_tags && word.grammar_tags.length > 0 ? (
                          <div className="flex flex-wrap gap-1">
                            {word.grammar_tags.map((tag) => (
                              <Badge key={tag} variant="secondary" className="text-xs">
                                {tag}
                              </Badge>
                            ))}
                          </div>
                        ) : (
                          <span className="text-gray-400">-</span>
                        )}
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
          </CardContent>
        </Card>

        {/* Pagination */}
        <div className="flex justify-between items-center">
          <p className="text-sm text-gray-600">
            {t('words.showing_page', { page: pagination.page, total_pages: pagination.total_pages, total: pagination.total })}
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
      </div>
    </>
  );
}
