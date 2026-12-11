// Every route handler and Server Action goes through these. Queries are then
// filtered by the returned user's ID; no user ID from the browser is trusted.

import 'server-only';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { getAuth } from './auth';

export type SessionUser = {
  id: string;
  name: string;
  handle: string | null;
  profilePublic: boolean;
};

export async function getSessionUser(): Promise<SessionUser | null> {
  // Read the request first: during prerendering this suspends before auth is set up.
  const requestHeaders = await headers();
  const result = await getAuth().api.getSession({ headers: requestHeaders });
  if (!result?.user) return null;
  const u = result.user as typeof result.user & { handle?: string | null; profilePublic?: boolean };
  return { id: u.id, name: u.name, handle: u.handle ?? null, profilePublic: u.profilePublic ?? false };
}

export class UnauthenticatedError extends Error {
  constructor() {
    super('Not signed in');
    this.name = 'UnauthenticatedError';
  }
}

/** For route handlers and Server Actions: throws UnauthenticatedError. */
export async function requireUserForApi(): Promise<SessionUser> {
  const sessionUser = await getSessionUser();
  if (!sessionUser) throw new UnauthenticatedError();
  return sessionUser;
}

/** For pages: redirects to /signin. */
export async function requireUserForPage(): Promise<SessionUser> {
  const sessionUser = await getSessionUser();
  if (!sessionUser) redirect('/signin');
  return sessionUser;
}

export const unauthenticatedResponse = () => Response.json({ code: 'unauthenticated' }, { status: 401 });
