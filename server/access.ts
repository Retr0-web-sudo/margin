import { sql } from './db.js';

export type User = { id: string; name: string; email: string };
export type DocumentRole = 'owner' | 'editor' | 'viewer';
export type DocRow = {
  id: string; owner_id: string; title: string; content: unknown; updated_at: string;
  owner_name: string; owner_email: string; content_version: string;
};
export type DocDetail = {
  id: string; title: string; content: unknown; owner: User; updatedAt: string; contentVersion: string; role: DocumentRole;
};
export type Person = { user: User; role: DocumentRole };
export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function loadDocRow(docId: string): Promise<DocRow | undefined> {
  const rows = (await sql`
    SELECT d.id, d.owner_id, d.title, d.content, d.updated_at,
           u.name AS owner_name, u.email AS owner_email, md5(d.content::text) AS content_version
    FROM documents d JOIN users u ON u.id = d.owner_id WHERE d.id = ${docId}
  `) as DocRow[];
  return rows[0];
}
export async function roleFor(row: DocRow, userId: string): Promise<DocumentRole | undefined> {
  if (row.owner_id === userId) return 'owner';
  const rows = (await sql`SELECT role FROM document_access WHERE document_id=${row.id} AND user_id=${userId}`) as Array<{ role: string }>;
  const role = rows[0]?.role;
  return role === 'editor' || role === 'viewer' ? role : undefined;
}
export function toDetail(row: DocRow, role: DocumentRole): DocDetail {
  return {
    id: row.id, title: row.title, content: row.content,
    owner: { id: row.owner_id, name: row.owner_name, email: row.owner_email },
    updatedAt: String(row.updated_at), contentVersion: row.content_version, role,
  };
}
export async function loadPeople(docId: string): Promise<Person[]> {
  const rows = (await sql`
    SELECT u.id, u.name, u.email, 'owner' AS role
    FROM documents d JOIN users u ON u.id = d.owner_id WHERE d.id = ${docId}
    UNION ALL
    SELECT u.id, u.name, u.email, a.role
    FROM document_access a JOIN users u ON u.id = a.user_id WHERE a.document_id = ${docId}
  `) as Array<{ id: string; name: string; email: string; role: string }>;
  return rows.filter(r => r.role === 'owner' || r.role === 'editor' || r.role === 'viewer').map(r => ({
    user: { id: r.id, name: r.name, email: r.email }, role: r.role as DocumentRole,
  }));
}
