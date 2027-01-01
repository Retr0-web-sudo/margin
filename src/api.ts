import type { Comment, DocDetail, DocSummary, DocumentRole, Person, User } from './types';

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    ...options,
    headers: options?.body ? { 'Content-Type': 'application/json' } : undefined,
  });
  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    // Non-JSON response body.
  }
  if (!res.ok) {
    const message =
      data && typeof data === 'object' && 'error' in data
        ? String((data as { error: unknown }).error)
        : `Request failed (${res.status})`;
    throw new ApiError(message, res.status);
  }
  return data as T;
}

export const api = {
  me: () => request<{ user: User }>('/api/auth/me'),

  switchAccount: (userId: string) =>
    request<{ user: User }>('/api/auth/switch', {
      method: 'POST',
      body: JSON.stringify({ userId }),
    }),

  createDemoAccount: (name: string) =>
    request<{ user: User }>('/api/auth/demo-users', {
      method: 'POST',
      body: JSON.stringify({ name }),
    }),

  users: () => request<{ users: User[] }>('/api/users'),

  listDocuments: (filter: 'all' | 'owned' | 'shared') =>
    request<{ documents: DocSummary[] }>(`/api/documents?filter=${filter}`),

  createDocument: (title?: string, content?: Record<string, unknown>) =>
    request<{ document: DocDetail }>('/api/documents', {
      method: 'POST',
      body: JSON.stringify({ title, content }),
    }),

  getDocument: (id: string) => request<{ document: DocDetail }>(`/api/documents/${id}`),

  updateDocument: (id: string, patch: { title?: string; content?: Record<string, unknown>; baseContentVersion?: string }, keepalive = false) =>
    request<{ updatedAt: string; contentVersion: string }>(`/api/documents/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
      keepalive,
    }),

  people: (id: string) => request<{ people: Person[] }>(`/api/documents/${id}/people`),

  share: (id: string, userId: string, role: Exclude<DocumentRole, 'owner'> = 'editor') =>
    request<{ people: Person[] }>(`/api/documents/${id}/share`, {
      method: 'POST',
      body: JSON.stringify({ userId, role }),
    }),

  comments: (id: string) => request<{ comments: Comment[] }>(`/api/documents/${id}/comments`),
  addComment: (id: string, body: string) => request<{ comment: Comment }>(`/api/documents/${id}/comments`, { method: 'POST', body: JSON.stringify({ body }) }),
  revokeShare: (id: string, userId: string) => request<{ people: Person[] }>(`/api/documents/${id}/share/${userId}`, { method: 'DELETE' }),

  importFile: (filename: string, text: string) =>
    request<{ document: DocDetail }>('/api/import', {
      method: 'POST',
      body: JSON.stringify({ filename, text }),
    }),
};
