export const DURATION = {
  fast: 0.12,
  base: 0.25,
};

export const EASE_OUT = [0, 0, 0.58, 1];
export const EASE_IN_OUT = [0.42, 0, 0.58, 1];

export const sheetTransition = {
  duration: DURATION.base,
  ease: EASE_IN_OUT,
};

export function getTransition(transition, prefersReducedMotion) {
  if (prefersReducedMotion) {
    return { ...transition, duration: 0 };
  }
  return transition;
}

export function getSheetTransition(prefersReducedMotion) {
  return getTransition(sheetTransition, prefersReducedMotion);
}
