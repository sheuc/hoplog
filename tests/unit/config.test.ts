import { describe, expect, it } from 'vitest';
import { APP_NAME, IMPORT_MAX_BYTES, RESERVED_HANDLES } from '@/config/app';

describe('app config', () => {
  it('uses the public name', () => {
    expect(APP_NAME).toBe('Hoplog');
  });

  it('reserves every top-level route segment as a handle', () => {
    for (const segment of ['api', 'demo', 'log', 'matches', 'settings', 'signin', 'sources', 'u']) {
      expect(RESERVED_HANDLES.has(segment)).toBe(true);
    }
  });

  it('keeps the import limit under Vercel’s 4.5 MB request body limit', () => {
    expect(IMPORT_MAX_BYTES).toBeLessThan(4.5 * 1024 * 1024);
  });
});
