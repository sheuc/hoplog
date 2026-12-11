import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = { title: 'Sources' };

const SOURCES = [
  {
    name: 'football-data.org',
    href: 'https://www.football-data.org/',
    what: 'Fixtures, results and statuses for the leagues with automatic lookup. Football data provided by the Football-Data.org API.',
  },
  {
    name: 'Wikidata',
    href: 'https://www.wikidata.org/',
    what: 'The starting point for the team and ground catalog (CC0), curated by hand.',
  },
  {
    name: 'OpenFreeMap',
    href: 'https://openfreemap.org/',
    what: 'Map tiles and the map style.',
  },
  {
    name: 'OpenStreetMap contributors',
    href: 'https://www.openstreetmap.org/copyright',
    what: 'The map data behind the tiles (ODbL).',
  },
  {
    name: 'Natural Earth',
    href: 'https://www.naturalearthdata.com/',
    what: 'The land outline used when the map tiles can’t load (public domain).',
  },
];

export default function SourcesPage() {
  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-4 px-4 py-8">
      <h1 className="text-2xl font-bold">Sources</h1>
      <ul className="flex flex-col gap-3">
        {SOURCES.map((s) => (
          <li key={s.name}>
            <a href={s.href} className="font-medium text-green-800 underline" rel="noreferrer">
              {s.name}
            </a>
            <p className="text-sm text-stone-600">{s.what}</p>
          </li>
        ))}
      </ul>
      <Link href="/" className="text-sm underline">
        Home
      </Link>
    </main>
  );
}
