import { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, Check } from 'lucide-react';
import GhostedAkkhor from '@/components/decorative/GhostedAkkhor';
import BookIllustration from '@/components/decorative/BookIllustration';

interface AuthLayoutProps {
  tagline: string;
  bullets: string[];
  children: ReactNode;
}

// Shared desktop-first split-screen shell for Login/Signup/AdminLogin-style
// pages: a branded gradient panel (left, ~45%, collapses to a compact top
// strip on mobile) + a centered form panel (right, ~55%). Reuses the same
// ghosted-akkhor + book illustration as the homepage hero for continuity.
export default function AuthLayout({ tagline, bullets, children }: AuthLayoutProps) {
  return (
    <div className="min-h-screen flex flex-col lg:flex-row">
      {/* Brand panel */}
      <div className="relative lg:w-[45%] lg:shrink-0 bg-gradient-to-br from-bengal-900 via-bengal-700 to-bengal-500 text-white overflow-hidden">
        <GhostedAkkhor />
        <div className="relative z-10 flex flex-col h-full px-6 py-6 lg:px-14 lg:py-14 max-w-xl mx-auto lg:mx-0 lg:justify-center">
          <Link to="/" className="flex items-center gap-2 lg:mb-8">
            <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
              <BookOpen size={20} />
            </div>
            <span className="text-xl font-black">বাংলা শিখুন</span>
          </Link>

          <h2 className="hidden lg:block text-2xl lg:text-3xl font-bold mb-6 leading-snug">
            {tagline}
          </h2>

          <ul className="hidden lg:flex flex-col gap-3 mb-10">
            {bullets.map((b) => (
              <li key={b} className="flex items-center gap-2.5 text-bengal-50">
                <Check size={18} className="shrink-0 text-bengal-200" /> {b}
              </li>
            ))}
          </ul>

          <div className="hidden lg:flex justify-center">
            <BookIllustration className="w-full max-w-xs" />
          </div>
        </div>
      </div>

      {/* Form panel */}
      <div className="flex-1 flex items-center justify-center bg-white px-6 py-10 lg:py-16">
        <div className="w-full max-w-[440px]">
          {children}
        </div>
      </div>
    </div>
  );
}
