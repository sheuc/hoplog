// Matches saved without a connection, kept in IndexedDB until the server has
// them. The rules for each answer are in src/lib/outbox.ts.

import { outboxStep, type FlushResult, type OutboxEntry, type SendReply } from '@/lib/outbox';
import type { AttendanceInput } from '@/lib/types';
import { localDb } from './local-db';

type Listener = () => void;

export class Outbox {
  private readonly listeners = new Set<Listener>();
  private flushing: Promise<FlushResult> | null = null;

  /** Called whenever entries are added, removed or marked. */
  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private changed() {
    for (const listener of this.listeners) listener();
  }

  async add(input: AttendanceInput): Promise<OutboxEntry> {
    const entry: OutboxEntry = {
      id: crypto.randomUUID(),
      input: { ...input, confirmNearDuplicate: true },
      createdAt: new Date().toISOString(),
      state: 'waiting',
      issues: [],
    };
    await (await localDb()).put('outbox', entry);
    this.changed();
    return entry;
  }

  /** Oldest first. */
  async entries(): Promise<OutboxEntry[]> {
    return (await localDb()).getAllFromIndex('outbox', 'createdAt');
  }

  async discard(id: string): Promise<void> {
    await (await localDb()).delete('outbox', id);
    this.changed();
  }

  /**
   * Sends every waiting entry, oldest first. One send at a time in this page,
   * and across tabs where the browser has Web Locks; a match sent twice anyway
   * comes back "already logged" and is removed.
   */
  flush(send: (input: AttendanceInput) => Promise<SendReply>): Promise<FlushResult> {
    this.flushing ??= this.withLock(() => this.sendAll(send)).finally(() => {
      this.flushing = null;
    });
    return this.flushing;
  }

  private withLock<T>(run: () => Promise<T>): Promise<T> {
    if (typeof navigator !== 'undefined' && navigator.locks) {
      return navigator.locks.request('hoplog-outbox', run);
    }
    return run();
  }

  private async sendAll(send: (input: AttendanceInput) => Promise<SendReply>): Promise<FlushResult> {
    const result: FlushResult = { saved: 0, alreadyLogged: 0, needsFixing: 0, stopped: null, left: 0 };
    const db = await localDb();
    for (const entry of await this.entries()) {
      if (entry.state !== 'waiting') continue;
      const step = outboxStep(await send(entry.input));
      if (step.action === 'stop') {
        result.stopped = step.reason;
        break;
      }
      if (step.action === 'remove') {
        await db.delete('outbox', entry.id);
        if (step.outcome === 'saved') result.saved += 1;
        else result.alreadyLogged += 1;
      } else {
        await db.put('outbox', { ...entry, state: 'needs_fixing', issues: step.issues });
        result.needsFixing += 1;
      }
      this.changed();
    }
    result.left = (await this.entries()).length;
    return result;
  }
}
