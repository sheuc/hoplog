// Better Auth: GitHub sign-in limited to approved accounts. See "Sign-in and
// security" in the design.

import 'server-only';
import { drizzleAdapter } from '@better-auth/drizzle-adapter';
import { betterAuth } from 'better-auth';
import { nextCookies } from 'better-auth/next-js';
import { eq } from 'drizzle-orm';
import { APP_NAME } from '@/config/app';
import { getDb } from '@/db/client';
import { account, session, user, verification } from '@/db/schema';
import { mayHaveAccount, parseAllowedIds, testAuthEnabled } from './auth-policy';

function createAuth() {
  const db = getDb();
  const allowed = parseAllowedIds(process.env.ALLOWED_GITHUB_IDS);
  const testAuth = testAuthEnabled();

  return betterAuth({
    appName: APP_NAME,
    database: drizzleAdapter(db, { provider: 'pg', schema: { user, session, account, verification } }),
    // Test-only; sign-up stays off, the test user is created by `db:seed --test`.
    emailAndPassword: { enabled: testAuth, disableSignUp: true },
    // The end-to-end tests sign in many times a minute from one address,
    // which the sign-in rate limit would refuse. Never off on Vercel.
    rateLimit: { enabled: !testAuth && process.env.NODE_ENV === 'production' },
    socialProviders: {
      github: {
        clientId: process.env.GITHUB_CLIENT_ID ?? '',
        clientSecret: process.env.GITHUB_CLIENT_SECRET ?? '',
        mapProfileToUser: (profile) => ({ githubId: String(profile.id) }),
      },
    },
    user: {
      additionalFields: {
        // Not `input: false`: Better Auth drops such fields from the provider
        // profile too, so mapProfileToUser's value would never arrive and the
        // approved-list check would refuse everyone. The update hook below
        // stops anyone changing it after the account is created.
        githubId: { type: 'string', required: false },
        handle: { type: 'string', required: false, input: false },
        profilePublic: { type: 'boolean', required: false, defaultValue: false, input: false },
        lastExportedAt: { type: 'date', required: false, input: false },
      },
    },
    databaseHooks: {
      user: {
        create: {
          // Returning false stops the account being created, so an unapproved
          // GitHub user never gets a row and can never sign in.
          before: async (newUser) => (mayHaveAccount(newUser, allowed, testAuth) ? undefined : false),
        },
        update: {
          // The GitHub ID is set once, from GitHub, when the account is
          // created. Any later update that carries it (such as a client
          // calling update-user) is refused.
          before: async (changes) => ('githubId' in changes ? false : undefined),
        },
      },
      session: {
        create: {
          // Re-checked on every sign-in, so removing an ID from the list locks
          // that account out without deleting it.
          before: async (newSession) => {
            const [owner] = await db
              .select({ githubId: user.githubId })
              .from(user)
              .where(eq(user.id, newSession.userId));
            return owner && mayHaveAccount(owner, allowed, testAuth) ? undefined : false;
          },
        },
      },
    },
    plugins: [nextCookies()],
  });
}

let instance: ReturnType<typeof createAuth> | undefined;

/** Created on first use, so importing this module never opens a connection. */
export function getAuth() {
  instance ??= createAuth();
  return instance;
}
