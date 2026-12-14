import { useReducedMotion as useMotionReducedMotion } from 'motion/react';
import { getSheetTransition, getTransition } from '../lib/motion';

export function useReducedMotion() {
  return Boolean(useMotionReducedMotion());
}

export function useMotionTransitions() {
  const reduced = useReducedMotion();
  return {
    reduced,
    sheetTransition: getSheetTransition(reduced),
    withReduced: (transition) => getTransition(transition, reduced),
  };
}

export default useReducedMotion;
