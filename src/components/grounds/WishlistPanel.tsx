'use client';

// The grounds wishlist: add a ground from the catalog, remove one. A ground
// you've since visited is ticked off, not removed, so you can see it done.

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { EntityPicker } from '@/components/logging/EntityPicker';
import { formatMatchDate } from '@/lib/format';
import type { DatePrecision } from '@/lib/types';
import { ServerStore } from '@/stores/server-store';

type ActionResult = { ok: true } | { error: string };

export type WishlistItem = {
  groundId: string;
  name: string;
  city: string | null;
  countryCode: string;
  /** Set once the user has been. */
  visited: { on: string; precision: DatePrecision } | null;
};

type Props = {
  items: WishlistItem[];
  actions: {
    addToWishlist: (groundId: string) => Promise<ActionResult>;
    removeFromWishlist: (groundId: string) => Promise<ActionResult>;
  };
};

export function WishlistPanel({ items, actions }: Props) {
  const router = useRouter();
  const [store] = useState(() => new ServerStore());
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // Bumped after each add so the picker starts empty again.
  const [pickerKey, setPickerKey] = useState(0);

  async function run(action: () => Promise<ActionResult>, done: string) {
    setBusy(true);
    setMessage(null);
    const result = await action().catch(() => ({ error: 'That didn’t work. Try again.' }));
    setBusy(false);
    setMessage('error' in result ? result.error : done);
    if ('ok' in result) router.refresh();
  }

  const toVisit = items.filter((i) => !i.visited);
  const done = items.filter((i) => i.visited);

  return (
    <div className="flex flex-col gap-3">
      <div role="status" aria-live="polite" className="min-h-5 text-sm text-brand-800">
        {message}
      </div>
      <EntityPicker
        key={pickerKey}
        label="Add a ground to your wishlist"
        kind="ground"
        store={store}
        value={null}
        onChange={(hit) => {
          if (!hit) return;
          setPickerKey((k) => k + 1);
          void run(() => actions.addToWishlist(hit.id), `Added ${hit.name}.`);
        }}
      />
      {items.length === 0 ? (
        <p className="text-sm text-stone-500">Your wishlist is empty.</p>
      ) : (
        <ul aria-label="Wishlist" className="flex flex-col divide-y divide-stone-200 rounded-xl border border-stone-200 bg-white shadow-sm">
          {[...toVisit, ...done].map((item) => (
            <li key={item.groundId} className="flex items-center justify-between gap-2 px-4 py-2">
              <span>
                <span aria-hidden className={item.visited ? 'text-brand-600' : 'text-amber-500'}>
                  {item.visited ? '✓' : '★'}
                </span>{' '}
                <span className={item.visited ? 'text-stone-500 line-through' : 'font-medium'}>{item.name}</span>{' '}
                <span className="text-sm text-stone-500">
                  {item.city ? `${item.city}, ` : ''}
                  {item.countryCode}
                </span>
                {item.visited && (
                  <span className="block text-xs text-brand-700">Visited {formatMatchDate(item.visited.on, item.visited.precision)}</span>
                )}
              </span>
              <button
                type="button"
                className="text-sm text-stone-600 underline disabled:opacity-60"
                disabled={busy}
                onClick={() => run(() => actions.removeFromWishlist(item.groundId), `Removed ${item.name}.`)}
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
