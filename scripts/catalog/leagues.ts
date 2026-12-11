// The 14 leagues in the catalog. `season` is the current season's English
// Wikidata label (its participant list gives the teams); update it each year.

export type LeagueConfig = {
  id: string;
  name: string;
  countryCode: string;
  timeZone: string;
  tier: number;
  footballDataCode: string | null;
  wikidataQid: string;
  season: string;
};

export const LEAGUES: LeagueConfig[] = [
  { id: 'eng-1', name: 'Premier League', countryCode: 'GB-ENG', timeZone: 'Europe/London', tier: 1, footballDataCode: 'PL', wikidataQid: 'Q9448', season: '2026–27 Premier League' },
  { id: 'eng-2', name: 'Championship', countryCode: 'GB-ENG', timeZone: 'Europe/London', tier: 2, footballDataCode: 'ELC', wikidataQid: 'Q19510', season: '2026–27 EFL Championship' },
  { id: 'esp-1', name: 'La Liga', countryCode: 'ES', timeZone: 'Europe/Madrid', tier: 1, footballDataCode: 'PD', wikidataQid: 'Q324867', season: '2026–27 La Liga' },
  { id: 'ger-1', name: 'Bundesliga', countryCode: 'DE', timeZone: 'Europe/Berlin', tier: 1, footballDataCode: 'BL1', wikidataQid: 'Q82595', season: '2026–27 Bundesliga' },
  { id: 'ita-1', name: 'Serie A', countryCode: 'IT', timeZone: 'Europe/Rome', tier: 1, footballDataCode: 'SA', wikidataQid: 'Q15804', season: '2026–27 Serie A' },
  { id: 'fra-1', name: 'Ligue 1', countryCode: 'FR', timeZone: 'Europe/Paris', tier: 1, footballDataCode: 'FL1', wikidataQid: 'Q13394', season: '2026–27 Ligue 1' },
  { id: 'ned-1', name: 'Eredivisie', countryCode: 'NL', timeZone: 'Europe/Amsterdam', tier: 1, footballDataCode: 'DED', wikidataQid: 'Q167541', season: '2026–27 Eredivisie' },
  { id: 'por-1', name: 'Primeira Liga', countryCode: 'PT', timeZone: 'Europe/Lisbon', tier: 1, footballDataCode: 'PPL', wikidataQid: 'Q182994', season: '2026–27 Primeira Liga' },
  { id: 'bra-1', name: 'Série A', countryCode: 'BR', timeZone: 'America/Sao_Paulo', tier: 1, footballDataCode: 'BSA', wikidataQid: 'Q206813', season: '2026 Campeonato Brasileiro Série A' },
  { id: 'arg-1', name: 'Liga Profesional', countryCode: 'AR', timeZone: 'America/Argentina/Buenos_Aires', tier: 1, footballDataCode: null, wikidataQid: 'Q223170', season: '2026 Argentine Primera División season' },
  { id: 'usa-1', name: 'Major League Soccer', countryCode: 'US', timeZone: 'America/New_York', tier: 1, footballDataCode: null, wikidataQid: 'Q18543', season: '2026 Major League Soccer season' },
  { id: 'mex-1', name: 'Liga MX', countryCode: 'MX', timeZone: 'America/Mexico_City', tier: 1, footballDataCode: null, wikidataQid: 'Q764690', season: '2026–27 Liga MX season' },
  { id: 'bel-1', name: 'Belgian Pro League', countryCode: 'BE', timeZone: 'Europe/Brussels', tier: 1, footballDataCode: null, wikidataQid: 'Q216022', season: '2026–27 Belgian Pro League' },
  { id: 'tur-1', name: 'Süper Lig', countryCode: 'TR', timeZone: 'Europe/Istanbul', tier: 1, footballDataCode: null, wikidataQid: 'Q485568', season: '2026–27 Süper Lig' },
];
