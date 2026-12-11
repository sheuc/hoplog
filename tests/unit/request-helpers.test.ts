// The session helpers, the route-handler helpers and the cache tags, with
// Next's request functions replaced.

import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  session: null as null | { user: Record<string, unknown> },
  redirectedTo: null as string | null,
  tags: [] as string[],
}));

vi.mock('next/headers', () => ({ headers: async () => new Headers() }));
vi.mock('next/navigation', () => ({
  redirect: (to: string) => {
    state.redirectedTo = to;
    throw new Error('NEXT_REDIRECT');
  },
}));
vi.mock('@/server/auth', () => ({
  getAuth: () => ({ api: { getSession: async () => state.session } }),
}));
vi.mock('next/cache', () => ({
  revalidateTag: (tag: string, profile: unknown) => state.tags.push(`revalidate ${tag} ${JSON.stringify(profile)}`),
  updateTag: (tag: string) => state.tags.push(`update ${tag}`),
}));

const { getSessionUser, requireUserForApi, requireUserForPage, UnauthenticatedError } = await import(
  '@/server/require-user'
);
const { invalidResponse, notFoundResponse, readJson, withUser } = await import('@/server/http');
const { clearProfileNow, profileChanged } = await import('@/server/profile-cache');

beforeEach(() => {
  state.session = null;
  state.redirectedTo = null;
  state.tags = [];
});

describe('session helpers', () => {
  it('maps the session user, defaulting the extra fields', async () => {
    state.session = { user: { id: 'u1', name: 'One' } };
    expect(await getSessionUser()).toEqual({ id: 'u1', name: 'One', handle: null, profilePublic: false });
    state.session = { user: { id: 'u1', name: 'One', handle: 'one', profilePublic: true } };
    expect(await requireUserForApi()).toMatchObject({ handle: 'one', profilePublic: true });
  });

  it('signed out: the API helper throws, the page helper redirects to /signin', async () => {
    expect(await getSessionUser()).toBeNull();
    await expect(requireUserForApi()).rejects.toBeInstanceOf(UnauthenticatedError);
    await expect(requireUserForPage()).rejects.toThrow('NEXT_REDIRECT');
    expect(state.redirectedTo).toBe('/signin');
  });
});

describe('withUser', () => {
  it('answers 401 JSON when signed out', async () => {
    const response = await withUser(async () => new Response('never'));
    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ code: 'unauthenticated' });
  });

  it('passes the user to the handler', async () => {
    state.session = { user: { id: 'u1', name: 'One' } };
    const response = await withUser(async (u) => Response.json({ id: u.id }));
    expect(await response.json()).toEqual({ id: 'u1' });
  });

  it('lets other errors through', async () => {
    state.session = { user: { id: 'u1', name: 'One' } };
    await expect(
      withUser(async () => {
        throw new Error('boom');
      }),
    ).rejects.toThrow('boom');
  });
});

describe('route helpers', () => {
  it('reads JSON, or undefined for anything else', async () => {
    const post = (body: string) => new Request('http://x/', { method: 'POST', body });
    expect(await readJson(post('{"a":1}'))).toEqual({ a: 1 });
    expect(await readJson(post('not json'))).toBeUndefined();
  });

  it('builds the 400 and 404 replies', async () => {
    const bad = invalidResponse([{ path: ['x'], message: 'nope' }]);
    expect(bad.status).toBe(400);
    expect(await bad.json()).toEqual({ code: 'invalid', issues: [{ path: ['x'], message: 'nope' }] });
    expect(notFoundResponse().status).toBe(404);
  });
});

describe('profile cache tags', () => {
  it('expires the profile at once after ordinary changes, so a hide can’t be undone by a later edit', () => {
    profileChanged('u1');
    expect(state.tags).toEqual(['revalidate profile:u1 {"expire":0}']);
  });

  it('clears the profile and each known handle at once', () => {
    clearProfileNow('u1', 'old', null, 'new');
    expect(state.tags).toEqual(['update profile:u1', 'update handle:old', 'update handle:new']);
  });
});
