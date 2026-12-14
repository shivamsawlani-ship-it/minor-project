import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { getSummary } from '../api/client';
import { formatDate } from '../lib/risk';
import { DURATION, EASE_OUT, getTransition } from '../lib/motion';
import useReducedMotion from '../hooks/useReducedMotion';

function formatIssuedTime(isoString) {
  if (!isoString) return '';
  const d = new Date(isoString);
  if (isNaN(d.getTime())) return '';
  let hours = d.getHours();
  const minutes = d.getMinutes().toString().padStart(2, '0');
  const ampm = hours >= 12 ? 'pm' : 'am';
  hours = hours % 12;
  hours = hours ? hours : 12;
  return `${hours}:${minutes} ${ampm}`;
}

export default function StatusLine() {
  const reducedMotion = useReducedMotion();
  const [summary, setSummary] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    let isMounted = true;
    getSummary()
      .then((data) => {
        if (isMounted) {
          setSummary(data);
          setError(null);
        }
      })
      .catch((err) => {
        if (isMounted) {
          setError(err.message);
        }
      });

    return () => {
      isMounted = false;
    };
  }, []);

  if (error) {
    return (
      <div className="py-2.5 px-6 border-b border-river text-xs text-slate flex items-center justify-between">
        <span>Status unavailable: {error}</span>
      </div>
    );
  }

  if (!summary) {
    return (
      <div className="py-2.5 px-6 border-b border-river text-xs text-slate">
        <span>Loading forecast status...</span>
      </div>
    );
  }

  const timeStr = formatIssuedTime(summary.issued_at) || '6:00 am';
  const dayCounts = summary.day_counts || [];
  const startDay = dayCounts[0]?.date ? formatDate(dayCounts[0].date) : '';
  const endDay =
    dayCounts.length > 0 ? formatDate(dayCounts[dayCounts.length - 1].date) : '';
  const coversStr = startDay && endDay ? `, covers ${startDay} to ${endDay}` : '';
  const statusTextKey = `${timeStr}|${startDay}|${endDay}`;
  const isStale = summary.data_status === 'stale';

  const baseTransition = getTransition(
    { duration: DURATION.base, ease: EASE_OUT },
    reducedMotion,
  );

  return (
    <div className="select-none">
      <div className="py-2.5 px-6 border-b border-river text-xs text-ink flex items-center justify-between">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={statusTextKey}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={baseTransition}
          >
            <span>
              Forecast issued <span className="tabular-nums">{timeStr}</span>
              {coversStr && (
                <span>
                  , covers <span className="tabular-nums">{startDay}</span> to{' '}
                  <span className="tabular-nums">{endDay}</span>
                </span>
              )}
            </span>
          </motion.div>
        </AnimatePresence>
      </div>

      <AnimatePresence>
        {isStale && (
          <motion.div
            key="stale-banner"
            initial={
              reducedMotion
                ? { opacity: 1 }
                : { height: 0, opacity: 0 }
            }
            animate={{ height: 'auto', opacity: 1 }}
            exit={
              reducedMotion
                ? { opacity: 0 }
                : { height: 0, opacity: 0 }
            }
            transition={baseTransition}
            className="overflow-hidden border-b border-river bg-paper"
          >
            <div className="py-2 px-6 border-l-4 border-l-risk-moderate text-xs text-ink">
              Showing the last saved forecast. Live data could not be fetched; it will retry at the next scheduled update.
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
