import { useLocation, Link } from 'react-router-dom';

interface BreadcrumbItem {
  label: string;
  path?: string;
}

// Bangla labels for known route segments — keeps the trail in-language
// instead of title-casing the raw (English) URL segment.
const SEGMENT_LABELS: Record<string, string> = {
  dashboard: 'ড্যাশবোর্ড',
  study_activities: 'পাঠ তালিকা',
  launch: 'শুরু করুন',
  typing_tutor: 'টাইপিং টিউটর',
  sandhi_bichhed: 'সন্ধি বিচ্ছেদ',
  samasa_analysis: 'সমাস বিশ্লেষণ',
  lessons: 'পাঠ',
  'grammar-lessons': 'ব্যাকরণ পাঠ',
  words: 'শব্দভাণ্ডার',
  groups: 'শব্দ গ্রুপ',
  study_sessions: 'সেশন ইতিহাস',
  'ai-chat': 'AI সহায়তা',
  'grammar-quiz': 'ব্যাকরণ কুইজ',
  flashcards: 'ফ্ল্যাশকার্ড',
  'sentence-builder': 'বাক্য গঠন',
  pronunciation: 'উচ্চারণ',
  settings: 'সেটিংস',
};

export default function Breadcrumb() {
  const location = useLocation();

  const getBreadcrumbs = (): BreadcrumbItem[] => {
    const path = location.pathname;
    const segments = path.split('/').filter(Boolean);

    const breadcrumbs: BreadcrumbItem[] = [{ label: 'ড্যাশবোর্ড', path: '/' }];

    if (segments.length === 0) return [];

    segments.forEach((segment, index) => {
      const isLast = index === segments.length - 1;
      const label = SEGMENT_LABELS[segment] || segment
        .split('_')
        .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
        .join(' ');

      if (isLast && segment.match(/^\d+$/)) {
        // Skip numeric IDs
        return;
      }

      breadcrumbs.push({
        label,
        path: isLast ? undefined : '/' + segments.slice(0, index + 1).join('/'),
      });
    });

    return breadcrumbs;
  };

  const breadcrumbs = getBreadcrumbs();

  if (breadcrumbs.length <= 1) return null;

  return (
    <nav className="flex items-center gap-2 text-sm text-gray-600 px-6 py-3 border-b border-gray-200">
      {breadcrumbs.map((crumb, index) => (
        <div key={index} className="flex items-center gap-2">
          {crumb.path ? (
            <Link to={crumb.path} className="hover:text-bengal-600 transition-colors">
              {crumb.label}
            </Link>
          ) : (
            <span className="text-gray-900 font-medium">{crumb.label}</span>
          )}
          {index < breadcrumbs.length - 1 && <span className="text-gray-400">/</span>}
        </div>
      ))}
    </nav>
  );
}
