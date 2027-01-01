export type User = { id: string; name: string; email: string };

export type DocumentRole = 'owner' | 'editor' | 'viewer';
export type Comment = { id: string; author: User; body: string; createdAt: string };

export type DocSummary = {
  id: string;
  title: string;
  owner: User;
  updatedAt: string;
  access: 'owned' | 'shared';
  role?: DocumentRole;
};

export type DocDetail = {
  id: string;
  title: string;
  content: Record<string, unknown>;
  contentVersion: string;
  owner: User;
  updatedAt: string;
  role: DocumentRole;
};

export type Person = { user: User; role: DocumentRole };

export type SaveState = 'saved' | 'saving' | 'error' | 'conflict';
