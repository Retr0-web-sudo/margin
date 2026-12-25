import { afterEach, describe, expect, it, vi } from 'vitest';
import { historyPresenceApi, otherActivePeople, afterSuccessfulFlush, PRESENCE_EXPIRY } from '../src/historyPresenceApi';

const user = (id: string) => ({ id, name: id, email: id + '@example.test' });
const now = Date.now();
const entry = (id: string, age = 0) => ({ user: user(id), lastSeenAt: new Date(now - age).toISOString() });
function mockFetch(result: unknown, ok = true, status = 200) {
  return vi.fn(async () => ({ ok, status, json: async () => result }));
}
afterEach(() => vi.unstubAllGlobals());

describe('presence state and endpoint', () => {
  it('uses actual heartbeat response and excludes self, stale, invalid and duplicate peers', async () => {
    const list = [entry('self'), entry('a'), entry('a'), entry('b', PRESENCE_EXPIRY + 1), { user: user('x'), lastSeenAt: 'invalid' }];
    const fetchMock = mockFetch({ presence: list });
    vi.stubGlobal('fetch', fetchMock);
    const result = await historyPresenceApi.heartbeat('doc-1');
    expect(otherActivePeople(result.presence, 'self', now)).toEqual([entry('a')]);
    expect(fetchMock).toHaveBeenCalledWith('/api/documents/doc-1/presence', expect.objectContaining({ method: 'POST', body: '{}', cache: 'no-store' }));
  });
  it('can read presence and exposes HTTP denial rather than pretending peers exist', async () => {
    const fetchMock = mockFetch({ error: 'No access' }, false, 403);
    vi.stubGlobal('fetch', fetchMock);
    await expect(historyPresenceApi.presence('a')).rejects.toMatchObject({ status: 403, message: 'No access' });
    expect(fetchMock).toHaveBeenCalledWith('/api/documents/a/presence', expect.objectContaining({ method: 'GET' }));
  });
});

describe('version history endpoints', () => {
  it('retrieves server list and individual snapshot', async () => {
    const summary = { id: 'ver/1', title: 'Draft', createdAt: new Date(now).toISOString(), editor: user('editor') };
    const version = { ...summary, content: { type: 'doc', content: [] } };
    const fetchMock = vi.fn().mockResolvedValueOnce({ ok: true, json: async () => ({ versions: [summary] }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ version }) });
    vi.stubGlobal('fetch', fetchMock);
    expect(await historyPresenceApi.versions('doc')).toEqual({ versions: [summary] });
    expect(await historyPresenceApi.version('doc', 'ver/1')).toEqual({ version });
    expect(fetchMock.mock.calls[1][0]).toBe('/api/documents/doc/versions/ver%2F1');
  });
  it('performs no mutation when autosave flush fails', async () => {
    const mutate = vi.fn();
    await expect(afterSuccessfulFlush(async () => false, mutate)).rejects.toThrow('Current changes could not be saved');
    expect(mutate).not.toHaveBeenCalled();
  });
  it('posts checkpoint and restore only after successful flush in exact order', async () => {
    const document = { id: 'doc', title: 'Restored' };
    const calls: string[] = [];
    const fetchMock = vi.fn(async (path: string) => {
      calls.push(path);
      return { ok: true, json: async () => path.endsWith('/restore') ? { document } : {} };
    });
    vi.stubGlobal('fetch', fetchMock);
    const flush = async () => { calls.push('flush'); return true; };
    await afterSuccessfulFlush(flush, () => historyPresenceApi.checkpoint('doc'));
    expect(await afterSuccessfulFlush(flush, () => historyPresenceApi.restore('doc', 'v'))).toEqual({ document });
    expect(calls).toEqual(['flush','/api/documents/doc/versions','flush','/api/documents/doc/versions/v/restore']);
    expect(fetchMock.mock.calls.every(c => c.length > 0)).toBe(true);
  });
  it('surfaces owner-only restore failure with no fabricated document', async () => {
    vi.stubGlobal('fetch', mockFetch({ error: 'Owner only' }, false, 403));
    await expect(historyPresenceApi.restore('doc', 'v')).rejects.toMatchObject({ status: 403, message: 'Owner only' });
  });
});
