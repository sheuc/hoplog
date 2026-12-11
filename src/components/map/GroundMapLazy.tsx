'use client';

// Loads MapLibre only when the map scrolls into view, and never on the server.

import dynamic from 'next/dynamic';
import { useEffect, useRef, useState } from 'react';
import type { MapMode } from '@/config/app';
import type { GroundPoint } from './GroundMap';

const GroundMap = dynamic(() => import('./GroundMap'), {
  ssr: false,
  loading: () => <div className="h-80 w-full rounded-md bg-stone-100" />,
});

export function GroundMapLazy({ grounds, mode }: { grounds: readonly GroundPoint[]; mode: MapMode }) {
  const placeholder = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const element = placeholder.current;
    if (!element) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: '200px' },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  if (grounds.length === 0) return null;
  return visible ? <GroundMap grounds={grounds} mode={mode} /> : <div ref={placeholder} className="h-80 w-full rounded-md bg-stone-100" />;
}
