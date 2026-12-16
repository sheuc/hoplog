'use client';

// Loads MapLibre only when the map scrolls into view, and never on the server.

import dynamic from 'next/dynamic';
import { useEffect, useRef, useState } from 'react';
import type { MapProps } from './GroundMap';

const GroundMap = dynamic(() => import('./GroundMap'), {
  ssr: false,
  loading: () => <div className="h-full min-h-80 w-full rounded-md bg-stone-100" />,
});

type Props = MapProps & {
  /** Keep the map when there is nothing to show, such as when filters leave no grounds. */
  showWhenEmpty?: boolean;
};

export function GroundMapLazy({ showWhenEmpty = false, ...props }: Props) {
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

  if (!showWhenEmpty && props.grounds.length === 0 && !props.wishlist?.length) return null;
  const height = props.tall ? 'min-h-[28rem] lg:min-h-[34rem]' : 'min-h-80';
  return visible ? (
    <div className={height}>
      <GroundMap {...props} />
    </div>
  ) : (
    <div ref={placeholder} className={`${height} w-full rounded-md bg-stone-100`} />
  );
}
