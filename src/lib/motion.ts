export const SNAPPY_EASE = [0.22, 1, 0.36, 1] as const;

export const SNAPPY_SPRING = {
  type: 'spring' as const,
  stiffness: 420,
  damping: 32,
  mass: 0.8,
};

export const TAB_TRANSITION = {
  duration: 0.18,
  ease: SNAPPY_EASE,
};

export const FADE_UP = {
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -4 },
  transition: { duration: 0.18, ease: SNAPPY_EASE },
};
