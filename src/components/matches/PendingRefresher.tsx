'use client';

// Opening the match list fetches results for pending looked-up matches, then
// re-renders the list if any changed.

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { ServerStore } from '@/stores/server-store';

export function PendingRefresher() {
  const router = useRouter();
  useEffect(() => {
    let current = true;
    new ServerStore().refreshPending().then(
      (result) => {
        if (current && 'updated' in result && result.updated > 0) router.refresh();
      },
      () => undefined,
    );
    return () => {
      current = false;
    };
  }, [router]);
  return null;
}
