// Catalog search, run in the browser over catalog.json plus the user's own
// teams and grounds. Prefix matches come first, then substring matches.

import type { CatalogJsonGround, CatalogJsonTeam } from './catalog-json';
import { normalizeName } from './normalize';

export const SEARCH_LIMIT = 20;

export type CatalogKind = 'team' | 'ground';

export type CatalogHit = {
  kind: CatalogKind;
  id: string;
  name: string;
  /** Shown under the name: country for teams, city and country for grounds. */
  detail: string;
};

type Searchable = { id: string; name: string; search: readonly string[] };

/**
 * Ranks entries against `query`: an entry whose name (or any word of it)
 * starts with the query beats one that only contains it. Ties keep name order.
 */
export function rankEntries<T extends Searchable>(entries: readonly T[], query: string, limit = SEARCH_LIMIT): T[] {
  const q = normalizeName(query);
  if (!q) return [];
  const prefix: T[] = [];
  const substring: T[] = [];
  for (const entry of entries) {
    const terms = entry.search.length > 0 ? entry.search : [normalizeName(entry.name)];
    if (terms.some((term) => term.startsWith(q) || term.includes(` ${q}`))) prefix.push(entry);
    else if (terms.some((term) => term.includes(q))) substring.push(entry);
  }
  const byName = (a: T, b: T) => a.name.localeCompare(b.name);
  return [...prefix.sort(byName), ...substring.sort(byName)].slice(0, limit);
}

export function teamHit(team: CatalogJsonTeam): CatalogHit {
  return { kind: 'team', id: team.id, name: team.name, detail: team.countryCode };
}

export function groundHit(ground: CatalogJsonGround): CatalogHit {
  return {
    kind: 'ground',
    id: ground.id,
    name: ground.name,
    detail: ground.city ? `${ground.city}, ${ground.countryCode}` : ground.countryCode,
  };
}
