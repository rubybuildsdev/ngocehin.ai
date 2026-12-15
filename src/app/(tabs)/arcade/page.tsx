'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

export default function ArcadeRedirectPage() {
  const router = useRouter();
  useEffect(() => {
    router.replace('/learn?tab=arcade');
  }, [router]);
  return null;
}
