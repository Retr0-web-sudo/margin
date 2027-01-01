import { describe, expect, it } from 'vitest';
import { AutosaveQueue } from '../src/autosave';
import type { SaveState } from '../src/types';

const content = (text: string) => ({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] });
function deferred() {
  let resolve!: () => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<void>((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

describe('serialized autosave', () => {
  it('does not overlap PATCH writes and drains the latest revision', async () => {
    const statuses: SaveState[] = [];
    const requests: Array<{ body: Record<string, unknown>; task: ReturnType<typeof deferred> }> = [];
    const queue = new AutosaveQueue(content('initial'), (body) => {
      const task = deferred(); requests.push({ body, task }); return task.promise;
    }, (state) => statuses.push(state));
    queue.update(content('one'));
    const first = queue.flush();
    queue.update(content('two'));
    queue.update(content('three'));
    const second = queue.flush();
    expect(first).toBe(second);
    expect(requests).toHaveLength(1);
    expect(queue.dirty).toBe(true);
    requests[0].task.resolve();
    await Promise.resolve();
    expect(requests).toHaveLength(2);
    expect(requests[1].body).toEqual(content('three'));
    expect(statuses.at(-1)).not.toBe('saved');
    requests[1].task.resolve();
    expect(await first).toBe(true);
    expect(queue.dirty).toBe(false);
    expect(statuses.at(-1)).toBe('saved');
  });

  it('retains failed draft and retries the most recent edited content', async () => {
    const statuses: SaveState[] = [];
    const sent: Record<string, unknown>[] = [];
    let fail = true;
    const queue = new AutosaveQueue(content('initial'), async (body) => {
      sent.push(body);
      if (fail) { fail = false; throw new Error('Network failure'); }
    }, (state) => statuses.push(state));
    queue.update(content('first'));
    expect(await queue.flush()).toBe(false);
    expect(queue.dirty).toBe(true);
    expect(statuses.at(-1)).toBe('error');
    queue.update(content('latest'));
    expect(await queue.flush()).toBe(true);
    expect(sent).toEqual([content('first'), content('latest')]);
    expect(queue.dirty).toBe(false);
    expect(statuses.at(-1)).toBe('saved');
  });

  it('shares an in-flight save with a best-effort unload flush', async () => {
    const task = deferred();
    const keepalive: boolean[] = [];
    const queue = new AutosaveQueue(content('initial'), (_body, flag) => {
      keepalive.push(flag); return task.promise;
    }, () => {});
    queue.update(content('edit'));
    const request = queue.flush();
    expect(queue.flush(true)).toBe(request);
    expect(keepalive).toEqual([false]);
    task.resolve();
    expect(await request).toBe(true);
    expect(await queue.flush(true)).toBe(true);
    expect(keepalive).toEqual([false]);
  });
});

it('adopts a restored server snapshot only after a successful save', async () => {
  const writes: Record<string, unknown>[] = [];
  const queue = new AutosaveQueue({ text: 'start' }, async content => { writes.push(content); }, () => {});
  queue.update({ text: 'draft' });
  expect(() => queue.replacePersisted({ text: 'restored' })).toThrow();
  expect(await queue.flush()).toBe(true);
  queue.replacePersisted({ text: 'restored' });
  expect(queue.dirty).toBe(false);
  expect(await queue.flush()).toBe(true);
  expect(writes).toEqual([{ text: 'draft' }]);
  queue.update({ text: 'new edit' });
  expect(await queue.flush()).toBe(true);
  expect(writes.at(-1)).toEqual({ text: 'new edit' });
});

it('keeps conflicts sticky and acknowledges recovery only for the exact current snapshot', async () => {
  const calls: unknown[] = [];
  const states: SaveState[] = [];
  const queue = new AutosaveQueue(content('initial'), async snapshot => {
    calls.push(snapshot);
    throw Object.assign(new Error('Conflict'), { status: 409 });
  }, state => states.push(state));
  queue.update(content('draft'));
  expect(await queue.flush()).toBe(false);
  const copied = queue.snapshot;
  expect(queue.conflicted).toBe(true);
  expect(states.at(-1)).toBe('conflict');
  queue.update(content('more edits'));
  expect(await queue.flush()).toBe(false);
  expect(states.at(-1)).toBe('conflict');
  expect(calls).toHaveLength(1);
  expect(queue.acknowledgeRecovery(copied)).toBe(false);
  expect(queue.dirty).toBe(true);
  expect(queue.acknowledgeRecovery(queue.snapshot)).toBe(true);
  expect(queue.dirty).toBe(false);
  expect(await queue.flush()).toBe(true);
  expect(calls).toHaveLength(1);
});
