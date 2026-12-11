// Who may have an account. Pure so it can be tested without Better Auth.

import 'server-only';

/** Parses ALLOWED_GITHUB_IDS: comma-separated numeric GitHub user IDs. */
export function parseAllowedIds(raw: string | undefined): ReadonlySet<string> {
  return new Set(
    (raw ?? '')
      .split(',')
      .map((id) => id.trim())
      .filter((id) => /^\d+$/.test(id)),
  );
}

/**
 * The email/password sign-in used by end-to-end tests. On only when
 * E2E_TEST_AUTH=1 and not on Vercel (next.config.ts also refuses that build).
 */
export function testAuthEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return env.E2E_TEST_AUTH === '1' && !env.VERCEL;
}

/**
 * GitHub users need an approved ID. Users without a GitHub ID can only be the
 * seeded end-to-end test user, so they are allowed only while test sign-in is on.
 */
export function mayHaveAccount(
  user: { readonly githubId?: unknown; readonly [field: string]: unknown },
  allowedGithubIds: ReadonlySet<string>,
  testAuth: boolean,
): boolean {
  if (typeof user.githubId === 'string' && user.githubId) return allowedGithubIds.has(user.githubId);
  return testAuth;
}
