import React, { useEffect, useRef } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { motion } from 'motion/react';
import NavRail from './NavRail';
import StatusLine from './StatusLine';
import { EASE_OUT, getTransition } from '../lib/motion';
import useReducedMotion from '../hooks/useReducedMotion';

export default function AppLayout() {
  const location = useLocation();
  const reducedMotion = useReducedMotion();
  const hasMountedRef = useRef(false);

  useEffect(() => {
    hasMountedRef.current = true;
  }, []);

  const shouldAnimateRoute = hasMountedRef.current && !reducedMotion;

  return (
    <div className="flex min-h-screen bg-paper text-ink font-sans">
      <NavRail />
      <div className="flex-1 flex flex-col min-w-0">
        <StatusLine />
        <main className="flex-1 p-6 overflow-auto">
          <motion.div
            key={location.pathname}
            initial={shouldAnimateRoute ? { opacity: 0, y: 8 } : false}
            animate={{ opacity: 1, y: 0 }}
            transition={getTransition(
              { duration: 0.18, ease: EASE_OUT },
              reducedMotion,
            )}
          >
            <Outlet />
          </motion.div>
        </main>
      </div>
    </div>
  );
}
