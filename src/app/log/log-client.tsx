'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { LogScreen } from '@/components/logging/LogScreen';
import { authClient } from '@/lib/auth-client';
import { ServerStore } from '@/stores/server-store';

/** The browser's own date, which is the match day when logging at the ground. */
function localToday(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function LogClient() {
  const router = useRouter();
  const [store] = useState(() => new ServerStore());
  const [today, setToday] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    // Only a definite "no session" from the server sends you to sign in. If the
    // check can't be made (no connection), the screen opens anyway: the API
    // still refuses anyone signed out. (Step 9 remembers the last answer.)
    authClient.getSession().then(
      ({ data, error }) => {
        if (cancelled) return;
        if (!error && !data?.user) router.replace('/signin');
        else setToday(localToday());
      },
      () => {
        if (!cancelled) setToday(localToday());
      },
    );
    return () => {
      cancelled = true;
    };
  }, [router]);

  if (!today) return <p className="text-sm text-stone-500">Loading…</p>;
  return <LogScreen store={store} initialDate={today} />;
}
