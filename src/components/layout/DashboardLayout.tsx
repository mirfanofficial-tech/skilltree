import { useEffect, useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import clsx from 'clsx';
import {
  ArrowRight,
  Award,
  BadgeDollarSign,
  BadgePercent,
  CircleDollarSign,
  Banknote,
  BookOpen,
  ChartColumn,
  Inbox,
  ChevronDown,
  ChevronLeft,
  ClipboardList,
  DatabaseBackup,
  Gauge,
  Gem,
  Gift,
  Store,
  Share2,
  ShoppingBag,
  Truck,
  HelpCircle,
  History,
  IdCard,
  House,
  LayoutDashboard,
  Link2,
  LogOut,
  Megaphone,
  Menu,
  Moon,
  Package,
  Receipt,
  RotateCcw,
  ScrollText,
  Settings,
  ShieldCheck,
  Star,
  Sun,
  Tag,
  Ticket,
  Trophy,
  User,
  UserPlus,
  Users,
  UsersRound,
  Video,
  X,
  type LucideIcon,
} from 'lucide-react';
import { Logo } from '@/components/Logo';
import { PageTransition } from '@/components/animation/PageTransition';
import { Button } from '@/components/ui/Button';
import { useAuth } from '@/hooks/useAuth';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useTheme } from '@/hooks/useTheme';
import { adminAccess } from '@/utils/permissions';
import { initials, titleCase } from '@/utils/format';
import { notify } from '@/utils/toast';

type NavItem = { to: string; label: string; icon: ReactNode; end?: boolean; children?: NavItem[] };
type Panel = 'student' | 'affiliate' | 'admin';

const PANEL_LABELS: Record<Panel, string> = {
  student: 'Student panel navigation',
  affiliate: 'Affiliate panel navigation',
  admin: 'Admin panel navigation',
};

const item = (to: string, label: string, Icon: LucideIcon, end?: boolean): NavItem => ({
  to,
  label,
  icon: <Icon className="h-5 w-5 shrink-0" strokeWidth={1.6} aria-hidden="true" />,
  end,
});

/** A menu with items under it; `to` is only a key, the group itself does not link anywhere. */
const group = (key: string, label: string, Icon: LucideIcon, children: NavItem[]): NavItem => ({
  ...item(key, label, Icon),
  children,
});

/** Without a package an affiliate sells products and withdraws earnings; the rest is for building a network. */
const PRODUCT_ONLY = new Set(['/affiliate', '/affiliate/products', '/affiliate/sales-commission', '/affiliate/payouts', '/affiliate/profile', '/affiliate/upgrade']);

const NAVIGATION: Record<Panel, NavItem[]> = {
  student: [
    item('/', 'Home', House, true),
    item('/dashboard', 'Dashboard', LayoutDashboard, true),
    item('/dashboard/courses', 'My Courses', BookOpen),
    item('/dashboard/certificates', 'Certificates', ScrollText),
    item('/dashboard/community', 'Community', UsersRound),
    item('/dashboard/profile', 'My Profile', User),
  ],
  affiliate: [
    item('/affiliate', 'Dashboard', LayoutDashboard, true),
    item('/affiliate/products', 'Sell Products', ShoppingBag),
    item('/affiliate/sales-commission', 'Sales Commission', CircleDollarSign),
    item('/affiliate/referrals', 'My Affiliates', UserPlus),
    item('/affiliate/discount-code', 'My Discount Code', Ticket),
    item('/affiliate/links', 'Link Generator', Link2),
    item('/affiliate/leaderboard', 'Leaderboard', Trophy),
    item('/affiliate/payouts', 'Withdrawals', Banknote),
    item('/affiliate/community', 'Community', UsersRound),
    item('/affiliate/marketing', 'Marketing Tools', Megaphone),
    item('/affiliate/trainings', 'Trainings', Video),
    item('/affiliate/discounts', 'Discounts', Tag),
    item('/affiliate/commission', 'Package Commission', BadgePercent),
    item('/affiliate/rewards', 'Rewards', Gift),
    item('/affiliate/profile', 'Profile', User),
    item('/affiliate/upgrade', 'Upgrade Plan', Gem),
  ],
  admin: [
    item('/admin', 'Overview', Gauge, true),
    item('/admin/packages', 'Packages', Package),
    item('/admin/courses', 'Courses & lessons', BookOpen),
    group('ecommerce', 'Ecommerce', Store, [
      item('/admin/products', 'Catalog', ShoppingBag),
      item('/admin/product-orders', 'Product sales', Truck),
      item('/admin/product-reviews', 'Reviews', Star),
      item('/admin/return-policy', 'Return policy', RotateCcw),
      item('/admin/shop-reports', 'Shop reports', ChartColumn),
    ]),
    group('sales', 'Sales', Receipt, [
      item('/admin/orders', 'Orders', CircleDollarSign),
      item('/admin/leads', 'Leads', Inbox),
    ]),
    group('users', 'Users', Users, [
      item('/admin/users', 'Users', User),
      item('/admin/roles', 'Roles & admins', ShieldCheck),
      item('/admin/team', 'Team', UsersRound),
    ]),
    group('affiliate', 'Affiliate', BadgeDollarSign, [
      item('/admin/affiliates', 'Affiliates', Users),
      item('/admin/discounts', 'Discount codes', Tag),
      item('/admin/ranks', 'Ranks', Award),
      item('/admin/payouts', 'Payouts', ClipboardList),
      item('/admin/kyc', 'KYC requests', IdCard),
    ]),
    item('/admin/reviews', 'Testimonials', Star),
    item('/admin/faqs', 'FAQs', HelpCircle),
    item('/admin/community', 'Community links', Share2),
    item('/admin/backups', 'Backups', DatabaseBackup),
    item('/admin/settings', 'Settings', Settings),
    item('/admin/audit-log', 'Audit log', History),
  ],
};

const navClass = (active: boolean, compact: boolean) =>
  clsx(
    'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition',
    compact && 'justify-center px-2',
    active
      ? 'bg-slate-200 text-slate-900 dark:bg-slate-800 dark:text-white'
      : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-900 dark:hover:text-white',
  );

export function DashboardLayout({ children }: { children: ReactNode }) {
  const { user, logout, refreshUser } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const reduced = useReducedMotion();
  const location = useLocation();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [closedGroups, setClosedGroups] = useState<string[]>([]);

  useEffect(() => setOpen(false), [location.pathname]);

  // A package bought since sign-in unlocks the network menu without signing in again.
  const isAffiliateArea = location.pathname.startsWith('/affiliate');
  useEffect(() => {
    if (isAffiliateArea) void refreshUser();
  }, [isAffiliateArea, refreshUser]);

  if (!user) return null;

  const panel: Panel = location.pathname.startsWith('/admin')
    ? 'admin'
    : location.pathname.startsWith('/affiliate')
      ? 'affiliate'
      : 'student';

  const switches: NavItem[] = [];
  if (panel !== 'student') switches.push(item('/dashboard', 'Student Panel', ArrowRight));
  if (panel !== 'affiliate' && user.roles.includes('affiliate')) {
    switches.push(item('/affiliate', 'Affiliate Panel', ArrowRight));
  }
  if (panel !== 'admin' && user.roles.includes('admin')) {
    switches.push(item('/admin', 'Admin Panel', ArrowRight));
  }

  const handleLogout = () => {
    logout();
    notify.success('You have been signed out.');
    navigate('/');
  };

  const renderLink = (entry: NavItem, compact: boolean, nested = false) => (
    <NavLink
      key={entry.to}
      to={entry.to}
      end={entry.end}
      title={compact ? entry.label : undefined}
      className={({ isActive }) => clsx(navClass(isActive, compact), nested && !compact && 'ml-4 py-2')}
    >
      {entry.icon}
      <span className={clsx('truncate', compact && 'sr-only')}>{entry.label}</span>
    </NavLink>
  );

  const renderEntry = (entry: NavItem, compact: boolean) => {
    if (!entry.children) return renderLink(entry, compact);
    const kids = entry.children.filter((child) => panel !== 'admin' || adminAccess(user, child.to) !== 'none');
    if (kids.length === 0) return null;
    // The icon-only sidebar has no room for a heading, so the items sit in a row of icons.
    if (compact) return kids.map((child) => renderLink(child, true));
    const hasActive = kids.some((child) => location.pathname.startsWith(child.to));
    const isOpen = hasActive || !closedGroups.includes(entry.to);
    return (
      <div key={entry.to}>
        <button
          type="button"
          aria-expanded={isOpen}
          onClick={() =>
            setClosedGroups((list) => (list.includes(entry.to) ? list.filter((key) => key !== entry.to) : [...list, entry.to]))
          }
          className={clsx(navClass(false, false), 'w-full')}
        >
          {entry.icon}
          <span className="flex-1 truncate text-left">{entry.label}</span>
          <ChevronDown className={clsx('h-4 w-4 transition-transform', isOpen && 'rotate-180')} aria-hidden="true" />
        </button>
        {isOpen && <div className="mt-1 space-y-1">{kids.map((child) => renderLink(child, false, true))}</div>}
      </div>
    );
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
      <nav className="flex-1 overflow-y-auto px-3 py-5" aria-label={PANEL_LABELS[panel]}>
        <div className="space-y-1">
          {NAVIGATION[panel]
            .filter((entry) => entry.children || panel !== 'admin' || adminAccess(user, entry.to) !== 'none')
            .filter((entry) => panel !== 'affiliate' || user.hasPackage !== false || user.isSuperAdmin || PRODUCT_ONLY.has(entry.to))
            .map((entry) => renderEntry(entry, compact))}
        </div>
        {switches.length > 0 && (
          <div className="mt-4 space-y-2 border-t border-slate-200 pt-4 dark:border-slate-800">
            {switches.map((entry) => (
              <Link
                key={entry.to}
                to={entry.to}
                title={compact ? entry.label : undefined}
                className={navClass(true, compact)}
              >
                {entry.icon}
                <span className={clsx('truncate', compact && 'sr-only')}>{entry.label}</span>
              </Link>
            ))}
          </div>
        )}
      </nav>
      <div className="border-t border-slate-200 p-3 dark:border-slate-800">
        {panel === 'admin' && (
          <Link to="/" className={navClass(false, compact)}>
            <ChevronLeft className="h-5 w-5" /> <span className={clsx(compact && 'sr-only')}>Back to site</span>
          </Link>
        )}
        <button
          type="button"
          onClick={handleLogout}
          className={clsx(
            'flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-medium text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40',
            compact && 'justify-center px-2',
          )}
        >
          <LogOut className="h-5 w-5" /> <span className={clsx(compact && 'sr-only')}>Sign out</span>
        </button>
      </div>
    </div>
  );

  return (
    <div
      className={clsx(
        'min-h-screen bg-slate-50 text-slate-900 transition-[padding] duration-200 ease-out dark:bg-slate-950 dark:text-slate-100',
        collapsed ? 'lg:pl-20' : 'lg:pl-64',
        'print:!pl-0',
      )}
    >
      <aside
        className={clsx(
          'fixed inset-y-0 left-0 z-40 hidden border-r border-slate-200 transition-[width] duration-200 ease-out dark:border-slate-800 lg:block print:!hidden',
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
        <header className="sticky top-0 z-30 flex print:hidden h-16 items-center justify-between border-b border-slate-200 bg-white/90 px-4 backdrop-blur dark:border-slate-800 dark:bg-slate-950/90 sm:px-6">
          <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 lg:hidden"
            aria-label="Open navigation"
          >
            <Menu className="h-5 w-5" />
          </button>
          <Logo className="lg:hidden [&_svg]:h-8" />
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
              {user.avatarUrl ? (
                <img src={user.avatarUrl} alt="" referrerPolicy="no-referrer" className="h-7 w-7 rounded-full object-cover" />
              ) : (
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-brand-600 text-[11px] font-bold text-white">
                  {initials(user.name)}
                </span>
              )}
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
