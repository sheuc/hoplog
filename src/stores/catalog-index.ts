// The searchable catalog in the browser: catalog.json plus the user's own
// teams and grounds.

import type { CatalogJson, CatalogJsonGround, CatalogJsonTeam } from '@/lib/catalog-json';
import { groundHit, rankEntries, teamHit, type CatalogHit, type CatalogKind } from '@/lib/catalog-search';

export type OwnEntities = { teams: CatalogJsonTeam[]; grounds: CatalogJsonGround[] };

export class CatalogIndex {
  private readonly teams: CatalogJsonTeam[];
  private readonly grounds: CatalogJsonGround[];

  constructor(
    readonly catalog: CatalogJson,
    own: OwnEntities = { teams: [], grounds: [] },
  ) {
    this.teams = [...catalog.teams, ...own.teams];
    this.grounds = [...catalog.grounds, ...own.grounds];
  }

  search(query: string, kind: CatalogKind): CatalogHit[] {
    return kind === 'team' ? rankEntries(this.teams, query).map(teamHit) : rankEntries(this.grounds, query).map(groundHit);
  }

  entry(id: string, kind: CatalogKind): CatalogHit | null {
    if (kind === 'team') {
      const team = this.teams.find((t) => t.id === id);
      return team ? teamHit(team) : null;
    }
    const ground = this.grounds.find((g) => g.id === id);
    return ground ? groundHit(ground) : null;
  }

  team(id: string): CatalogJsonTeam | undefined {
    return this.teams.find((t) => t.id === id);
  }

  ground(id: string): CatalogJsonGround | undefined {
    return this.grounds.find((g) => g.id === id);
  }

  addTeam(team: CatalogJsonTeam): CatalogHit {
    this.teams.push(team);
    return teamHit(team);
  }

  addGround(ground: CatalogJsonGround): CatalogHit {
    this.grounds.push(ground);
    return groundHit(ground);
  }
}
