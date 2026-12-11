// Small helpers shared by the route handlers.

import 'server-only';
import type { Issue } from '@/lib/types';
import { requireUserForApi, UnauthenticatedError, unauthenticatedResponse, type SessionUser } from './require-user';

/** Runs `handle` for the signed-in user, or answers 401. */
export async function withUser(handle: (user: SessionUser) => Promise<Response>): Promise<Response> {
  let user: SessionUser;
  try {
    user = await requireUserForApi();
  } catch (error) {
    if (error instanceof UnauthenticatedError) return unauthenticatedResponse();
    throw error;
  }
  return handle(user);
}

/** The JSON body, or undefined if it isn't JSON. */
export async function readJson(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    return undefined;
  }
}

export const invalidResponse = (issues: Issue[]) => Response.json({ code: 'invalid', issues }, { status: 400 });
export const notFoundResponse = () => Response.json({ code: 'not_found' }, { status: 404 });
