export const SNAPPY_EASE = [0.22, 1, 0.36, 1] as const;

export const RELAXED_SPRING = {
  type: 'spring' as const,
  stiffness: 195,
  damping: 20,
  mass: 0.95,
};

export const SNAPPY_SPRING = RELAXED_SPRING;

export const SOFT_SPRING = {
  type: 'spring' as const,
  stiffness: 145,
  damping: 18,
  mass: 1.05,
};

// Fisika wobble kenyal (under-damped) untuk tombol, kartu, node path, & maskot
export const WOBBLE_SPRING = {
  type: 'spring' as const,
  stiffness: 340,
  damping: 13,
  mass: 0.85,
};

export const JELLY_TAP = {
  scaleX: 1.08,
  scaleY: 0.9,
  rotate: -2,
};

export const TAB_TRANSITION = {
  duration: 0.42,
  ease: SNAPPY_EASE,
};

export const BACKDROP_TRANSITION = {
  duration: 0.3,
  ease: SNAPPY_EASE,
};

export const FADE_UP = {
  initial: { opacity: 0, y: 12 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -8 },
  transition: { duration: 0.42, ease: SNAPPY_EASE },
};

export const STAGGER_CONTAINER = {
  hidden: { opacity: 0 },
  show: {
    opacity: 1,
    transition: {
      staggerChildren: 0.065,
      delayChildren: 0.03,
    },
  },
};

export const STAGGER_ITEM = {
  hidden: { opacity: 0, y: 16, scale: 0.94 },
  show: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: WOBBLE_SPRING,
  },
};
