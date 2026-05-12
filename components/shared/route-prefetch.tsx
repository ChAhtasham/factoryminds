'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

interface RoutePrefetchProps {
  routes: string[];
}

export function RoutePrefetch({ routes }: RoutePrefetchProps) {
  const router = useRouter();

  useEffect(() => {
    const uniqueRoutes = Array.from(new Set(routes.filter(Boolean)));

    if (!uniqueRoutes.length) {
      return;
    }

    const prefetchRoutes = () => {
      uniqueRoutes.forEach((route) => {
        router.prefetch(route);
      });
    };

    if ('requestIdleCallback' in window) {
      const idleCallbackId = window.requestIdleCallback(prefetchRoutes, {
        timeout: 1500,
      });

      return () => {
        window.cancelIdleCallback(idleCallbackId);
      };
    }

    const timeoutId = setTimeout(prefetchRoutes, 150);

    return () => {
      clearTimeout(timeoutId);
    };
  }, [router, routes]);

  return null;
}
