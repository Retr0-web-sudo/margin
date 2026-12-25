import type { DocDetail, User } from './types';
import { ApiError } from './api';

export type PresenceEntry = { user: User; lastSeenAt: string };
export type VersionSummary = { id: string; title: string; createdAt: string; editor: User };
export type VersionDetail = VersionSummary & { content: Record<string, unknown> };
export const PRESENCE_POLL_INTERVAL = 15_000;
export const PRESENCE_EXPIRY = 45_000;

async function request<T>(path: string, method = 'GET', signal?: AbortSignal): Promise<T> {
  const response = await fetch(path, {
    method,
    ...(method === 'POST' ? { headers: { 'Content-Type': 'application/json' }, body: '{}' } : {}),
    cache: 'no-store',
    signal,
  });
  let result: unknown;
  try { result = await response.json(); } catch { /* non-JSON failure */ }
  if (!response.ok) {
    const detail = result && typeof result === 'object' && 'error' in result
      ? String(result.error)
      : `Request failed (${response.status})`;
    throw new ApiError(detail, response.status);
  }
  return result as T;
}

const path = (id: string, suffix: string) => `/api/documents/${encodeURIComponent(id)}/${suffix}`;
export const historyPresenceApi = {
  heartbeat: (id: string, signal?: AbortSignal) =>
    request<{ presence: PresenceEntry[] }>(path(id, 'presence'), 'POST', signal),
  presence: (id: string, signal?: AbortSignal) =>
    request<{ presence: PresenceEntry[] }>(path(id, 'presence'), 'GET', signal),
  versions: (id: string, signal?: AbortSignal) =>
    request<{ versions: VersionSummary[] }>(path(id, 'versions'), 'GET', signal),
  version: (docId: string, versionId: string, signal?: AbortSignal) =>
    request<{ version: VersionDetail }>(path(docId, `versions/${encodeURIComponent(versionId)}`), 'GET', signal),
  checkpoint: (id: string) => request<{ version: VersionDetail }>(path(id, 'versions'), 'POST'),
  restore: (docId: string, versionId: string) =>
    request<{ document: DocDetail }>(path(docId, `versions/${encodeURIComponent(versionId)}/restore`), 'POST'),
};

/** The server is authoritative; do not show stale sessions from a previous poll. */
export function otherActivePeople(entries: PresenceEntry[], currentUserId: string, now = Date.now()) {
  const seen = new Set<string>();
  return entries.filter(entry => {
    const user = entry?.user;
    const time = Date.parse(entry?.lastSeenAt);
    if (!user || typeof user.id !== 'string' || typeof user.name !== 'string' ||
        user.id === currentUserId || seen.has(user.id) || !Number.isFinite(time) ||
        time < now - PRESENCE_EXPIRY || time > now + PRESENCE_EXPIRY) return false;
    seen.add(user.id);
    return true;
  });
}

/** Coordinate with the existing autosave queue before checkpoint/restore. */
export async function afterSuccessfulFlush<T>(flush: () => Promise<boolean>, mutate: () => Promise<T>): Promise<T> {
  if (!await flush()) {
    throw new Error('Current changes could not be saved. Retry the save before continuing.');
  }
  return mutate();
}
