'use client';

import { useEffect, type ReactNode } from 'react';
import { MotionConfig } from 'motion/react';
import { unlockSfxAudio } from '@/lib/sfx';

export function MotionProvider({ children }: { children: ReactNode }) {
  useEffect(() => {
    const handleUnlock = () => unlockSfxAudio();
    window.addEventListener('pointerdown', handleUnlock, { passive: true });
    window.addEventListener('keydown', handleUnlock, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', handleUnlock);
      window.removeEventListener('keydown', handleUnlock);
    };
  }, []);

  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}
