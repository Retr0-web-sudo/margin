export type User = { id: string; name: string; email: string };

export type DocSummary = {
  id: string;
  title: string;
  owner: User;
  updatedAt: string;
  access: 'owned' | 'shared';
};

export type DocDetail = {
  id: string;
  title: string;
  content: Record<string, unknown>;
  owner: User;
  updatedAt: string;
  role: 'owner' | 'editor';
};

export type Person = { user: User; role: 'owner' | 'editor' };

export type SaveState = 'saved' | 'saving' | 'error';
