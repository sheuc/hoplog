import { describe, expect, it } from 'vitest';
import { loadCatalog } from '@/db/seed/catalog';
import { buildCatalogJson } from '../../scripts/catalog/catalog-json';

const catalog = loadCatalog('tests/fixtures/seed');

describe('buildCatalogJson', () => {
  it('gives each team its current home ground', () => {
    const json = buildCatalogJson(catalog, '2026-12-11');
    expect(json.teams.find((t) => t.id === 'cu-tottenham')?.homeGroundId).toBe('cu-tottenham-hotspur-stadium');
  });

  it('uses the home ground that was current on the build date', () => {
    const json = buildCatalogJson(catalog, '2018-03-01');
    expect(json.teams.find((t) => t.id === 'cu-tottenham')?.homeGroundId).toBe('cu-wembley');
  });

  it('names a renamed ground by its current name but finds it by the old one', () => {
    const ground = buildCatalogJson(catalog, '2026-12-11').grounds.find((g) => g.id === 'cu-city-of-manchester-stadium');
    expect(ground?.name).toBe('Etihad Stadium');
    expect(ground?.search).toContain('city of manchester stadium');
  });

  it('includes nicknames and aliases in search, normalized', () => {
    const json = buildCatalogJson(catalog, '2026-12-11');
    expect(json.grounds.find((g) => g.id === 'cu-bombonera')?.search).toContain('la bombonera');
    expect(json.teams.find((t) => t.id === 'cu-inter')?.search).toContain('internazionale');
  });

  it('carries the provider team ID', () => {
    const json = buildCatalogJson(catalog, '2026-12-11');
    expect(json.teams.find((t) => t.id === 'cu-tottenham')?.footballDataTeamId).toBe(73);
  });

  it('lists each league’s clubs and season, for the demo’s ground checklists', () => {
    const json = buildCatalogJson(catalog, '2026-12-11');
    const serieA = json.competitions.find((c) => c.id === 'ita-1');
    expect(serieA).toMatchObject({ season: '2026–27', teamIds: ['cu-inter', 'cu-milan'] });
    expect(json.competitions.find((c) => c.id === 'bra-1')).toMatchObject({ season: null, teamIds: [] });
  });
});
