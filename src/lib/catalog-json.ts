// Shape of /catalog.json: the catalog the browser searches (online, offline
// and in demo mode). Built from data/seed by scripts/build-catalog.ts.
// It holds no date history: offline logging happens on match day, when the
// current home ground is the right suggestion.

export type CatalogJsonTeam = {
  id: string;
  name: string;
  shortName: string | null;
  countryCode: string;
  /** Normalized names to search: name, short name and aliases. */
  search: string[];
  homeGroundId: string | null;
  footballDataTeamId: number | null;
};

export type CatalogJsonGround = {
  id: string;
  name: string;
  city: string | null;
  countryCode: string;
  latitude: number;
  longitude: number;
  timeZone: string;
  /** Normalized names to search: current name, former names and nicknames. */
  search: string[];
};

export type CatalogJsonCompetition = {
  id: string;
  name: string;
  countryCode: string;
  timeZone: string;
  footballDataCode: string | null;
};

export type CatalogJson = {
  version: 1;
  competitions: CatalogJsonCompetition[];
  teams: CatalogJsonTeam[];
  grounds: CatalogJsonGround[];
};
