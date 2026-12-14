export const SNAPPY_EASE = [0.22, 1, 0.36, 1] as const;

export const RELAXED_SPRING = {
  type: 'spring' as const,
  stiffness: 165,
  damping: 22,
  mass: 1.05,
};

export const SNAPPY_SPRING = RELAXED_SPRING;

export const SOFT_SPRING = {
  type: 'spring' as const,
  stiffness: 130,
  damping: 20,
  mass: 1.1,
};

export const TAB_TRANSITION = {
  duration: 0.48,
  ease: SNAPPY_EASE,
};

export const BACKDROP_TRANSITION = {
  duration: 0.32,
  ease: SNAPPY_EASE,
};

export const FADE_UP = {
  initial: { opacity: 0, y: 12 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -8 },
  transition: { duration: 0.48, ease: SNAPPY_EASE },
};

export const STAGGER_CONTAINER = {
  hidden: { opacity: 0 },
  show: {
    opacity: 1,
    transition: {
      staggerChildren: 0.07,
      delayChildren: 0.04,
    },
  },
};

export const STAGGER_ITEM = {
  hidden: { opacity: 0, y: 14, scale: 0.98 },
  show: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: RELAXED_SPRING,
  },
};
