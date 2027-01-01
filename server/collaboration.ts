import type { Express, NextFunction, Request, RequestHandler, Response } from 'express';
import { sql } from './db.js';
import { UUID_RE, loadDocRow, roleFor, toDetail, type DocRow, type DocumentRole, type User } from './access.js';

const MAX_COMMENT = 2000;
const MIGRATION_MESSAGE = 'Collaboration features are unavailable until the database migration is applied.';
type Handler = (req: Request, res: Response, next: NextFunction) => Promise<unknown>;
type Authorized = { row: DocRow; role: DocumentRole; uid: string };
type MemberRow = { user_id: string; user_name: string; user_email: string };
type PresenceRow = MemberRow & { last_seen_at: unknown };
type CommentRow = MemberRow & { id: string; body: string; created_at: unknown };
type VersionRow = MemberRow & { id: string; title: string; content?: unknown; created_at: unknown };

export function isMigrationPending(err: unknown, includeRoleConstraint = false): boolean {
  if (!err || typeof err !== 'object' || !('code' in err)) return false;
  return err.code === '42P01' || (includeRoleConstraint && err.code === '23514');
}
function member(row: MemberRow): User { return { id: row.user_id, name: row.user_name, email: row.user_email }; }
function date(value: unknown): string {
  const t = value instanceof Date ? value : new Date(String(value));
  return Number.isNaN(t.getTime()) ? String(value) : t.toISOString();
}
function comment(row: CommentRow) { return { id: row.id, author: member(row), body: row.body, createdAt: date(row.created_at) }; }
function version(row: VersionRow, includeContent = false) {
  return { id: row.id, title: row.title, createdAt: date(row.created_at), editor: member(row), ...(includeContent ? { content: row.content } : {}) };
}
async function authorize(req: Request, res: Response, mode: 'read' | 'edit' | 'owner' = 'read'): Promise<Authorized | undefined> {
  const docId = req.params.id;
  if (!UUID_RE.test(docId)) { res.status(404).json({ error: 'Document not found.' }); return; }
  const row = await loadDocRow(docId);
  if (!row) { res.status(404).json({ error: 'Document not found.' }); return; }
  const uid = req.userId!;
  const role = await roleFor(row, uid);
  if (!role) { res.status(403).json({ error: 'You do not have access to this document.' }); return; }
  if (mode === 'edit' && role === 'viewer') { res.status(403).json({ error: 'Viewers cannot modify this document.' }); return; }
  if (mode === 'owner' && role !== 'owner') { res.status(403).json({ error: 'Only the document owner can do this.' }); return; }
  return { row, role, uid };
}
async function activePresence(docId: string) {
  const rows = (await sql`
    SELECT u.id AS user_id, u.name AS user_name, u.email AS user_email, p.last_seen_at
    FROM document_presence p
    JOIN users u ON u.id = p.user_id
    JOIN documents d ON d.id = p.document_id
    WHERE p.document_id = ${docId} AND p.last_seen_at >= now() - interval '45 seconds'
      AND (d.owner_id = p.user_id OR EXISTS (
        SELECT 1 FROM document_access a WHERE a.document_id = p.document_id AND a.user_id = p.user_id
      ))
    ORDER BY p.last_seen_at DESC, u.id
  `) as PresenceRow[];
  return rows.map(r => ({ user: member(r), lastSeenAt: date(r.last_seen_at) }));
}

export function registerCollaborationRoutes(app: Express, requireUser: RequestHandler, asyncRoute: (handler: Handler) => RequestHandler): void {
  const optional = (handler: Handler): RequestHandler => asyncRoute(async (req, res, next) => {
    try { await handler(req, res, next); } catch (err) {
      if (isMigrationPending(err)) { res.status(503).json({ error: MIGRATION_MESSAGE }); return; }
      throw err;
    }
  });

  // A heartbeat indicates presence only. It does not synchronize document edits.
  app.get('/api/documents/:id/presence', requireUser, optional(async (req, res) => {
    const access = await authorize(req, res); if (!access) return;
    res.json({ presence: await activePresence(access.row.id) });
  }));
  app.post('/api/documents/:id/presence', requireUser, optional(async (req, res) => {
    const access = await authorize(req, res); if (!access) return;
    const { row, uid } = access;
    await sql`
      INSERT INTO document_presence (document_id,user_id,last_seen_at)
      SELECT d.id, ${uid}, now() FROM documents d WHERE d.id = ${row.id}
      AND (d.owner_id = ${uid} OR EXISTS (
        SELECT 1 FROM document_access a WHERE a.document_id = d.id AND a.user_id = ${uid}
      ))
      ON CONFLICT (document_id,user_id) DO UPDATE SET last_seen_at = EXCLUDED.last_seen_at
    `;
    res.json({ presence: await activePresence(row.id) });
  }));

  app.get('/api/documents/:id/comments', requireUser, optional(async (req, res) => {
    const access = await authorize(req, res); if (!access) return;
    const rows = (await sql`
      SELECT c.id,c.body,c.created_at,u.id AS user_id,u.name AS user_name,u.email AS user_email
      FROM document_comments c JOIN users u ON u.id = c.author_id
      WHERE c.document_id = ${access.row.id}
      ORDER BY c.created_at DESC,c.id DESC LIMIT 200
    `) as CommentRow[];
    res.json({ comments: rows.reverse().map(comment) });
  }));
  app.post('/api/documents/:id/comments', requireUser, optional(async (req, res) => {
    const access = await authorize(req, res, 'edit'); if (!access) return;
    const { row, uid } = access;
    const body = typeof req.body?.body === 'string' ? req.body.body.trim() : '';
    if (body.length < 1 || body.length > MAX_COMMENT) {
      res.status(400).json({ error: `Comment must be 1-${MAX_COMMENT} characters.` }); return;
    }
    const rows = (await sql`
      WITH inserted AS (
        INSERT INTO document_comments (document_id,author_id,body)
        SELECT d.id, ${uid}, ${body} FROM documents d WHERE d.id = ${row.id}
        AND (d.owner_id = ${uid} OR EXISTS (
          SELECT 1 FROM document_access a WHERE a.document_id = d.id AND a.user_id = ${uid} AND a.role = 'editor'
        )) RETURNING id,author_id,body,created_at
      ) SELECT i.id,i.body,i.created_at,u.id AS user_id,u.name AS user_name,u.email AS user_email
        FROM inserted i JOIN users u ON u.id = i.author_id
    `) as CommentRow[];
    if (!rows[0]) { res.status(403).json({ error: 'You no longer have edit access.' }); return; }
    res.status(201).json({ comment: comment(rows[0]) });
  }));
  app.delete('/api/documents/:id/comments/:commentId', requireUser, optional(async (req, res) => {
    const access = await authorize(req, res, 'edit'); if (!access) return;
    const id = req.params.commentId;
    if (!UUID_RE.test(id)) { res.status(404).json({ error: 'Comment not found.' }); return; }
    const { row, uid } = access;
    const rows = (await sql`
      DELETE FROM document_comments c WHERE c.id = ${id} AND c.document_id = ${row.id}
      AND EXISTS (SELECT 1 FROM documents d WHERE d.id = c.document_id AND (
        d.owner_id = ${uid} OR (c.author_id = ${uid} AND EXISTS (
          SELECT 1 FROM document_access a WHERE a.document_id = d.id AND a.user_id = ${uid} AND a.role = 'editor'
        ))
      )) RETURNING c.id
    `) as Array<{ id: string }>;
    if (!rows.length) { res.status(404).json({ error: 'Comment not found or you cannot delete it.' }); return; }
    res.status(204).end();
  }));

  app.get('/api/documents/:id/versions', requireUser, optional(async (req, res) => {
    const access = await authorize(req, res); if (!access) return;
    const rows = (await sql`
      SELECT v.id,v.title,v.created_at,u.id AS user_id,u.name AS user_name,u.email AS user_email
      FROM document_versions v JOIN users u ON u.id = v.editor_id
      WHERE v.document_id = ${access.row.id} ORDER BY v.created_at DESC,v.id DESC LIMIT 50
    `) as VersionRow[];
    res.json({ versions: rows.map(r => version(r)) });
  }));
  app.post('/api/documents/:id/versions', requireUser, optional(async (req, res) => {
    const access = await authorize(req, res, 'edit'); if (!access) return;
    const { row, uid } = access;
    // Save the current persisted document, never arbitrary client-provided content.
    const rows = (await sql`
      WITH inserted AS (
        INSERT INTO document_versions (document_id,editor_id,title,content)
        SELECT d.id, ${uid}, d.title,d.content FROM documents d WHERE d.id = ${row.id}
        AND (d.owner_id = ${uid} OR EXISTS (
          SELECT 1 FROM document_access a WHERE a.document_id = d.id AND a.user_id = ${uid} AND a.role = 'editor'
        )) RETURNING id,editor_id,title,content,created_at
      ) SELECT v.id,v.title,v.content,v.created_at,u.id AS user_id,u.name AS user_name,u.email AS user_email
      FROM inserted v JOIN users u ON u.id = v.editor_id
    `) as VersionRow[];
    if (!rows[0]) { res.status(403).json({ error: 'You no longer have edit access.' }); return; }
    res.status(201).json({ version: version(rows[0], true) });
  }));
  app.get('/api/documents/:id/versions/:versionId', requireUser, optional(async (req, res) => {
    const access = await authorize(req, res); if (!access) return;
    const id = req.params.versionId;
    if (!UUID_RE.test(id)) { res.status(404).json({ error: 'Version not found.' }); return; }
    const rows = (await sql`
      SELECT v.id,v.title,v.content,v.created_at,u.id AS user_id,u.name AS user_name,u.email AS user_email
      FROM document_versions v JOIN users u ON u.id = v.editor_id
      WHERE v.id = ${id} AND v.document_id = ${access.row.id}
    `) as VersionRow[];
    if (!rows[0]) { res.status(404).json({ error: 'Version not found.' }); return; }
    res.json({ version: version(rows[0],true) });
  }));
  app.post('/api/documents/:id/versions/:versionId/restore', requireUser, optional(async (req, res) => {
    const access = await authorize(req, res, 'owner'); if (!access) return;
    const id = req.params.versionId;
    if (!UUID_RE.test(id)) { res.status(404).json({ error: 'Version not found.' }); return; }
    const { row, uid } = access;
    // One atomic statement: lock the target document, save its current state as a checkpoint,
    // then restore the chosen snapshot. No loss if the target doesn't exist or the query fails.
    const rows = (await sql`
      WITH target AS (
        SELECT title,content FROM document_versions WHERE id = ${id} AND document_id = ${row.id}
      ), current_doc AS (
        SELECT d.id,d.title,d.content FROM documents d CROSS JOIN target
        WHERE d.id = ${row.id} AND d.owner_id = ${uid} FOR UPDATE OF d
      ), prior AS (
        INSERT INTO document_versions (document_id,editor_id,title,content)
        SELECT id,${uid},title,content FROM current_doc RETURNING document_id
      ), restored AS (
        UPDATE documents d SET title = target.title,content = target.content,updated_at = now()
        FROM target,prior WHERE d.id = prior.document_id AND d.owner_id = ${uid}
        RETURNING d.id,d.owner_id,d.title,d.content,d.updated_at
      ) SELECT d.id,d.owner_id,d.title,d.content,d.updated_at,u.name AS owner_name,u.email AS owner_email,md5(d.content::text) AS content_version
        FROM restored d JOIN users u ON u.id = d.owner_id
    `) as DocRow[];
    if (!rows[0]) { res.status(404).json({ error: 'Version not found.' }); return; }
    res.json({ document: toDetail(rows[0], 'owner') });
  }));
}
