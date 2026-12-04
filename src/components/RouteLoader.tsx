import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';

/** Thin top progress bar that plays on every route change (not on first load). */
export function RouteProgress() {
  const { pathname } = useLocation();
  const first = useRef(true);
  const [run, setRun] = useState(0);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    setRun((n) => n + 1);
  }, [pathname]);

  if (run === 0) return null;
  // key restarts the CSS animation on each navigation
  return <div key={run} className="route-progress" aria-hidden="true" />;
}

/** Suspense fallback while a route's code chunk loads: the landing page's intro, small. A dotted
 *  route draws itself around the Wayvik logo while a plane circles it. */
export function PageLoader() {
  return (
    <div className="page-loader" role="status" aria-live="polite">
      <span className="pl-load" aria-hidden="true">
        <svg viewBox="0 0 120 120"><circle className="pl-load-route" cx="60" cy="60" r="52" /></svg>
        <img className="pl-load-logo" src="/watvik.png" alt="" />
        <span className="pl-load-orbit">
          <svg viewBox="0 0 24 24"><path transform="rotate(90 12 12)" d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5z" /></svg>
        </span>
      </span>
      <span className="pl-load-word">Wayvik</span>
      <span className="sr-only">Loading…</span>
    </div>
  );
}
