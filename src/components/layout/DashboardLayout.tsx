import { useEffect, useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import clsx from 'clsx';
import {
  Award,
  BadgeDollarSign,
  BookOpen,
  ChevronLeft,
  ClipboardList,
  FileText,
  Gauge,
  HelpCircle,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Package,
  Receipt,
  Settings,
  ShieldCheck,
  Star,
  Sun,
  Users,
  UsersRound,
  X,
} from 'lucide-react';
import { Logo } from '@/components/Logo';
import { PageTransition } from '@/components/animation/PageTransition';
import { Button } from '@/components/ui/Button';
import { useAuth } from '@/hooks/useAuth';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useTheme } from '@/hooks/useTheme';
import { initials, titleCase } from '@/utils/format';
import { notify } from '@/utils/toast';

type NavItem = { to: string; label: string; icon: ReactNode; end?: boolean };
type NavGroup = { label: string; items: NavItem[] };

export function DashboardLayout({ children }: { children: ReactNode }) {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const reduced = useReducedMotion();
  const location = useLocation();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => setOpen(false), [location.pathname]);

  if (!user) return null;

  const groups: NavGroup[] = [];
  if (user.roles.includes('admin')) {
    groups.push({
      label: 'Administration',
      items: [
        { to: '/admin', label: 'Overview', icon: <Gauge className="h-4 w-4" />, end: true },
        { to: '/admin/packages', label: 'Packages', icon: <Package className="h-4 w-4" /> },
        { to: '/admin/courses', label: 'Courses & lessons', icon: <BookOpen className="h-4 w-4" /> },
        { to: '/admin/users', label: 'Users', icon: <Users className="h-4 w-4" /> },
        { to: '/admin/orders', label: 'Orders', icon: <Receipt className="h-4 w-4" /> },
        { to: '/admin/affiliates', label: 'Affiliates', icon: <BadgeDollarSign className="h-4 w-4" /> },
        { to: '/admin/ranks', label: 'Ranks', icon: <Award className="h-4 w-4" /> },
        { to: '/admin/payouts', label: 'Payouts', icon: <ClipboardList className="h-4 w-4" /> },
        { to: '/admin/reviews', label: 'Reviews', icon: <Star className="h-4 w-4" /> },
        { to: '/admin/team', label: 'Team', icon: <UsersRound className="h-4 w-4" /> },
        { to: '/admin/faqs', label: 'FAQs', icon: <HelpCircle className="h-4 w-4" /> },
        { to: '/admin/settings', label: 'Settings', icon: <Settings className="h-4 w-4" /> },
        { to: '/admin/audit-log', label: 'Audit log', icon: <History className="h-4 w-4" /> },
      ],
    });
  }
  if (user.roles.includes('affiliate')) {
    groups.push({
      label: 'Affiliate',
      items: [
        { to: '/affiliate', label: 'Affiliate dashboard', icon: <BadgeDollarSign className="h-4 w-4" />, end: true },
        { to: '/affiliate/referrals', label: 'Referrals', icon: <Users className="h-4 w-4" /> },
        { to: '/affiliate/payouts', label: 'My payouts', icon: <Receipt className="h-4 w-4" /> },
      ],
    });
  }
  groups.push({
    label: 'Learning',
    items: [
      { to: '/dashboard', label: 'My dashboard', icon: <LayoutDashboard className="h-4 w-4" />, end: true },
      { to: '/dashboard/orders', label: 'Orders & invoices', icon: <FileText className="h-4 w-4" /> },
      { to: '/dashboard/profile', label: 'Profile & password', icon: <ShieldCheck className="h-4 w-4" /> },
    ],
  });

  const onAffiliatePage = location.pathname.startsWith('/affiliate');
  const canSwitchPanel = user.roles.includes('affiliate');

  const handleLogout = () => {
    logout();
    notify.success('You have been signed out.');
    navigate('/');
  };

  const renderSidebar = (compact: boolean) => (
    <div className="flex h-full flex-col bg-white dark:bg-slate-950">
      <div
        className={clsx(
          'flex h-16 items-center border-b border-slate-200 dark:border-slate-800',
          compact ? 'justify-center px-2' : 'justify-between px-5',
        )}
      >
        <Logo compact={compact} />
        <button
          type="button"
          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 lg:hidden"
          onClick={() => setOpen(false)}
          aria-label="Close navigation"
        >
          <X className="h-5 w-5" />
        </button>
      </div>
      <nav className="flex-1 space-y-6 overflow-y-auto px-3 py-5" aria-label="Dashboard navigation">
        {groups.map((group) => (
          <div key={group.label}>
            <p
              className={clsx(
                'mb-2 px-3 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500',
                compact && 'sr-only',
              )}
            >
              {group.label}
            </p>
            <div className="space-y-1">
              {group.items.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    clsx(
                      'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition',
                      compact && 'justify-center px-2',
                      isActive
                        ? 'bg-brand-50 text-brand-700 dark:bg-brand-950 dark:text-brand-200'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-900 dark:hover:text-white',
                    )
                  }
                >
                  {item.icon}
                  <span className={clsx('truncate', compact && 'sr-only')}>{item.label}</span>
                </NavLink>
              ))}
            </div>
          </div>
        ))}
      </nav>
      <div className="border-t border-slate-200 p-3 dark:border-slate-800">
        <Link
          to="/"
          className={clsx(
            'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-900',
            compact && 'justify-center px-2',
          )}
        >
          <ChevronLeft className="h-4 w-4" /> <span className={clsx(compact && 'sr-only')}>Back to site</span>
        </Link>
        <button
          type="button"
          onClick={handleLogout}
          className={clsx(
            'flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-medium text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40',
            compact && 'justify-center px-2',
          )}
        >
          <LogOut className="h-4 w-4" /> <span className={clsx(compact && 'sr-only')}>Sign out</span>
        </button>
        {canSwitchPanel && (
          <Link
            to={onAffiliatePage ? '/dashboard' : '/affiliate'}
            className={clsx(
              'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800/60',
              compact && 'justify-center px-2',
            )}
            title={onAffiliatePage ? 'Switch to learning dashboard' : 'Switch to affiliate dashboard'}
          >
            {onAffiliatePage ? <BookOpen className="h-4 w-4" /> : <BadgeDollarSign className="h-4 w-4" />}
            <span className={clsx('truncate', compact && 'sr-only')}>
              {onAffiliatePage ? 'Learning dashboard' : 'Affiliate dashboard'}
            </span>
          </Link>
        )}
      </div>
    </div>
  );

  return (
    <div
      className={clsx(
        'min-h-screen bg-slate-50 text-slate-900 transition-[padding] duration-200 ease-out dark:bg-slate-950 dark:text-slate-100',
        collapsed ? 'lg:pl-20' : 'lg:pl-64',
      )}
    >
      <aside
        className={clsx(
          'fixed inset-y-0 left-0 z-40 hidden border-r border-slate-200 transition-[width] duration-200 ease-out dark:border-slate-800 lg:block',
          collapsed ? 'w-20' : 'w-64',
        )}
      >
        {renderSidebar(collapsed)}
      </aside>

      <AnimatePresence>
        {open && (
          <div className="fixed inset-0 z-50 lg:hidden">
            <motion.div
              className="absolute inset-0 bg-slate-950/50"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: reduced ? 0 : 0.2 }}
              onClick={() => setOpen(false)}
              aria-hidden="true"
            />
            <motion.aside
              className="absolute inset-y-0 left-0 w-72 max-w-[85vw] border-r border-slate-200 shadow-xl dark:border-slate-800"
              initial={{ x: reduced ? 0 : '-100%', opacity: reduced ? 0 : 1 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: reduced ? 0 : '-100%', opacity: reduced ? 0 : 1 }}
              transition={{ duration: reduced ? 0.15 : 0.3, ease: 'easeOut' }}
            >
              {renderSidebar(false)}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      <div>
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-slate-200 bg-white/90 px-4 backdrop-blur dark:border-slate-800 dark:bg-slate-950/90 sm:px-6">
          <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 lg:hidden"
            aria-label="Open navigation"
          >
            <Menu className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={() => setCollapsed((value) => !value)}
            className="hidden rounded-lg p-2 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 lg:block"
            aria-label={collapsed ? 'Expand navigation' : 'Collapse navigation'}
            aria-expanded={!collapsed}
          >
            <motion.span
              className="inline-flex"
              animate={{ rotate: collapsed ? 180 : 0 }}
              transition={{ duration: reduced ? 0 : 0.2, ease: 'easeOut' }}
            >
              <ChevronLeft className="h-5 w-5" />
            </motion.span>
          </button>
          </div>
          <p className="hidden text-sm font-medium text-slate-500 dark:text-slate-400 sm:block">
            {titleCase(location.pathname.split('/').filter(Boolean)[0] || 'Dashboard')}
          </p>
          <div className="ml-auto flex items-center gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              className="rounded-lg p-2 text-slate-500 transition-colors hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            >
              <motion.span
                key={theme}
                className="inline-flex"
                initial={{ rotate: reduced ? 0 : -90, opacity: 0 }}
                animate={{ rotate: 0, opacity: 1 }}
                transition={{ duration: reduced ? 0 : 0.25, ease: 'easeOut' }}
              >
                {theme === 'dark' ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
              </motion.span>
            </button>
            <div className="flex items-center gap-2 rounded-full bg-slate-100 py-1 pl-1 pr-3 dark:bg-slate-800">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-brand-600 text-[11px] font-bold text-white">
                {initials(user.name)}
              </span>
              <span className="hidden max-w-32 truncate text-xs font-semibold text-slate-700 dark:text-slate-200 sm:block">
                {user.name}
              </span>
            </div>
          </div>
        </header>
        <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
          <AnimatePresence mode="wait" initial={false}>
            <PageTransition key={location.pathname} compact>
              {children}
            </PageTransition>
          </AnimatePresence>
        </main>
      </div>
    </div>
  );
}

export function BackToSiteButton() {
  return (
    <Link to="/">
      <Button variant="ghost" size="sm">
        <ChevronLeft className="h-4 w-4" /> Back to site
      </Button>
    </Link>
  );
}
