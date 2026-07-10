import { useLocation } from 'react-router-dom';

interface BannerProps {
  title?: string;
  subtitle?: string;
  isDashboard?: boolean;
}

export default function Banner({ title, subtitle, isDashboard }: BannerProps) {
  const location = useLocation();
  const isDashboardPage = isDashboard || location.pathname === '/dashboard';

  const displayTitle = title || (isDashboardPage ? 'ড্যাশবোর্ড' : 'বাংলা শিখুন');
  const displaySubtitle = subtitle || (isDashboardPage ? 'আপনার অগ্রগতি ট্র্যাক করুন' : '');

  return (
    <div
      className={`
        bg-gradient-to-r from-bengal-600 to-bengal-700 text-white
        ${isDashboardPage ? 'py-12 md:py-16' : 'py-6 md:py-8'}
        px-6 md:px-8 mb-6
      `}
    >
      <div className="max-w-6xl mx-auto">
        <h1 className={`font-bold text-white ${isDashboardPage ? 'text-3xl md:text-4xl' : 'text-2xl md:text-3xl'}`}>
          {displayTitle}
        </h1>
        {displaySubtitle && (
          <p className="text-bengal-100 mt-2 text-sm md:text-base">
            {displaySubtitle}
          </p>
        )}
      </div>
    </div>
  );
}
