import { describe, expect, it } from 'vitest';
import { classifyReply, flushMessage, outboxStep, type FlushResult } from '@/lib/outbox';

describe('classifyReply', () => {
  it('reads each server answer', () => {
    expect(classifyReply(201, { attendance: {} })).toEqual({ kind: 'created' });
    expect(classifyReply(409, { code: 'already_logged', existingId: 'x' })).toEqual({ kind: 'already_logged' });
    expect(classifyReply(401, { code: 'unauthenticated' })).toEqual({ kind: 'signed_out' });
    expect(classifyReply(500, {})).toEqual({ kind: 'unreachable' });
    expect(classifyReply(503, null)).toEqual({ kind: 'unreachable' });
  });

  it('keeps the server’s issues for a refused entry', () => {
    const issues = [{ path: ['homeTeamId'], message: 'Unknown team' }];
    expect(classifyReply(400, { code: 'invalid', issues })).toEqual({ kind: 'invalid', issues });
  });

  it('gives a refusal without issues a general reason', () => {
    expect(classifyReply(400, {})).toEqual({
      kind: 'invalid',
      issues: [{ path: [], message: 'The server refused this match.' }],
    });
    // A near-duplicate answer can't happen (entries are sent confirmed), but if
    // it did, the user has to look at it.
    expect(classifyReply(409, { code: 'near_duplicate', existing: [] })).toMatchObject({ kind: 'invalid' });
  });
});

describe('outboxStep', () => {
  it('follows the table in the design', () => {
    expect(outboxStep({ kind: 'created' })).toEqual({ action: 'remove', outcome: 'saved' });
    expect(outboxStep({ kind: 'already_logged' })).toEqual({ action: 'remove', outcome: 'already_logged' });
    expect(outboxStep({ kind: 'signed_out' })).toEqual({ action: 'stop', reason: 'signed_out' });
    expect(outboxStep({ kind: 'unreachable' })).toEqual({ action: 'stop', reason: 'unreachable' });
    const issues = [{ path: ['score'], message: 'Bad score' }];
    expect(outboxStep({ kind: 'invalid', issues })).toEqual({ action: 'mark', issues });
  });
});

describe('flushMessage', () => {
  const none: FlushResult = { saved: 0, alreadyLogged: 0, needsFixing: 0, stopped: null, left: 0 };

  it('says nothing when nothing happened', () => {
    expect(flushMessage(none)).toBeNull();
    expect(flushMessage({ ...none, stopped: 'unreachable', left: 2 })).toBeNull();
  });

  it('describes each outcome, singular and plural', () => {
    expect(flushMessage({ ...none, saved: 1 })).toBe('Saved 1 waiting match.');
    expect(flushMessage({ ...none, saved: 3 })).toBe('Saved 3 waiting matches.');
    expect(flushMessage({ ...none, alreadyLogged: 1 })).toBe('Already logged, not added again.');
    expect(flushMessage({ ...none, alreadyLogged: 2 })).toBe('2 were already logged, not added again.');
    expect(flushMessage({ ...none, needsFixing: 1, left: 1 })).toBe('1 match needs fixing.');
    expect(flushMessage({ ...none, needsFixing: 2, left: 2 })).toBe('2 matches need fixing.');
    expect(flushMessage({ ...none, stopped: 'signed_out', left: 1 })).toBe('Sign in to send 1 waiting match.');
    expect(flushMessage({ ...none, stopped: 'signed_out', left: 4 })).toBe('Sign in to send 4 waiting matches.');
  });

  it('joins several outcomes', () => {
    expect(flushMessage({ saved: 1, alreadyLogged: 1, needsFixing: 0, stopped: 'signed_out', left: 2 })).toBe(
      'Saved 1 waiting match. Already logged, not added again. Sign in to send 2 waiting matches.',
    );
  });
});
