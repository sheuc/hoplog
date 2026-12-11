'use client';

// Loads MapLibre only when the map scrolls into view, and never on the server.

import dynamic from 'next/dynamic';
import { useEffect, useRef, useState } from 'react';
import type { MapMode } from '@/config/app';
import type { MapLine } from '@/lib/map-lines';
import type { GroundPoint, MapOrigin } from './GroundMap';

const GroundMap = dynamic(() => import('./GroundMap'), {
  ssr: false,
  loading: () => <div className="h-80 w-full rounded-md bg-stone-100" />,
});

type Props = {
  grounds: readonly GroundPoint[];
  mode: MapMode;
  wishlist?: readonly GroundPoint[];
  lines?: readonly MapLine[];
  origin?: MapOrigin;
  linesLabel?: string;
  label?: string;
};

export function GroundMapLazy({ grounds, mode, wishlist, ...rest }: Props) {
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

  if (grounds.length === 0 && !wishlist?.length) return null;
  return visible ? <GroundMap grounds={grounds} mode={mode} wishlist={wishlist} {...rest} /> : <div ref={placeholder} className="h-80 w-full rounded-md bg-stone-100" />;
}
