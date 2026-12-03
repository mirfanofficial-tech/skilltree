import type { ReactNode } from 'react';
import { AnimatePresence } from 'framer-motion';
import { useLocation } from 'react-router-dom';
import { Navbar } from './Navbar';
import { Footer } from './Footer';
import { PageTransition } from '@/components/animation/PageTransition';
import { CustomCursor } from '@/components/animation/CustomCursor';
import { SmoothScroll } from '@/components/animation/SmoothScroll';
import { USE_MOCKS } from '@/services/apiClient';

export function SiteLayout({ children }: { children: ReactNode }) {
  const location = useLocation();

  return (
    <div className="flex min-h-screen flex-col bg-canvas text-ink-900 transition-colors dark:bg-ink-950 dark:text-ink-50">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-brand-800 focus:px-5 focus:py-2.5 focus:text-sm focus:font-semibold focus:text-white"
      >
        Skip to content
      </a>
      <SmoothScroll />
      <CustomCursor />
      <Navbar />
      <main id="main-content" className="flex-1">
        <AnimatePresence mode="wait" initial={false}>
          <PageTransition key={location.pathname}>{children}</PageTransition>
        </AnimatePresence>
      </main>
      <Footer />
      {USE_MOCKS && (
        <span className="pointer-events-none fixed bottom-3 left-3 z-50 rounded-full bg-ink-950/85 px-3 py-1 text-[10px] font-medium uppercase tracking-widest text-accent-200">
          Demo data
        </span>
      )}
    </div>
  );
}
