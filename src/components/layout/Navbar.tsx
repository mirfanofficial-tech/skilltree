import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import clsx from 'clsx';
import {
  ChevronDown,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  ShoppingCart,
  Sun,
  UserCircle,
  X,
} from 'lucide-react';
import { Logo } from '@/components/Logo';
import { animation } from '@/config/animation';
import { buttonClasses } from '@/components/ui/Button';
import { StaggerItem } from '@/components/animation/Stagger';
import { useCart } from '@/context/CartContext';
import { useAuth } from '@/hooks/useAuth';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useTheme } from '@/hooks/useTheme';
import { initials } from '@/utils/format';
import { notify } from '@/utils/toast';

const publicLinks = [
  { to: '/', label: 'Home', end: true },
  { to: '/courses', label: 'Courses' },
  { to: '/packages', label: 'Packages' },
  { to: '/shop', label: 'Shop' },
  { to: '/about', label: 'About' },
  { to: '/reviews', label: 'Reviews' },
  { to: '/blogs', label: 'Blog' },
  { to: '/contact', label: 'Contact' },
];

export function Navbar() {
  const { user, isAuthenticated, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { count: cartCount } = useCart();
  const reduced = useReducedMotion();
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [userMenu, setUserMenu] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    setMobileOpen(false);
    setUserMenu(false);
  }, [location.pathname]);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const dashboardPath = user?.roles.includes('admin')
    ? '/admin'
    : user?.roles.includes('affiliate')
      ? '/affiliate'
      : '/dashboard';

  const handleLogout = () => {
    logout();
    notify.success('You have been signed out.');
    navigate('/');
  };

  return (
    <header className="sticky top-0 z-40 px-3 pt-3 sm:px-5 sm:pt-4">
      <nav
        className={clsx(
          'mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 rounded-full border px-3 transition-[background-color,box-shadow,border-color] duration-300 sm:px-4',
          scrolled
            ? 'border-ink-200/80 bg-canvas-soft/90 shadow-nav backdrop-blur-xl dark:border-ink-800 dark:bg-ink-950/85'
            : 'border-ink-200/60 bg-canvas-soft/70 shadow-nav backdrop-blur-md dark:border-ink-800/80 dark:bg-ink-950/70',
        )}
        aria-label="Main navigation"
      >
        <Logo className="pl-1" />

        <div className="hidden items-center gap-0.5 lg:flex">
          {publicLinks.map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              end={link.end}
              className={({ isActive }) =>
                clsx(
                  'relative rounded-full px-2 py-2 text-[13px] xl:px-3.5 xl:text-[14px] font-medium tracking-tight transition-colors duration-200',
                  isActive
                    ? 'bg-ink-950 text-accent-200 dark:bg-accent-300 dark:text-ink-950'
                    : 'text-ink-600 hover:bg-ink-100 hover:text-ink-950 dark:text-ink-300 dark:hover:bg-ink-900 dark:hover:text-white',
                )
              }
            >
              {link.label}
            </NavLink>
          ))}
        </div>

        <div className="flex items-center gap-1.5">
          <Link
            to="/cart"
            className="relative inline-flex h-9 w-9 items-center justify-center rounded-full text-ink-500 transition-colors hover:bg-ink-100 hover:text-ink-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:text-ink-300 dark:hover:bg-ink-900 dark:hover:text-white"
            aria-label={cartCount ? `Cart, ${cartCount} ${cartCount === 1 ? 'item' : 'items'}` : 'Cart'}
          >
            <ShoppingCart className="h-[18px] w-[18px]" aria-hidden="true" />
            {cartCount > 0 && (
              <span className="absolute -right-0.5 -top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-brand-700 px-1 text-[10px] font-bold text-white dark:bg-accent-300 dark:text-ink-950">
                {cartCount > 99 ? '99+' : cartCount}
              </span>
            )}
          </Link>
          <button
            type="button"
            onClick={toggleTheme}
            className="inline-flex h-9 w-9 items-center justify-center rounded-full text-ink-500 transition-colors hover:bg-ink-100 hover:text-ink-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:text-ink-300 dark:hover:bg-ink-900 dark:hover:text-white"
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          >
            <motion.span
              key={theme}
              className="inline-flex"
              initial={{ rotate: reduced ? 0 : -90, opacity: 0 }}
              animate={{ rotate: 0, opacity: 1 }}
              transition={{ duration: reduced ? 0 : 0.25, ease: 'easeOut' }}
            >
              {theme === 'dark' ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
            </motion.span>
          </button>

          {isAuthenticated && user ? (
            <div className="relative hidden lg:block">
              <button
                type="button"
                onClick={() => setUserMenu((open) => !open)}
                className="flex items-center gap-2 rounded-full border border-ink-200/80 bg-white/60 p-1 pr-2.5 transition-colors hover:border-brand-300 hover:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:border-ink-800 dark:bg-ink-900/60 dark:hover:border-brand-700"
                aria-expanded={userMenu}
                aria-haspopup="menu"
              >
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-brand-800 text-[11px] font-bold text-accent-200 dark:bg-accent-300 dark:text-ink-950">
                  {initials(user.name)}
                </span>
                <span className="max-w-24 truncate text-[14px] font-medium text-ink-700 dark:text-ink-200">
                  {user.name.split(' ')[0]}
                </span>
                <motion.span
                  animate={{ rotate: userMenu ? 180 : 0 }}
                  transition={{ duration: reduced ? 0 : 0.2 }}
                  className="inline-flex"
                >
                  <ChevronDown className="h-3.5 w-3.5 text-ink-400" />
                </motion.span>
              </button>
              <AnimatePresence>
                {userMenu && (
                  <motion.div
                    role="menu"
                    className="absolute right-0 top-full mt-3 w-60 overflow-hidden rounded-3xl border border-ink-200/80 bg-canvas-soft p-1.5 shadow-lift dark:border-ink-800 dark:bg-ink-900"
                    initial={{ opacity: 0, y: reduced ? 0 : -6, scale: reduced ? 1 : 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: reduced ? 0 : -6, scale: reduced ? 1 : 0.98 }}
                    transition={{ duration: reduced ? 0.12 : 0.2 }}
                  >
                    <div className="rounded-2xl bg-ink-100/50 px-3.5 py-2.5 dark:bg-ink-800/50">
                      <p className="truncate text-sm font-semibold text-ink-950 dark:text-white">{user.name}</p>
                      <p className="truncate text-xs text-ink-500 dark:text-ink-400">{user.email}</p>
                    </div>
                    <Link
                      role="menuitem"
                      to={dashboardPath}
                      className="mt-1 flex items-center gap-2.5 rounded-2xl px-3.5 py-2.5 text-sm text-ink-600 transition-colors hover:bg-ink-100 hover:text-ink-950 dark:text-ink-300 dark:hover:bg-ink-800 dark:hover:text-white"
                    >
                      <LayoutDashboard className="h-4 w-4" /> My dashboard
                    </Link>
                    <Link
                      role="menuitem"
                      to="/dashboard/profile"
                      className="flex items-center gap-2.5 rounded-2xl px-3.5 py-2.5 text-sm text-ink-600 transition-colors hover:bg-ink-100 hover:text-ink-950 dark:text-ink-300 dark:hover:bg-ink-800 dark:hover:text-white"
                    >
                      <UserCircle className="h-4 w-4" /> Profile settings
                    </Link>
                    <button
                      role="menuitem"
                      type="button"
                      onClick={handleLogout}
                      className="flex w-full items-center gap-2.5 rounded-2xl px-3.5 py-2.5 text-left text-sm text-rose-600 transition-colors hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40"
                    >
                      <LogOut className="h-4 w-4" /> Sign out
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          ) : (
            <div className="hidden items-center gap-1.5 lg:flex">
              <Link to="/login" className={buttonClasses('ghost', 'sm', 'whitespace-nowrap')}>
                Log in
              </Link>
              <Link to="/register" className={buttonClasses('secondary', 'sm', 'whitespace-nowrap px-4 xl:px-5')}>
                Get started
              </Link>
            </div>
          )}

          <button
            type="button"
            onClick={() => setMobileOpen((open) => !open)}
            className="inline-flex h-9 w-9 items-center justify-center rounded-full text-ink-700 transition-colors hover:bg-ink-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:text-ink-200 dark:hover:bg-ink-900 lg:hidden"
            aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </nav>

      <AnimatePresence>
        {mobileOpen && (
          <>
            <motion.div
              key="mobile-backdrop"
              className="fixed inset-0 z-40 bg-ink-950/40 backdrop-blur-sm lg:hidden"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: animation.duration.fast }}
              onClick={() => setMobileOpen(false)}
              aria-hidden="true"
            />
            <motion.div
              key="mobile-menu"
              className="fixed inset-x-3 top-[5.25rem] z-50 overflow-hidden rounded-[1.75rem] border border-ink-200/80 bg-canvas-soft p-3 shadow-lift dark:border-ink-800 dark:bg-ink-950 lg:hidden"
              initial={{ opacity: 0, y: reduced ? 0 : -10, scale: reduced ? 1 : 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: reduced ? 0 : -10, scale: reduced ? 1 : 0.98 }}
              transition={{ duration: reduced ? 0.12 : 0.24, ease: 'easeOut' }}
            >
              <div className="flex flex-col gap-0.5">
                {publicLinks.map((link) => (
                  <StaggerItem key={link.to}>
                    <NavLink
                      to={link.to}
                      end={link.end}
                      className={({ isActive }) =>
                        clsx(
                          'block rounded-2xl px-4 py-3 text-[15px] font-medium transition-colors',
                          isActive
                            ? 'bg-ink-950 text-accent-200 dark:bg-accent-300 dark:text-ink-950'
                            : 'text-ink-700 hover:bg-ink-100 dark:text-ink-200 dark:hover:bg-ink-900',
                        )
                      }
                    >
                      {link.label}
                    </NavLink>
                  </StaggerItem>
                ))}
                <div className="my-2 border-t border-ink-200/70 dark:border-ink-800" />
                {isAuthenticated ? (
                  <>
                    <StaggerItem>
                      <Link
                        to={dashboardPath}
                        className="flex items-center gap-2.5 rounded-2xl px-4 py-3 text-sm font-medium text-ink-700 hover:bg-ink-100 dark:text-ink-200 dark:hover:bg-ink-900"
                      >
                        <GraduationCap className="h-4 w-4" /> Dashboard
                      </Link>
                    </StaggerItem>
                    <StaggerItem>
                      <Link
                        to="/dashboard/profile"
                        className="flex items-center gap-2.5 rounded-2xl px-4 py-3 text-sm font-medium text-ink-700 hover:bg-ink-100 dark:text-ink-200 dark:hover:bg-ink-900"
                      >
                        <UserCircle className="h-4 w-4" /> Profile
                      </Link>
                    </StaggerItem>
                    <StaggerItem>
                      <button
                        type="button"
                        onClick={handleLogout}
                        className="flex w-full items-center gap-2.5 rounded-2xl px-4 py-3 text-left text-sm font-medium text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40"
                      >
                        <LogOut className="h-4 w-4" /> Sign out
                      </button>
                    </StaggerItem>
                  </>
                ) : (
                  <StaggerItem>
                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <Link to="/login" className={buttonClasses('outline', 'md')}>
                        Log in
                      </Link>
                      <Link to="/register" className={buttonClasses('secondary', 'md')}>
                        Get started
                      </Link>
                    </div>
                  </StaggerItem>
                )}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </header>
  );
}
