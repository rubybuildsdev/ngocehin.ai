export const SNAPPY_EASE = [0.22, 1, 0.36, 1] as const;

export const SNAPPY_SPRING = {
  type: 'spring' as const,
  stiffness: 240,
  damping: 26,
  mass: 1,
};

export const TAB_TRANSITION = {
  duration: 0.38,
  ease: SNAPPY_EASE,
};

export const FADE_UP = {
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -4 },
  transition: { duration: 0.38, ease: SNAPPY_EASE },
};
