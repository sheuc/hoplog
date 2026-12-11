import { describe, expect, it } from 'vitest';
import { mayHaveAccount, parseAllowedIds, testAuthEnabled } from '@/server/auth-policy';

describe('parseAllowedIds', () => {
  it('reads comma-separated numeric IDs and ignores junk', () => {
    expect([...parseAllowedIds(' 123, 456 ,abc,, 7e3 ')]).toEqual(['123', '456']);
  });

  it('is empty when unset, so nobody can sign up', () => {
    expect(parseAllowedIds(undefined).size).toBe(0);
  });
});

describe('testAuthEnabled', () => {
  it('needs E2E_TEST_AUTH=1', () => {
    expect(testAuthEnabled({ E2E_TEST_AUTH: '1' })).toBe(true);
    expect(testAuthEnabled({ E2E_TEST_AUTH: 'true' })).toBe(false);
    expect(testAuthEnabled({})).toBe(false);
  });

  it('is never on Vercel', () => {
    expect(testAuthEnabled({ E2E_TEST_AUTH: '1', VERCEL: '1' })).toBe(false);
  });
});

describe('mayHaveAccount', () => {
  const allowed = parseAllowedIds('111');

  it('allows an approved GitHub ID', () => {
    expect(mayHaveAccount({ githubId: '111' }, allowed, false)).toBe(true);
  });

  it('refuses any other GitHub ID, even with test sign-in on', () => {
    expect(mayHaveAccount({ githubId: '222' }, allowed, true)).toBe(false);
  });

  it('allows a user without a GitHub ID only while test sign-in is on', () => {
    expect(mayHaveAccount({ githubId: null }, allowed, true)).toBe(true);
    expect(mayHaveAccount({}, allowed, false)).toBe(false);
  });
});
