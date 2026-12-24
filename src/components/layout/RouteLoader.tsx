import { useLayoutEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';

const SHOW_MS = 1000; // how long the logo stays fully visible
const FADE_MS = 400; // must match the .site-loader opacity transition in index.html

/**
 * Brief logo overlay on every page change inside the app (the first load is handled
 * by the static loader in index.html). The new page renders underneath, so nothing
 * shifts when the overlay fades out. Skipped on admin and dashboard pages.
 */
export const RouteLoader: React.FC = () => {
  const { pathname } = useLocation();
  // Last path the overlay ran for. Comparing paths (not counting renders) means React
  // StrictMode's double effect run in dev can't trigger a second loader on first load.
  const lastPath = useRef(pathname);
  const [phase, setPhase] = useState<'hidden' | 'visible' | 'fading'>('hidden');

  // useLayoutEffect (not useEffect) so the overlay is up before the browser paints the new
  // page; with useEffect the new page could flash for a frame (e.g. back/forward, lazy routes).
  useLayoutEffect(() => {
    if (lastPath.current === pathname) return;
    lastPath.current = pathname;
    // No loader when opening the Cars list or a car's details page (/cars, /cars/, /cars/:id):
    // browsing the fleet should feel instant. Matches the first-load rule in index.html.
    const isCarsSection = pathname === '/cars' || pathname.startsWith('/cars/');
    if (pathname.startsWith('/admin') || pathname.startsWith('/dashboard') || isCarsSection) {
      setPhase('hidden');
      return;
    }

    setPhase('visible');
    const fadeTimer = window.setTimeout(() => setPhase('fading'), SHOW_MS);
    const hideTimer = window.setTimeout(() => setPhase('hidden'), SHOW_MS + FADE_MS);
    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(hideTimer);
    };
  }, [pathname]);

  if (phase === 'hidden') return null;

  return (
    <div className={`site-loader${phase === 'fading' ? ' is-hidden' : ''}`} aria-hidden="true">
      <img src="/logo.png" alt="" width={480} height={113} />
    </div>
  );
};
