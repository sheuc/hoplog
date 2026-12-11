import type { Metadata } from 'next';
import { Suspense } from 'react';
import { GroundList } from '@/components/grounds/GroundList';
import { WishlistPanel, type WishlistItem } from '@/components/grounds/WishlistPanel';
import { GroundMapLazy } from '@/components/map/GroundMapLazy';
import { Page } from '@/components/shell/Page';
import { MAP_MODE } from '@/config/app';
import { getDb } from '@/db/client';
import { summarizeProfile } from '@/lib/profile';
import { todayUtc } from '@/lib/timezone';
import { addToWishlist, removeFromWishlist } from '@/server/actions';
import { loadProfileRows } from '@/server/insights';
import { requireUserForPage } from '@/server/require-user';
import { listWishlist } from '@/server/wishlist';

export const metadata: Metadata = { title: 'Grounds' };

export default function GroundsPage() {
  return (
    <Page title="Grounds">
      <Suspense fallback={<p className="text-sm text-stone-500">Loading…</p>}>
        <Grounds />
      </Suspense>
    </Page>
  );
}

async function Grounds() {
  const user = await requireUserForPage();
  const db = getDb();
  const [rows, wishlist] = await Promise.all([loadProfileRows(db, user.id), listWishlist(db, user.id, todayUtc())]);
  const { grounds } = summarizeProfile(rows, 'private');
  const visited = new Map(grounds.map((g) => [g.id, { on: g.firstVisit, precision: g.firstVisitPrecision }]));

  const items: WishlistItem[] = wishlist.map((w) => ({
    groundId: w.groundId,
    name: w.name,
    city: w.city,
    countryCode: w.countryCode,
    visited: visited.get(w.groundId) ?? null,
  }));
  const toVisit = wishlist.filter((w) => !visited.has(w.groundId));

  return (
    <div className="flex flex-col gap-8">
      <GroundMapLazy
        mode={MAP_MODE}
        grounds={grounds.map((g) => ({ id: g.id, name: g.name, latitude: g.latitude, longitude: g.longitude, visits: g.visits }))}
        wishlist={toVisit.map((w) => ({ id: w.groundId, name: w.name, latitude: w.latitude, longitude: w.longitude, visits: 0 }))}
      />

      <section aria-label="Wishlist" className="flex flex-col gap-2">
        <h2 className="text-lg font-semibold">Wishlist</h2>
        <p className="text-sm text-stone-600">Grounds you want to visit. They show in amber on the map, and only you can see them.</p>
        <WishlistPanel items={items} actions={{ addToWishlist, removeFromWishlist }} />
      </section>

      <section aria-label="Visited grounds" className="flex flex-col gap-2">
        <h2 className="text-lg font-semibold">
          Visited <span className="text-base font-normal text-stone-500">({grounds.length})</span>
        </h2>
        <GroundList grounds={grounds} />
      </section>
    </div>
  );
}
