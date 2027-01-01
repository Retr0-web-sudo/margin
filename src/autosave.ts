import type { SaveState } from './types';

type Content = Record<string, unknown>;
type Write = (content: Content, keepalive: boolean) => Promise<void>;

/** Serialize full-document snapshots so an older request cannot finish after a newer one. */
export class AutosaveQueue {
  private latest: Content;
  private revision = 0;
  private persistedRevision = 0;
  private pending: Promise<boolean> | null = null;
  private conflict = false;

  constructor(content: Content, private readonly write: Write, private readonly status: (state: SaveState) => void) {
    this.latest = content;
  }

  get dirty() { return this.revision !== this.persistedRevision; }
  get snapshot() { return this.latest; }
  get conflicted() { return this.conflict; }

  /** The same snapshot is now safely stored in a new owned copy. */
  acknowledgeRecovery(content: Content): boolean {
    if (this.pending || !this.conflict || this.latest !== content) return false;
    this.conflict = false;
    this.persistedRevision = this.revision;
    this.status('saved');
    return true;
  }

  /** Adopt a server-confirmed restored snapshot after the current queue was flushed. */
  replacePersisted(content: Content) {
    if (this.pending || this.dirty) throw new Error('Finish the pending save before replacing the document.');
    this.latest = content;
    this.revision = this.persistedRevision = 0;
    this.status('saved');
  }

  update(content: Content) {
    this.latest = content;
    this.revision += 1;
    this.status(this.conflict ? 'conflict' : 'saving');
  }

  flush(keepalive = false): Promise<boolean> {
    if (this.pending) return this.pending;
    if (this.conflict) return Promise.resolve(false);
    if (!this.dirty) return Promise.resolve(true);

    this.pending = this.drain(keepalive).finally(() => { this.pending = null; });
    return this.pending;
  }

  private async drain(keepalive: boolean): Promise<boolean> {
    this.status('saving');
    try {
      // Edits that arrive while a write is underway are sent after that write
      // finishes; never launch a competing PATCH against the same document.
      while (this.dirty) {
        const revision = this.revision;
        const snapshot = this.latest;
        await this.write(snapshot, keepalive);
        this.persistedRevision = revision;
      }
      this.status('saved');
      return true;
    } catch (err) {
      // Never declare a failed revision clean. Retry uses the latest snapshot.
      // A stale version or old client requires explicit recovery, not retry.
      const status = typeof err === 'object' && err !== null && 'status' in err ? err.status : undefined;
      this.conflict = status === 409 || status === 428;
      this.status(this.conflict ? 'conflict' : 'error');
      return false;
    }
  }
}
