// The outbox's rules: what happens to a match saved without a connection
// when it is sent. Pure; the IndexedDB side is src/stores/outbox.ts. The
// table is in "Offline behaviour" in docs/designs/match-attendance-tracker.md.

import type { AttendanceInput, Issue } from './types';

export type OutboxEntry = {
  id: string;
  /** Sent with `confirmNearDuplicate: true`: nobody is there to confirm. */
  input: AttendanceInput;
  createdAt: string;
  state: 'waiting' | 'needs_fixing';
  /** The server's reasons, when the state is `needs_fixing`. */
  issues: Issue[];
};

/** What sending one entry got back. */
export type SendReply =
  | { kind: 'created' }
  | { kind: 'already_logged' }
  | { kind: 'signed_out' }
  | { kind: 'invalid'; issues: Issue[] }
  | { kind: 'unreachable' };

/** Turns an HTTP answer to POST /api/attendances into a reply. */
export function classifyReply(status: number, body: unknown): SendReply {
  const code = typeof body === 'object' && body !== null && 'code' in body ? (body as { code: unknown }).code : null;
  if (status === 201) return { kind: 'created' };
  if (status === 409 && code === 'already_logged') return { kind: 'already_logged' };
  if (status === 401) return { kind: 'signed_out' };
  if (status >= 400 && status < 500) {
    const issues =
      typeof body === 'object' && body !== null && Array.isArray((body as { issues?: unknown }).issues)
        ? ((body as { issues: Issue[] }).issues)
        : [];
    return { kind: 'invalid', issues: issues.length > 0 ? issues : [{ path: [], message: 'The server refused this match.' }] };
  }
  // 5xx and anything unexpected: try again later.
  return { kind: 'unreachable' };
}

export type OutboxStep =
  | { action: 'remove'; outcome: 'saved' | 'already_logged' }
  | { action: 'mark'; issues: Issue[] }
  /** Keep this entry and stop sending the rest: they'd get the same answer. */
  | { action: 'stop'; reason: 'signed_out' | 'unreachable' };

export function outboxStep(reply: SendReply): OutboxStep {
  switch (reply.kind) {
    case 'created':
      return { action: 'remove', outcome: 'saved' };
    case 'already_logged':
      return { action: 'remove', outcome: 'already_logged' };
    case 'invalid':
      return { action: 'mark', issues: reply.issues };
    case 'signed_out':
      return { action: 'stop', reason: 'signed_out' };
    case 'unreachable':
      return { action: 'stop', reason: 'unreachable' };
  }
}

export type FlushResult = {
  saved: number;
  alreadyLogged: number;
  needsFixing: number;
  stopped: 'signed_out' | 'unreachable' | null;
  /** Entries still in the outbox afterwards, needing fixing or not. */
  left: number;
};

/** The message for the logging screen after a send, or null when nothing changed. */
export function flushMessage(result: FlushResult): string | null {
  const parts: string[] = [];
  if (result.saved > 0) parts.push(result.saved === 1 ? 'Saved 1 waiting match.' : `Saved ${result.saved} waiting matches.`);
  if (result.alreadyLogged > 0) {
    parts.push(
      result.alreadyLogged === 1
        ? 'Already logged, not added again.'
        : `${result.alreadyLogged} were already logged, not added again.`,
    );
  }
  if (result.needsFixing > 0) {
    parts.push(result.needsFixing === 1 ? '1 match needs fixing.' : `${result.needsFixing} matches need fixing.`);
  }
  if (result.stopped === 'signed_out' && result.left > 0) {
    parts.push(result.left === 1 ? 'Sign in to send 1 waiting match.' : `Sign in to send ${result.left} waiting matches.`);
  }
  return parts.length > 0 ? parts.join(' ') : null;
}
