import { Link } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { Button } from '@/components/ui/Button';
import { Card, CardContent } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import GhostedAkkhor from '@/components/decorative/GhostedAkkhor';
import BookIllustration from '@/components/decorative/BookIllustration';
import {
  BookOpen, Zap, Brain, Star, ArrowRight, Play, GraduationCap,
  Mail, Github, Facebook, Heart, SpellCheck, ScrollText, Award,
} from 'lucide-react';

// ── Decorative: subtle Alpona-inspired dot pattern, used as a section divider
function AlponaDivider() {
  return (
    <div className="h-10 w-full overflow-hidden" aria-hidden="true">
      <svg className="w-full h-full text-bengal-600/[0.08]" preserveAspectRatio="xMidYMid slice">
        <defs>
          <pattern id="alpona-dots" width="48" height="48" patternUnits="userSpaceOnUse">
            <circle cx="24" cy="24" r="3.5" fill="currentColor" />
            <circle cx="0" cy="0" r="2" fill="currentColor" />
            <circle cx="48" cy="0" r="2" fill="currentColor" />
            <circle cx="0" cy="48" r="2" fill="currentColor" />
            <circle cx="48" cy="48" r="2" fill="currentColor" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#alpona-dots)" />
      </svg>
    </div>
  );
}

function InitialAvatar({ name, className }: { name: string; className: string }) {
  const initial = name.trim()[0] || '?';
  return (
    <div className={`w-12 h-12 rounded-full flex items-center justify-center font-bold ${className}`}>
      {initial}
    </div>
  );
}

export default function HomePage() {
  const { isAuthenticated, user } = useAuth();

  const primaryTo = isAuthenticated ? '/dashboard' : '/signup';
  const primaryLabel = isAuthenticated ? 'ড্যাশবোর্ডে যান' : 'বিনামূল্যে শুরু করুন';

  return (
    <div className="min-h-screen bg-gradient-to-br from-bengal-50 to-white">
      {/* Navigation */}
      <nav className="bg-white shadow-sm border-b border-ink-100 sticky top-0 z-30">
        <div className="max-w-[1400px] mx-auto px-6 md:px-10 xl:px-16 2xl:px-24">
          <div className="flex justify-between items-center h-16">
            <Link to="/" className="flex items-center gap-2">
              <div className="w-9 h-9 rounded-xl bg-bengal-600 flex items-center justify-center">
                <BookOpen className="text-white" size={18} />
              </div>
              <h1 className="text-2xl font-bold text-bengal-600">বাংলা শিখুন</h1>
            </Link>
            <div className="hidden md:flex items-center space-x-8">
              <a href="#features" className="text-ink-700 hover:text-bengal-600 transition-colors">বৈশিষ্ট্য</a>
              <a href="#exam" className="text-ink-700 hover:text-bengal-600 transition-colors">পরীক্ষা প্রস্তুতি</a>
              <a href="#levels" className="text-ink-700 hover:text-bengal-600 transition-colors">স্তরসমূহ</a>
            </div>
            <div className="flex items-center gap-3">
              {isAuthenticated ? (
                <Link to="/dashboard">
                  <Button>ড্যাশবোর্ড</Button>
                </Link>
              ) : (
                <>
                  <Link to="/login" className="text-ink-700 hover:text-bengal-600 transition-colors font-medium hidden sm:block">
                    লগইন
                  </Link>
                  <Link to="/signup">
                    <Button>সাইন-আপ</Button>
                  </Link>
                </>
              )}
            </div>
          </div>
        </div>
      </nav>

      {/* Hero Section — ghosted-akkhor gradient mesh, no stock photo */}
      <section className="relative py-20 md:py-28 overflow-hidden bg-gradient-to-br from-bengal-900 via-bengal-700 to-bengal-500">
        <GhostedAkkhor />

        <div className="max-w-[1400px] mx-auto px-6 md:px-10 xl:px-16 2xl:px-24 relative z-10">
          <div className="grid lg:grid-cols-[1.2fr_1fr] gap-12 items-center">
            <div className="text-center lg:text-left">
              <p className="text-bengal-200 font-semibold tracking-wide mb-3 text-sm md:text-base">
                স্কুল &middot; কলেজ &middot; ভর্তি পরীক্ষা &middot; বিসিএস
              </p>
              <Badge className="mb-4 bg-bengal-500 text-white inline-block">
                নতুন — পরীক্ষা প্রস্তুতি মডিউল
              </Badge>
              <h1 className="text-4xl md:text-5xl lg:text-6xl font-bold text-white mb-6 leading-tight">
                শুদ্ধ ও প্রমিত বাংলা শিখুন
              </h1>
              <p className="text-lg text-gray-100 mb-8 max-w-2xl mx-auto lg:mx-0">
                বানান, ব্যাকরণ ও বাক্য গঠনে দক্ষ হোন — স্কুল থেকে বিসিএস পর্যন্ত সবার জন্য
                ধাপে ধাপে প্রমিত বাংলার সম্পূর্ণ অনুশীলন।
              </p>
              <div className="flex flex-col sm:flex-row gap-4 justify-center lg:justify-start">
                <Link to={primaryTo} className="block">
                  <Button size="lg" className="gap-2 w-full sm:w-auto bg-white text-bengal-700 hover:bg-gray-100">
                    <Play size={20} />
                    {primaryLabel}
                    <ArrowRight size={20} />
                  </Button>
                </Link>
                <a href="#features" className="block">
                  <Button variant="outline" size="lg" className="gap-2 w-full sm:w-auto bg-white/10 text-white border-white hover:bg-white/20">
                    <BookOpen size={20} />
                    বৈশিষ্ট্য দেখুন
                  </Button>
                </a>
              </div>

              {/* Stats — outcome-oriented, not vocabulary-count framed */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 mt-12 pt-8 border-t border-white/20">
                <div>
                  <p className="text-2xl md:text-3xl font-bold text-bengal-300">৩০+</p>
                  <p className="text-sm text-gray-200 mt-1">ব্যাকরণ পাঠ</p>
                </div>
                <div>
                  <p className="text-2xl md:text-3xl font-bold text-bengal-300">৫ম-১২শ + বিসিএস</p>
                  <p className="text-sm text-gray-200 mt-1">শ্রেণি কভারেজ</p>
                </div>
                <div>
                  <p className="text-2xl md:text-3xl font-bold text-bengal-300">AI</p>
                  <p className="text-sm text-gray-200 mt-1">রিয়েল-টাইম ভুল সংশোধন</p>
                </div>
              </div>
            </div>

            <div className="hidden lg:flex justify-center">
              <BookIllustration />
            </div>
          </div>
        </div>
      </section>

      {/* Features Section */}
      <section id="features" className="py-16 md:py-24 px-6 md:px-10 xl:px-16 2xl:px-24 bg-gradient-to-br from-blue-50 via-sky-50 to-white">
        <div className="max-w-[1400px] mx-auto">
          <div className="text-center mb-16">
            <h2 className="text-3xl md:text-4xl font-bold text-ink-900 mb-4">
              কেন বাংলা শিখুন?
            </h2>
            <p className="text-xl text-ink-600">
              শুদ্ধ বাংলা ব্যাকরণ চর্চার সম্পূর্ণ মাধ্যম
            </p>
          </div>

          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-8">
            <Card className="text-center hover:shadow-lg transition-shadow">
              <CardContent className="pt-8">
                <div className="w-16 h-16 bg-bengal-100 rounded-full flex items-center justify-center mx-auto mb-4">
                  <SpellCheck className="text-bengal-600" size={32} />
                </div>
                <h3 className="text-xl font-semibold text-ink-900 mb-2">শুদ্ধ বানান ও উচ্চারণ</h3>
                <p className="text-ink-600">
                  ণ-ত্ব ও ষ-ত্ব বিধান, যুক্তবর্ণ ও প্রমিত উচ্চারণের নিয়ম হাতে-কলমে।
                </p>
              </CardContent>
            </Card>

            <Card className="text-center hover:shadow-lg transition-shadow">
              <CardContent className="pt-8">
                <div className="w-16 h-16 bg-blue-100 rounded-full flex items-center justify-center mx-auto mb-4">
                  <Zap className="text-blue-600" size={32} />
                </div>
                <h3 className="text-xl font-semibold text-ink-900 mb-2">ব্যাকরণ কুইজ ও খেলা</h3>
                <p className="text-ink-600">
                  কারক, সমাস, সন্ধি, প্রকৃতি-প্রত্যয় — খেলার ছলে অনুশীলন ও টাইপিং টিউটর।
                </p>
              </CardContent>
            </Card>

            <Card className="text-center hover:shadow-lg transition-shadow">
              <CardContent className="pt-8">
                <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4">
                  <GraduationCap className="text-green-600" size={32} />
                </div>
                <h3 className="text-xl font-semibold text-ink-900 mb-2">পরীক্ষামুখী পাঠ</h3>
                <p className="text-ink-600">
                  স্কুল-কলেজ ও বিসিএসের সিলেবাস অনুসরণে সাজানো ধাপে ধাপে পাঠ।
                </p>
              </CardContent>
            </Card>

            <Card className="text-center hover:shadow-lg transition-shadow">
              <CardContent className="pt-8">
                <div className="w-16 h-16 bg-purple-100 rounded-full flex items-center justify-center mx-auto mb-4">
                  <Brain className="text-purple-600" size={32} />
                </div>
                <h3 className="text-xl font-semibold text-ink-900 mb-2">AI সহায়তা</h3>
                <p className="text-ink-600">
                  ভুল ধরিয়ে দিয়ে তাৎক্ষণিক বাংলা ব্যাখ্যা ও সংশোধনের পরামর্শ।
                </p>
              </CardContent>
            </Card>
          </div>
        </div>
      </section>

      <AlponaDivider />

      {/* Exam Prep Section */}
      <section id="exam" className="py-16 md:py-24 px-6 md:px-10 xl:px-16 2xl:px-24 bg-white">
        <div className="max-w-[1400px] mx-auto">
          <div className="text-center mb-16">
            <Badge className="mb-3 bg-bengal-100 text-bengal-700 inline-block">পরীক্ষা প্রস্তুতি</Badge>
            <h2 className="text-3xl md:text-4xl font-bold text-ink-900 mb-4">
              পরীক্ষায় বাংলা ব্যাকরণে এগিয়ে থাকুন
            </h2>
            <p className="text-xl text-ink-600 max-w-2xl mx-auto">
              বাংলাদেশে অনেকেই শৈশব থেকে ইংরেজি শেখেন, কিন্তু বাংলা ব্যাকরণে দুর্বলতা থেকে যায় —
              অথচ এটি স্কুল থেকে বিসিএস পর্যন্ত গুরুত্বপূর্ণ। এখানে সেই ঘাটতি পূরণ হবে।
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-8">
            <Card className="hover:shadow-lg transition-shadow border-t-4 border-blue-400">
              <CardContent className="pt-8">
                <ScrollText className="text-blue-500 mb-3" size={28} />
                <h3 className="text-xl font-bold text-ink-900 mb-2">JSC ও SSC</h3>
                <p className="text-ink-600">
                  মাধ্যমিক স্তরের বাংলা ২য় পত্র — ভাষা, বানান, কারক-বিভক্তি ও রচনার ভিত্তি।
                </p>
              </CardContent>
            </Card>

            <Card className="hover:shadow-lg transition-shadow border-t-4 border-green-400">
              <CardContent className="pt-8">
                <GraduationCap className="text-green-500 mb-3" size={28} />
                <h3 className="text-xl font-bold text-ink-900 mb-2">HSC</h3>
                <p className="text-ink-600">
                  উচ্চ মাধ্যমিকের ব্যাকরণ — সমাস, সন্ধি, প্রত্যয়, অলংকার ও প্রয়োগ।
                </p>
              </CardContent>
            </Card>

            <Card className="hover:shadow-lg transition-shadow border-t-4 border-bengal-400">
              <CardContent className="pt-8">
                <Award className="text-bengal-500 mb-3" size={28} />
                <h3 className="text-xl font-bold text-ink-900 mb-2">বিসিএস ও নিয়োগ</h3>
                <p className="text-ink-600">
                  প্রতিযোগিতামূলক পরীক্ষার বাংলা — শুদ্ধিকরণ, বাগধারা, সমার্থক ও প্রয়োগ।
                </p>
              </CardContent>
            </Card>
          </div>

          <div className="text-center mt-10">
            <Link to={primaryTo}>
              <Button size="lg" className="gap-2">
                {primaryLabel} <ArrowRight size={18} />
              </Button>
            </Link>
          </div>
        </div>
      </section>

      {/* Levels Section */}
      <section id="levels" className="py-16 md:py-24 px-6 md:px-10 xl:px-16 2xl:px-24 bg-ink-50">
        <div className="max-w-[1400px] mx-auto">
          <div className="text-center mb-16">
            <h2 className="text-3xl md:text-4xl font-bold text-ink-900 mb-4">
              আপনার স্তর বেছে নিন
            </h2>
            <p className="text-xl text-ink-600">
              প্রাথমিক থেকে প্রতিযোগিতামূলক পরীক্ষা পর্যন্ত
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-8">
            <Card className="hover:shadow-lg transition-shadow">
              <CardContent className="pt-8">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-2xl font-bold text-bengal-600">প্রাথমিক</h3>
                  <Badge variant="secondary">শ্রেণি ৩-৫</Badge>
                </div>
                <p className="text-ink-600 mb-4">সহজ শব্দ, সাধারণ বাক্য গঠন, প্রাথমিক ব্যাকরণ</p>
                <ul className="space-y-2 text-ink-600">
                  <li className="flex items-center gap-2"><Star className="text-yellow-500" size={16} /> বর্ণমালা ও উচ্চারণ</li>
                  <li className="flex items-center gap-2"><Star className="text-yellow-500" size={16} /> সাধারণ শব্দ ভান্ডার</li>
                  <li className="flex items-center gap-2"><Star className="text-yellow-500" size={16} /> সরল বাক্য গঠন</li>
                </ul>
              </CardContent>
            </Card>

            <Card className="hover:shadow-lg transition-shadow">
              <CardContent className="pt-8">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-2xl font-bold text-bengal-600">মাধ্যমিক</h3>
                  <Badge variant="secondary">শ্রেণি ৬-১০</Badge>
                </div>
                <p className="text-ink-600 mb-4">জটিল বাক্য, কারক ও বিভক্তি, সমাস ও সন্ধি</p>
                <ul className="space-y-2 text-ink-600">
                  <li className="flex items-center gap-2"><Star className="text-yellow-500" size={16} /> কারক ও বিভক্তি</li>
                  <li className="flex items-center gap-2"><Star className="text-yellow-500" size={16} /> সমাস ও সন্ধি</li>
                  <li className="flex items-center gap-2"><Star className="text-yellow-500" size={16} /> প্রকৃতি ও প্রত্যয়</li>
                </ul>
              </CardContent>
            </Card>

            <Card className="hover:shadow-lg transition-shadow">
              <CardContent className="pt-8">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-2xl font-bold text-bengal-600">উচ্চতর</h3>
                  <Badge variant="secondary">HSC ও বিসিএস</Badge>
                </div>
                <p className="text-ink-600 mb-4">উন্নত ব্যাকরণ, শুদ্ধিকরণ, বাগধারা ও প্রয়োগ</p>
                <ul className="space-y-2 text-ink-600">
                  <li className="flex items-center gap-2"><Star className="text-yellow-500" size={16} /> অলংকার ও রস</li>
                  <li className="flex items-center gap-2"><Star className="text-yellow-500" size={16} /> বাক্য শুদ্ধিকরণ</li>
                  <li className="flex items-center gap-2"><Star className="text-yellow-500" size={16} /> বাগধারা ও প্রবাদ</li>
                </ul>
              </CardContent>
            </Card>
          </div>
        </div>
      </section>

      {/* Testimonials */}
      <section className="py-16 md:py-24 px-6 md:px-10 xl:px-16 2xl:px-24 bg-gradient-to-br from-blue-50 via-sky-50 to-white">
        <div className="max-w-[1400px] mx-auto">
          <div className="text-center mb-16">
            <h2 className="text-3xl md:text-4xl font-bold text-ink-900 mb-4">
              শিক্ষার্থীদের অভিজ্ঞতা
            </h2>
            <p className="text-xl text-ink-600">যাঁরা বাংলা শিখুন ব্যবহার করছেন</p>
          </div>

          <div className="grid md:grid-cols-3 gap-8">
            <Card>
              <CardContent className="pt-8">
                <div className="flex items-center mb-4">
                  <InitialAvatar name="স্বর্ণা ইসলাম" className="bg-bengal-100 text-bengal-700" />
                  <div className="ml-4">
                    <h4 className="font-semibold text-ink-900">স্বর্ণা ইসলাম</h4>
                    <p className="text-sm text-ink-600">শ্রেণি ৮ ছাত্রী</p>
                  </div>
                </div>
                <p className="text-ink-600">
                  "এই অ্যাপে আমার বাংলা ব্যাকরণ অনেক ভালো হয়েছে। কারক-বিভক্তি এখন সহজ লাগে।"
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="pt-8">
                <div className="flex items-center mb-4">
                  <InitialAvatar name="রাকিব হাসান" className="bg-blue-100 text-blue-700" />
                  <div className="ml-4">
                    <h4 className="font-semibold text-ink-900">রাকিব হাসান</h4>
                    <p className="text-sm text-ink-600">বিসিএস প্রার্থী</p>
                  </div>
                </div>
                <p className="text-ink-600">
                  "শুদ্ধিকরণ আর বাগধারার অনুশীলন প্রস্তুতিতে দারুণ কাজে দিয়েছে।"
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="pt-8">
                <div className="flex items-center mb-4">
                  <InitialAvatar name="নুসরাত জাহান" className="bg-green-100 text-green-700" />
                  <div className="ml-4">
                    <h4 className="font-semibold text-ink-900">নুসরাত জাহান</h4>
                    <p className="text-sm text-ink-600">অভিভাবক</p>
                  </div>
                </div>
                <p className="text-ink-600">
                  "আমার সন্তানের বাংলা শেখার জন্য এটি একটি চমৎকার মাধ্যম।"
                </p>
              </CardContent>
            </Card>
          </div>
        </div>
      </section>

      {/* CTA band */}
      <section className="py-16 px-6 md:px-10 xl:px-16 2xl:px-24 bg-bengal-600">
        <div className="max-w-4xl mx-auto text-center">
          <h2 className="text-3xl font-bold text-white mb-3">
            {isAuthenticated ? `স্বাগতম, ${user?.name}!` : 'আজই শুরু করুন'}
          </h2>
          <p className="text-bengal-100 mb-6">
            {isAuthenticated
              ? 'আপনার শেখা যেখানে থেমেছিল, সেখান থেকে চালিয়ে যান।'
              : 'বিনামূল্যে অ্যাকাউন্ট তৈরি করে শুদ্ধ বাংলা চর্চা শুরু করুন।'}
          </p>
          <Link to={primaryTo}>
            <Button size="lg" className="gap-2 bg-white text-bengal-700 hover:bg-gray-100">
              {primaryLabel} <ArrowRight size={18} />
            </Button>
          </Link>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-ink-900 text-white py-16 px-6 md:px-10 xl:px-16 2xl:px-24">
        <div className="max-w-[1400px] mx-auto">
          <div className="grid md:grid-cols-4 gap-8 mb-12">
            {/* Brand */}
            <div>
              <h3 className="text-2xl font-bold text-bengal-400 mb-4">বাংলা শিখুন</h3>
              <p className="text-ink-400 mb-4">
                প্রাথমিক থেকে বিসিএস পর্যন্ত AI-সহায়িত শুদ্ধ বাংলা ব্যাকরণ চর্চার প্ল্যাটফর্ম।
              </p>
              <div className="flex gap-4">
                <a href="https://github.com" className="text-ink-400 hover:text-bengal-400 transition-colors"><Github size={20} /></a>
                <a href="https://facebook.com" className="text-ink-400 hover:text-bengal-400 transition-colors"><Facebook size={20} /></a>
                <a href="mailto:info@banglashikhun.com" className="text-ink-400 hover:text-bengal-400 transition-colors"><Mail size={20} /></a>
              </div>
            </div>

            {/* Learn */}
            <div>
              <h4 className="text-lg font-semibold mb-4">শেখা</h4>
              <ul className="space-y-2">
                <li><a href="#features" className="text-ink-400 hover:text-bengal-400 transition-colors">বৈশিষ্ট্য</a></li>
                <li><a href="#exam" className="text-ink-400 hover:text-bengal-400 transition-colors">পরীক্ষা প্রস্তুতি</a></li>
                <li><a href="#levels" className="text-ink-400 hover:text-bengal-400 transition-colors">স্তরসমূহ</a></li>
              </ul>
            </div>

            {/* Account */}
            <div>
              <h4 className="text-lg font-semibold mb-4">অ্যাকাউন্ট</h4>
              <ul className="space-y-2">
                <li><Link to="/login" className="text-ink-400 hover:text-bengal-400 transition-colors">লগইন</Link></li>
                <li><Link to="/signup" className="text-ink-400 hover:text-bengal-400 transition-colors">সাইন-আপ</Link></li>
              </ul>
            </div>

            {/* Legal */}
            <div>
              <h4 className="text-lg font-semibold mb-4">আইনি</h4>
              <ul className="space-y-2">
                <li><a href="#" className="text-ink-400 hover:text-bengal-400 transition-colors">গোপনীয়তা নীতি</a></li>
                <li><a href="#" className="text-ink-400 hover:text-bengal-400 transition-colors">শর্তাবলী</a></li>
              </ul>
            </div>
          </div>

          {/* Divider */}
          <div className="border-t border-ink-800 pt-8">
            <div className="flex flex-col md:flex-row items-center justify-between gap-4">
              <p className="text-ink-400 text-sm">
                © ২০২৬ বাংলা শিখুন। সর্বাধিকার সংরক্ষিত। Made with <Heart size={16} className="inline text-bengal-600" /> for Bengali learners
              </p>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
