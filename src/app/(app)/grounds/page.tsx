import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { CollectionsPanel } from '@/components/grounds/CollectionsPanel';
import { GroundList } from '@/components/grounds/GroundList';
import { VisitorTable } from '@/components/grounds/VisitorTable';
import { WishlistPanel, type WishlistItem } from '@/components/grounds/WishlistPanel';
import { GroundMapLazy } from '@/components/map/GroundMapLazy';
import { Page } from '@/components/shell/Page';
import { MAP_MODE } from '@/config/app';
import { getDb } from '@/db/client';
import { collectionProgress, sortProgress } from '@/lib/collections';
import { journeyLines, visitorSummary } from '@/lib/map-lines';
import { summarizeProfile } from '@/lib/profile';
import { todayUtc } from '@/lib/timezone';
import {
  addToCollection,
  addToWishlist,
  createCollection,
  deleteCollection,
  removeFromCollection,
  removeFromWishlist,
  updateCollection,
} from '@/server/actions';
import { listCollections } from '@/server/collections';
import { loadAwayGrounds, loadHomeClub } from '@/server/home-club';
import { loadHome, loadProfileRows } from '@/server/insights';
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
  const today = todayUtc();
  const [rows, wishlist, home, homeClub, collections] = await Promise.all([
    loadProfileRows(db, user.id),
    listWishlist(db, user.id, today),
    loadHome(db, user.id),
    loadHomeClub(db, user.id),
    listCollections(db, user.id, today),
  ]);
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
  const lists = sortProgress(collections.map((c) => collectionProgress(c, visited, today)));
  const points = grounds.map((g) => ({ id: g.id, name: g.name, latitude: g.latitude, longitude: g.longitude, visits: g.visits }));

  const club = homeClub.team;
  const visitors = club ? visitorSummary(rows, club.id, await loadAwayGrounds(db, rows, club.id)) : null;

  return (
    <div className="flex flex-col gap-8">
      <GroundMapLazy
        mode={MAP_MODE}
        grounds={points}
        wishlist={toVisit.map((w) => ({ id: w.groundId, name: w.name, latitude: w.latitude, longitude: w.longitude, visits: 0 }))}
        lines={home ? journeyLines(home, points) : undefined}
        origin={home ? { ...home, label: 'Home' } : undefined}
        linesLabel="Lines from home"
      />
      {!home && grounds.length > 0 && (
        <p className="-mt-6 text-xs text-stone-500">
          Set a home location in{' '}
          <Link href="/settings" className="underline">
            settings
          </Link>{' '}
          to draw a line from home to each ground.
        </p>
      )}

      <section aria-label="Wishlist" className="flex flex-col gap-2">
        <h2 className="text-lg font-semibold">Wishlist</h2>
        <p className="text-sm text-stone-600">Grounds you want to visit. They show in amber on the map, and only you can see them.</p>
        <WishlistPanel items={items} actions={{ addToWishlist, removeFromWishlist }} />
      </section>

      <section aria-label="Your lists" className="flex flex-col gap-2">
        <h2 className="text-lg font-semibold">Your lists</h2>
        <p className="text-sm text-stone-600">
          Your own sets of grounds, such as every ground in a city. A ground is ticked off once you’ve logged a match there.
        </p>
        <CollectionsPanel
          lists={lists}
          actions={{ createCollection, updateCollection, deleteCollection, addToCollection, removeFromCollection }}
        />
      </section>

      <section aria-label="Visitors" className="flex flex-col gap-2">
        <h2 className="text-lg font-semibold">{club ? `Visitors to ${club.name}` : 'Visitors to your club'}</h2>
        {!club ? (
          <p className="text-sm text-stone-600">
            Set your home club in{' '}
            <Link href="/settings" className="text-brand-700 underline">
              settings
            </Link>{' '}
            to see every club you’ve watched play there, with a line from each one’s ground.
          </p>
        ) : !visitors || visitors.matches === 0 ? (
          <p className="text-sm text-stone-600">No home matches of {club.name} in your log yet.</p>
        ) : (
          <>
            <p className="text-sm text-stone-600">
              {visitors.visitors.length} {visitors.visitors.length === 1 ? 'club' : 'clubs'} in {visitors.matches}{' '}
              {visitors.matches === 1 ? 'home match' : 'home matches'}. Thicker lines are clubs you’ve seen visit more often.
            </p>
            <GroundMapLazy
              mode={MAP_MODE}
              grounds={visitors.grounds}
              lines={visitors.lines}
              linesLabel="Lines from visiting clubs"
              label={`Map of clubs visiting ${club.name}`}
            />
            <VisitorTable visitors={visitors.visitors} />
          </>
        )}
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
