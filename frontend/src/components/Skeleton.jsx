import React from 'react';
import { motion } from 'motion/react';
import useReducedMotion from '../hooks/useReducedMotion';
import { DURATION, EASE_IN_OUT } from '../lib/motion';

export default function Skeleton({ className = 'h-4 w-full', ...props }) {
  const reducedMotion = useReducedMotion();

  if (reducedMotion) {
    return (
      <div
        aria-hidden="true"
        className={`bg-river ${className}`}
        {...props}
      />
    );
  }

  return (
    <motion.div
      aria-hidden="true"
      initial={{ opacity: 0.5 }}
      animate={{ opacity: [0.5, 1] }}
      transition={{
        duration: DURATION.base,
        ease: EASE_IN_OUT,
        repeat: Infinity,
        repeatType: 'reverse',
      }}
      className={`bg-river ${className}`}
      {...props}
    />
  );
}
