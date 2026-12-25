import type { SaveState } from './types';

type Content = Record<string, unknown>;
type Write = (content: Content, keepalive: boolean) => Promise<void>;

/** Serialize full-document snapshots so an older request cannot finish after a newer one. */
export class AutosaveQueue {
  private latest: Content;
  private revision = 0;
  private persistedRevision = 0;
  private pending: Promise<boolean> | null = null;

  constructor(content: Content, private readonly write: Write, private readonly status: (state: SaveState) => void) {
    this.latest = content;
  }

  get dirty() { return this.revision !== this.persistedRevision; }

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
    this.status('saving');
  }

  flush(keepalive = false): Promise<boolean> {
    if (this.pending) return this.pending;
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
    } catch {
      // Never declare a failed revision clean. Retry uses the latest snapshot.
      this.status('error');
      return false;
    }
  }
}
