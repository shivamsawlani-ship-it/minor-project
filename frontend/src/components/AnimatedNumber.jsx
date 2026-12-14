import React, { useEffect, useRef, useState } from 'react';
import { animate, useMotionValue } from 'motion/react';
import useReducedMotion from '../hooks/useReducedMotion';
import { DURATION, EASE_OUT } from '../lib/motion';

function defaultFormat(current, target) {
  const str = String(target);
  const dotIndex = str.indexOf('.');
  if (dotIndex === -1) {
    return String(Math.round(current));
  }
  const decimals = str.length - dotIndex - 1;
  return Number(current).toFixed(decimals);
}

export default function AnimatedNumber({ value, format, className = '' }) {
  const reducedMotion = useReducedMotion();
  const isNumeric = typeof value === 'number' && Number.isFinite(value);
  const target = isNumeric ? value : 0;

  const formatRef = useRef(format);
  formatRef.current = format;

  const motionValue = useMotionValue(target);
  const [display, setDisplay] = useState(() =>
    isNumeric
      ? format
        ? format(target)
        : defaultFormat(target, target)
      : (value ?? ''),
  );
  const prevTargetRef = useRef(target);

  useEffect(() => {
    if (!isNumeric) {
      setDisplay(value ?? '');
      return undefined;
    }

    const fmt = (num) =>
      formatRef.current
        ? formatRef.current(num)
        : defaultFormat(num, target);

    if (reducedMotion || prevTargetRef.current === target) {
      motionValue.set(target);
      setDisplay(fmt(target));
      prevTargetRef.current = target;
      return undefined;
    }

    const start = prevTargetRef.current;
    prevTargetRef.current = target;
    motionValue.set(start);

    const controls = animate(motionValue, target, {
      duration: DURATION.base,
      ease: EASE_OUT,
      onUpdate: (latest) => {
        setDisplay(fmt(latest));
      },
      onComplete: () => {
        setDisplay(fmt(target));
      },
    });

    return () => {
      controls.stop();
    };
  }, [target, isNumeric, value, reducedMotion, motionValue]);

  return (
    <span className={className ? `tabular-nums ${className}` : 'tabular-nums'}>
      {display}
    </span>
  );
}
