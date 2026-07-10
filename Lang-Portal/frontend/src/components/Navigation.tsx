import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import {
  Menu, X, Settings, Book, GraduationCap, FolderOpen,
  Home, MessageCircle, BookOpen, Keyboard,
  HelpCircle, Layers, PenLine, Mic, Gamepad2, LogOut, Wrench, Sparkles,
} from 'lucide-react';

interface NavItem {
  path: string;
  label: string;
  icon: React.ComponentType<any>;
}

export default function Navigation() {
  const [isOpen, setIsOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const { user, logout } = useAuth();

  const isActive = (path: string) => location.pathname === path;

  const handleLogout = async () => {
    await logout();
    setIsOpen(false);
    navigate('/', { replace: true });
  };

  const mainItems: NavItem[] = [
    { path: '/dashboard',        label: 'ড্যাশবোর্ড',   icon: Home       },
    { path: '/practice',         label: 'দৈনিক অনুশীলন', icon: Sparkles   },
    { path: '/study_activities', label: 'পাঠ তালিকা',   icon: BookOpen   },
    { path: '/words',            label: 'শব্দভাণ্ডার',   icon: Book       },
    { path: '/groups',           label: 'শব্দ গ্রুপ',    icon: FolderOpen },
    { path: '/study_sessions',   label: 'সেশন ইতিহাস',  icon: GraduationCap },
    { path: '/ai-chat',          label: 'AI সহায়তা',    icon: MessageCircle },
    { path: '/settings',         label: 'সেটিংস',        icon: Settings   },
  ];

  const gameItems: NavItem[] = [
    { path: '/study_activities/1/typing_tutor', label: 'টাইপিং টিউটর', icon: Keyboard },
    { path: '/text-adventure', label: 'টেক্সট অ্যাডভেঞ্চার', icon: Gamepad2 },
  ];

  const learningItems: NavItem[] = [
    { path: '/grammar-quiz',     label: 'ব্যাকরণ কুইজ',  icon: HelpCircle },
    { path: '/flashcards',       label: 'ফ্ল্যাশকার্ড',   icon: Layers     },
    { path: '/sentence-builder', label: 'বাক্য গঠন',      icon: PenLine    },
    { path: '/pronunciation',    label: 'উচ্চারণ',        icon: Mic        },
  ];

  function NavLink({ path, label, icon: Icon, activeClass = 'bg-bengal-100 text-bengal-700' }: NavItem & { activeClass?: string }) {
    const active = isActive(path);
    return (
      <Link
        to={path}
        onClick={() => setIsOpen(false)}
        className={`
          flex items-center gap-3 px-4 py-2.5 rounded-xl transition-all text-sm font-medium
          ${active ? `${activeClass} font-bold shadow-sm` : 'text-ink-600 hover:bg-ink-100 hover:text-ink-900'}
        `}
      >
        <Icon size={18} />
        <span>{label}</span>
      </Link>
    );
  }

  function SectionLabel({ icon: Icon, label }: { icon: React.ComponentType<any>; label: string }) {
    return (
      <p className="flex items-center gap-1.5 px-4 text-[10px] font-black uppercase tracking-widest text-ink-400 mt-4 mb-1.5">
        <Icon size={12} /> {label}
      </p>
    );
  }

  const initial = user?.name?.trim()?.[0] || 'শ';

  return (
    <>
      {/* Mobile hamburger */}
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="fixed top-4 left-4 z-50 md:hidden"
      >
        {isOpen ? <X size={24} /> : <Menu size={24} />}
      </button>

      {/* Mobile overlay */}
      {isOpen && (
        <div
          className="fixed inset-0 bg-black/50 z-30 md:hidden"
          onClick={() => setIsOpen(false)}
        />
      )}

      {/* Sidebar */}
      <nav className={`
        fixed left-0 top-0 bottom-0 w-60 bg-white border-r border-ink-100 z-40 shadow-lg
        transform transition-transform duration-300
        ${isOpen ? 'translate-x-0' : '-translate-x-full'}
        md:relative md:translate-x-0 md:shadow-none shrink-0
      `}>
        <div className="flex flex-col h-full pt-16 md:pt-0">

          {/* Logo */}
          <div className="px-5 py-4 border-b border-ink-100 hidden md:block">
            <h1 className="text-lg font-black text-bengal-600">বাংলা শিখুন</h1>
            <p className="text-xs text-ink-400 font-medium mt-0.5">শুদ্ধ বাংলা ব্যাকরণ</p>
          </div>

          {/* Scrollable nav */}
          <div className="flex-1 overflow-y-auto px-3 py-3">

            {/* Main nav */}
            {mainItems.map(item => <NavLink key={item.path} {...item} />)}

            {/* Games */}
            <SectionLabel icon={Gamepad2} label="গেমস" />
            {gameItems.map(item => (
              <Link
                key={item.path}
                to={item.path}
                onClick={() => setIsOpen(false)}
                className={`
                  flex items-center gap-3 px-4 py-2.5 rounded-xl transition-all text-sm font-medium
                  ${location.pathname.includes('typing_tutor') || location.pathname.includes('text-adventure')
                    ? 'bg-indigo-50 text-indigo-700 font-bold shadow-sm'
                    : 'text-ink-600 hover:bg-ink-100 hover:text-ink-900'}
                `}
              >
                <item.icon size={18} />
                <span>{item.label}</span>
              </Link>
            ))}

            {/* Learning Tools */}
            <SectionLabel icon={Wrench} label="শিক্ষার সরঞ্জাম" />
            {learningItems.map(item => (
              <NavLink key={item.path} {...item} activeClass="bg-emerald-50 text-emerald-700" />
            ))}

          </div>

          {/* User + logout */}
          <div className="border-t border-ink-100 px-3 py-3">
            {user && (
              <div className="flex items-center gap-2.5 px-2 py-2 mb-1">
                <div className="w-9 h-9 rounded-full bg-bengal-100 text-bengal-700 flex items-center justify-center font-bold shrink-0">
                  {initial}
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-ink-800 truncate">{user.name}</p>
                  <p className="text-[11px] text-ink-400 truncate">{user.email}</p>
                </div>
              </div>
            )}
            <button
              onClick={handleLogout}
              className="w-full flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm font-medium text-ink-600 hover:bg-red-50 hover:text-danger transition-all"
            >
              <LogOut size={18} />
              <span>লগ-আউট</span>
            </button>
          </div>
        </div>
      </nav>
    </>
  );
}
