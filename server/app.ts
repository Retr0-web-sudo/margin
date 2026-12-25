import './env.js';
import express, { NextFunction, Request, Response } from 'express';
import { sql } from './db.js';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SESSION_COOKIE = 'margin_uid';
const MAX_TITLE = 200;
const MAX_IMPORT_BYTES = 1024 * 1024; // 1 MB

type User = { id: string; name: string; email: string };
type DocSummary = {
  id: string;
  title: string;
  owner: User;
  updatedAt: string;
  access: 'owned' | 'shared';
};
type DocDetail = {
  id: string;
  title: string;
  content: unknown;
  owner: User;
  updatedAt: string;
  role: 'owner' | 'editor';
};
type Person = { user: User; role: 'owner' | 'editor' };

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      userId?: string;
    }
  }
}

function parseCookies(header?: string): Record<string, string> {
  const out: Record<string, string> = Object.create(null);
  if (!header) return out;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    try {
      out[key] = decodeURIComponent(part.slice(idx + 1).trim());
    } catch {
      // Ignore one malformed cookie so unrelated cookies cannot break the API.
    }
  }
  return out;
}

function setSessionCookie(res: Response, userId: string): void {
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE}=${userId}; Path=/; HttpOnly; SameSite=Lax; Max-Age=604800`
  );
}

async function findUser(id: string): Promise<User | undefined> {
  if (!UUID_RE.test(id)) return undefined;
  const rows = (await sql`SELECT id, name, email FROM users WHERE id = ${id}`) as User[];
  return rows[0];
}

/** Resolves the demo session; falls back to the first seeded user. */
async function resolveUser(req: Request): Promise<User | undefined> {
  const cookies = parseCookies(req.headers.cookie);
  const fromCookie = cookies[SESSION_COOKIE];
  if (fromCookie) {
    const user = await findUser(fromCookie);
    if (user) return user;
  }
  const rows = (await sql`SELECT id, name, email FROM users ORDER BY created_at ASC LIMIT 1`) as User[];
  return rows[0];
}

function requireUser(req: Request, res: Response, next: NextFunction): void {
  if (!req.userId) {
    res.status(401).json({ error: 'No demo user is available.' });
    return;
  }
  next();
}

function normalizeTitle(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const title = raw.trim();
  if (title.length < 1 || title.length > MAX_TITLE) return null;
  return title;
}

function isDocContent(value: unknown): value is Record<string, unknown> {
  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value) &&
    (value as Record<string, unknown>).type === 'doc'
  );
}

async function loadDocRow(docId: string) {
  const rows = (await sql`
    SELECT d.id, d.owner_id, d.title, d.content, d.updated_at,
           u.name AS owner_name, u.email AS owner_email
    FROM documents d
    JOIN users u ON u.id = d.owner_id
    WHERE d.id = ${docId}
  `) as Array<{
    id: string;
    owner_id: string;
    title: string;
    content: unknown;
    updated_at: string;
    owner_name: string;
    owner_email: string;
  }>;
  return rows[0];
}

function toDetail(
  row: NonNullable<Awaited<ReturnType<typeof loadDocRow>>>,
  viewerId: string
): DocDetail {
  return {
    id: row.id,
    title: row.title,
    content: row.content,
    owner: { id: row.owner_id, name: row.owner_name, email: row.owner_email },
    updatedAt: String(row.updated_at),
    role: row.owner_id === viewerId ? 'owner' : 'editor',
  };
}

async function loadPeople(docId: string): Promise<Person[]> {
  const rows = (await sql`
    SELECT u.id, u.name, u.email, 'owner' AS role
    FROM documents d
    JOIN users u ON u.id = d.owner_id
    WHERE d.id = ${docId}
    UNION ALL
    SELECT u.id, u.name, u.email, a.role
    FROM document_access a
    JOIN users u ON u.id = a.user_id
    WHERE a.document_id = ${docId}
  `) as Array<{ id: string; name: string; email: string; role: string }>;
  return rows.map((r) => ({
    user: { id: r.id, name: r.name, email: r.email },
    role: r.role === 'owner' ? 'owner' : 'editor',
  }));
}

// Express 4 does not forward rejected promises from async route handlers.
// Keep database/route failures within the existing JSON error boundary.
function asyncRoute(handler: (req: Request, res: Response, next: NextFunction) => Promise<unknown>): express.RequestHandler {
  return (req, res, next) => { void Promise.resolve(handler(req, res, next)).catch(next); };
}

export function createApp(): express.Express {
  const app = express();
  app.use('/api', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });
  app.use(express.json({ limit: '2mb' }));

  // Demo session: cookie identifies the simulated account, resolved server-side.
  app.use(async (req, res, next) => {
    try {
      const user = await resolveUser(req);
      if (user) {
        req.userId = user.id;
        const cookies = parseCookies(req.headers.cookie);
        if (cookies[SESSION_COOKIE] !== user.id) setSessionCookie(res, user.id);
      }
      next();
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/auth/me', asyncRoute(async (req, res) => {
    const user = req.userId ? await findUser(req.userId) : undefined;
    if (!user) {
      res.status(401).json({ error: 'No demo user is available.' });
      return;
    }
    res.json({ user });
  }));

  app.post('/api/auth/switch', asyncRoute(async (req, res) => {
    const userId = req.body?.userId;
    const user = typeof userId === 'string' ? await findUser(userId) : undefined;
    if (!user) {
      res.status(400).json({ error: 'Unknown demo account.' });
      return;
    }
    setSessionCookie(res, user.id);
    res.json({ user });
  }));

  app.get('/api/users', asyncRoute(async (_req, res) => {
    const rows = (await sql`SELECT id, name, email FROM users ORDER BY name ASC`) as User[];
    res.json({ users: rows });
  }));

  app.get('/api/documents', requireUser, asyncRoute(async (req, res) => {
    const filter = String(req.query.filter ?? 'all');
    if (!['all', 'owned', 'shared'].includes(filter)) {
      res.status(400).json({ error: 'Unknown filter.' });
      return;
    }
    const uid = req.userId!;
    const rows = (await sql`
      SELECT d.id, d.title, d.updated_at, d.owner_id,
             u.name AS owner_name, u.email AS owner_email,
             (d.owner_id = ${uid}) AS is_owner
      FROM documents d
      JOIN users u ON u.id = d.owner_id
      WHERE d.owner_id = ${uid}
         OR EXISTS (
           SELECT 1 FROM document_access a
           WHERE a.document_id = d.id AND a.user_id = ${uid}
         )
      ORDER BY d.updated_at DESC
    `) as Array<{
      id: string;
      title: string;
      updated_at: string;
      owner_id: string;
      owner_name: string;
      owner_email: string;
      is_owner: boolean;
    }>;

    const documents: DocSummary[] = rows
      .map((r) => ({
        id: r.id,
        title: r.title,
        owner: { id: r.owner_id, name: r.owner_name, email: r.owner_email },
        updatedAt: String(r.updated_at),
        access: r.is_owner ? ('owned' as const) : ('shared' as const),
      }))
      .filter((d) => filter === 'all' || (filter === 'owned' ? d.access === 'owned' : d.access === 'shared'));

    res.json({ documents });
  }));

  app.post('/api/documents', requireUser, asyncRoute(async (req, res) => {
    const title = req.body?.title === undefined ? 'Untitled document' : normalizeTitle(req.body.title);
    if (title === null) {
      res.status(400).json({ error: 'Title must be 1-200 characters.' });
      return;
    }
    const uid = req.userId!;
    const rows = (await sql`
      INSERT INTO documents (owner_id, title)
      VALUES (${uid}, ${title})
      RETURNING id, title, content, updated_at
    `) as Array<{ id: string; title: string; content: unknown; updated_at: string }>;
    const row = rows[0];
    const owner = (await findUser(uid))!;
    res.status(201).json({
      document: {
        id: row.id,
        title: row.title,
        content: row.content,
        owner,
        updatedAt: String(row.updated_at),
        role: 'owner',
      } satisfies DocDetail,
    });
  }));

  app.get('/api/documents/:id', requireUser, asyncRoute(async (req, res) => {
    const docId = req.params.id;
    if (!UUID_RE.test(docId)) {
      res.status(404).json({ error: 'Document not found.' });
      return;
    }
    const row = await loadDocRow(docId);
    if (!row) {
      res.status(404).json({ error: 'Document not found.' });
      return;
    }
    const uid = req.userId!;
    if (row.owner_id !== uid) {
      const access = (await sql`
        SELECT 1 FROM document_access WHERE document_id = ${docId} AND user_id = ${uid}
      `) as unknown[];
      if (access.length === 0) {
        res.status(403).json({ error: 'You do not have access to this document.' });
        return;
      }
    }
    res.json({ document: toDetail(row, uid) });
  }));

  app.patch('/api/documents/:id', requireUser, asyncRoute(async (req, res) => {
    const docId = req.params.id;
    if (!UUID_RE.test(docId)) {
      res.status(404).json({ error: 'Document not found.' });
      return;
    }
    const uid = req.userId!;
    const hasTitle = req.body && Object.prototype.hasOwnProperty.call(req.body, 'title');
    const hasContent = req.body && Object.prototype.hasOwnProperty.call(req.body, 'content');

    if (!hasTitle && !hasContent) {
      res.status(400).json({ error: 'Provide a title or content to update.' });
      return;
    }

    let title: string | null = null;
    if (hasTitle) {
      title = normalizeTitle(req.body.title);
      if (title === null) {
        res.status(400).json({ error: 'Title must be 1-200 characters.' });
        return;
      }
    }
    if (hasContent && !isDocContent(req.body.content)) {
      res.status(400).json({ error: 'Content must be editor document JSON.' });
      return;
    }

    const row = await loadDocRow(docId);
    if (!row) {
      res.status(404).json({ error: 'Document not found.' });
      return;
    }
    if (row.owner_id !== uid) {
      const access = (await sql`
        SELECT 1 FROM document_access WHERE document_id = ${docId} AND user_id = ${uid}
      `) as unknown[];
      if (access.length === 0) {
        res.status(403).json({ error: 'You do not have access to this document.' });
        return;
      }
    }

    let updated: Array<{ updated_at: string }> = [];
    if (hasTitle && hasContent) {
      updated = (await sql`
        UPDATE documents SET title = ${title}, content = ${JSON.stringify(req.body.content)}::jsonb, updated_at = now()
        WHERE id = ${docId} RETURNING updated_at
      `) as Array<{ updated_at: string }>;
    } else if (hasTitle) {
      updated = (await sql`
        UPDATE documents SET title = ${title}, updated_at = now()
        WHERE id = ${docId} RETURNING updated_at
      `) as Array<{ updated_at: string }>;
    } else {
      updated = (await sql`
        UPDATE documents SET content = ${JSON.stringify(req.body.content)}::jsonb, updated_at = now()
        WHERE id = ${docId} RETURNING updated_at
      `) as Array<{ updated_at: string }>;
    }
    res.json({ updatedAt: String(updated[0].updated_at) });
  }));

  app.get('/api/documents/:id/people', requireUser, asyncRoute(async (req, res) => {
    const docId = req.params.id;
    if (!UUID_RE.test(docId)) {
      res.status(404).json({ error: 'Document not found.' });
      return;
    }
    const row = await loadDocRow(docId);
    if (!row) {
      res.status(404).json({ error: 'Document not found.' });
      return;
    }
    const uid = req.userId!;
    if (row.owner_id !== uid) {
      const access = (await sql`
        SELECT 1 FROM document_access WHERE document_id = ${docId} AND user_id = ${uid}
      `) as unknown[];
      if (access.length === 0) {
        res.status(403).json({ error: 'You do not have access to this document.' });
        return;
      }
    }
    res.json({ people: await loadPeople(docId) });
  }));

  app.post('/api/documents/:id/share', requireUser, asyncRoute(async (req, res) => {
    const docId = req.params.id;
    if (!UUID_RE.test(docId)) {
      res.status(404).json({ error: 'Document not found.' });
      return;
    }
    const uid = req.userId!;
    const row = await loadDocRow(docId);
    if (!row) {
      res.status(404).json({ error: 'Document not found.' });
      return;
    }
    if (row.owner_id !== uid) {
      res.status(403).json({ error: 'Only the document owner can share.' });
      return;
    }
    const targetId = req.body?.userId;
    const target = typeof targetId === 'string' ? await findUser(targetId) : undefined;
    if (!target) {
      res.status(400).json({ error: 'Unknown user.' });
      return;
    }
    if (target.id === row.owner_id) {
      res.status(400).json({ error: 'The owner already has access.' });
      return;
    }
    await sql`
      INSERT INTO document_access (document_id, user_id, role)
      VALUES (${docId}, ${target.id}, 'editor')
      ON CONFLICT DO NOTHING
    `;
    res.json({ people: await loadPeople(docId) });
  }));

  app.post('/api/import', requireUser, asyncRoute(async (req, res) => {
    const filename = req.body?.filename;
    const text = req.body?.text;
    if (typeof filename !== 'string' || typeof text !== 'string') {
      res.status(400).json({ error: 'Provide a filename and its text content.' });
      return;
    }
    const lower = filename.toLowerCase();
    if (!lower.endsWith('.txt') && !lower.endsWith('.md')) {
      res.status(400).json({ error: 'Only .txt and .md files are supported.' });
      return;
    }
    if (Buffer.byteLength(text, 'utf8') > MAX_IMPORT_BYTES) {
      res.status(400).json({ error: 'File is too large. The limit is 1 MB.' });
      return;
    }
    const base = filename.replace(/\.[^.]+$/, '').trim();
    const title = (base.slice(0, MAX_TITLE) || 'Untitled document');
    const lines = text.replace(/\r\n?/g, '\n').split('\n');
    const content = {
      type: 'doc',
      content: lines.map((line) =>
        line
          ? { type: 'paragraph', content: [{ type: 'text', text: line }] }
          : { type: 'paragraph' }
      ),
    };
    const uid = req.userId!;
    const rows = (await sql`
      INSERT INTO documents (owner_id, title, content)
      VALUES (${uid}, ${title}, ${JSON.stringify(content)}::jsonb)
      RETURNING id, title, content, updated_at
    `) as Array<{ id: string; title: string; content: unknown; updated_at: string }>;
    const row = rows[0];
    const owner = (await findUser(uid))!;
    res.status(201).json({
      document: {
        id: row.id,
        title: row.title,
        content: row.content,
        owner,
        updatedAt: String(row.updated_at),
        role: 'owner',
      } satisfies DocDetail,
    });
  }));

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Not found.' });
  });

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (typeof err === 'object' && err !== null && 'status' in err && err.status === 413) {
      res.status(413).json({ error: 'Request body is too large.' });
      return;
    }
    if (err instanceof SyntaxError && 'body' in err) {
      res.status(400).json({ error: 'Invalid JSON in request body.' });
      return;
    }
    console.error(err);
    res.status(500).json({ error: 'Something went wrong on the server.' });
  });

  return app;
}
