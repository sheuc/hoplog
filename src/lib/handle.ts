// Public handle rules: the handle is the profile URL (/u/<handle>).

import { RESERVED_HANDLES } from '@/config/app';

const HANDLE_PATTERN = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/;

/** Returns why `handle` can't be used, or null if it's fine. */
export function handleProblem(handle: string): string | null {
  if (handle.length < 3 || handle.length > 30) return 'A handle is 3 to 30 characters long';
  if (!HANDLE_PATTERN.test(handle)) {
    return 'Use lower-case letters, digits and hyphens, not starting or ending with a hyphen';
  }
  if (handle.includes('--')) return 'A handle can’t contain two hyphens in a row';
  if (RESERVED_HANDLES.has(handle)) return 'That handle is reserved';
  return null;
}
