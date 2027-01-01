import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
vi.mock('../server/db.js', async () => {
  const { createTestDatabase } = await import('./testDatabase');
  const db = createTestDatabase();
  return { sql: db.sql, close: db.close };
});
import { createApp } from '../server/app';
import { sql } from '../server/db';
import { ensureSeed } from '../server/seed';
import { migrateDatabase } from '../server/schema';

const app = createApp();

type Agent = ReturnType<typeof request.agent>;

type User = { id: string; name: string; email: string };

const createdDocIds: string[] = [];

async function login(email: string): Promise<{ agent: Agent; user: User }> {
  await ensureSeed();
  const rows = (await sql`SELECT id, name, email FROM users WHERE email = ${email}`) as User[];
  const user = rows[0];
  expect(user, `seed user ${email} must exist`).toBeTruthy();
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/switch').send({ userId: user.id });
  expect(res.status).toBe(200);
  return { agent, user };
}

describe('sharing and access control', () => {
  let owner: { agent: Agent; user: User };
  let collaborator: { agent: Agent; user: User };
  let outsider: { agent: Agent; user: User };
  let docId: string;

  beforeAll(async () => {
    await migrateDatabase();
    owner = await login('jordan@example.test');
    collaborator = await login('maya@example.test');
    outsider = await login('alex@example.test');
  }, 30000);

  it('creates a document as the owner', async () => {
    const res = await owner.agent
      .post('/api/documents')
      .send({ title: 'ACL test document' });
    expect(res.status).toBe(201);
    expect(res.body.document.title).toBe('ACL test document');
    expect(res.body.document.role).toBe('owner');
    docId = res.body.document.id;
    createdDocIds.push(docId);
  });

  it('denies direct access to a user who was not shared with', async () => {
    const get = await outsider.agent.get(`/api/documents/${docId}`);
    expect(get.status).toBe(403);
    const patch = await outsider.agent
      .patch(`/api/documents/${docId}`)
      .send({ title: 'Hijacked' });
    expect(patch.status).toBe(403);
    const people = await outsider.agent.get(`/api/documents/${docId}/people`);
    expect(people.status).toBe(403);
  });

  it('shares with a collaborator and lets them read and edit', async () => {
    const share = await owner.agent
      .post(`/api/documents/${docId}/share`)
      .send({ userId: collaborator.user.id });
    expect(share.status).toBe(200);
    const roles = Object.fromEntries(
      share.body.people.map((p: { user: User; role: string }) => [p.user.email, p.role])
    );
    expect(roles['jordan@example.test']).toBe('owner');
    expect(roles['maya@example.test']).toBe('editor');

    const get = await collaborator.agent.get(`/api/documents/${docId}`);
    expect(get.status).toBe(200);
    expect(get.body.document.role).toBe('editor');

    const richContent = {
      type: 'doc',
      content: [
        { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Edited by Maya' }] },
        {
          type: 'paragraph',
          content: [{ type: 'text', text: 'Shared editing works. ' }, { type: 'text', text: 'Bold bit.', marks: [{ type: 'bold' }] }],
        },
      ],
    };
    const patch = await collaborator.agent
      .patch(`/api/documents/${docId}`)
      .send({ content: richContent, baseContentVersion: get.body.document.contentVersion });
    expect(patch.status).toBe(200);

    const reread = await owner.agent.get(`/api/documents/${docId}`);
    expect(reread.status).toBe(200);
    expect(reread.body.document.content).toEqual(richContent);
    expect(patch.body.contentVersion).toEqual(reread.body.document.contentVersion);
  });

  it('re-granting is idempotent (no duplicate people rows)', async () => {
    const again = await owner.agent
      .post(`/api/documents/${docId}/share`)
      .send({ userId: collaborator.user.id });
    expect(again.status).toBe(200);
    const emails = again.body.people.map((p: { user: User }) => p.user.email);
    expect(emails.filter((e: string) => e === 'maya@example.test')).toHaveLength(1);
    expect(again.body.people).toHaveLength(2);
  });

  it('prevents non-owners from sharing', async () => {
    const res = await collaborator.agent
      .post(`/api/documents/${docId}/share`)
      .send({ userId: outsider.user.id });
    expect(res.status).toBe(403);
  });

  it('shows shared documents only under the right accounts', async () => {
    const mine = await owner.agent.get('/api/documents?filter=owned');
    expect(mine.body.documents.some((d: { id: string }) => d.id === docId)).toBe(true);

    const shared = await collaborator.agent.get('/api/documents?filter=shared');
    expect(shared.body.documents.some((d: { id: string }) => d.id === docId)).toBe(true);

    const outsiderShared = await outsider.agent.get('/api/documents?filter=shared');
    expect(outsiderShared.body.documents.some((d: { id: string }) => d.id === docId)).toBe(false);
    const outsiderAll = await outsider.agent.get('/api/documents?filter=all');
    expect(outsiderAll.body.documents.some((d: { id: string }) => d.id === docId)).toBe(false);
  });

  it('rejects stale concurrent content writes and saves the losing draft as a new owned copy', async () => {
    const path = `/api/documents/${docId}`;
    const ownerView = (await owner.agent.get(path)).body.document;
    const editorView = (await collaborator.agent.get(path)).body.document;
    expect(ownerView.contentVersion).toMatch(/^[a-f0-9]{32}$/);
    expect(ownerView.contentVersion).toEqual(editorView.contentVersion);
    const draftA = { type: 'doc', attrs: { paperSize: 'letter', fontFamily: 'serif', fontSize: 20 }, content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Owner writing', marks: [{ type: 'bold' }] }] }] };
    const draftB = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Editor writing' }] }] };
    const [a, b] = await Promise.all([
      owner.agent.patch(path).send({ content: draftA, baseContentVersion: ownerView.contentVersion }),
      collaborator.agent.patch(path).send({ content: draftB, baseContentVersion: editorView.contentVersion }),
    ]);
    expect([a.status, b.status].sort()).toEqual([200, 409]);
    const ownerWon = a.status === 200;
    const winner = ownerWon ? draftA : draftB;
    const loser = ownerWon ? draftB : draftA;
    const losingAgent = ownerWon ? collaborator.agent : owner.agent;
    expect((await owner.agent.get(path)).body.document.content).toEqual(winner);
    const copy = await losingAgent.post('/api/documents').send({ title: 'Recovered copy', content: loser });
    expect(copy.status).toBe(201);
    expect(copy.body.document.content).toEqual(loser);
    expect(copy.body.document.role).toBe('owner');
    expect(copy.body.document.id).not.toBe(docId);
    expect((await losingAgent.get(`/api/documents/${copy.body.document.id}`)).body.document.content).toEqual(loser);
    expect((await outsider.agent.get(`/api/documents/${copy.body.document.id}`)).status).toBe(403);
    expect((await losingAgent.get(`/api/documents/${copy.body.document.id}/people`)).body.people).toHaveLength(1);
    expect((await owner.agent.get(path)).body.document.content).toEqual(winner);
  });

  it('requires content version tokens, isolates title edits, and permits safe identical retries', async () => {
    const path = `/api/documents/${docId}`;
    const before = (await owner.agent.get(path)).body.document;
    const missing = await owner.agent.patch(path).send({ content: before.content });
    expect(missing.status).toBe(428);
    const rename = await owner.agent.patch(path).send({ title: 'Renamed' });
    expect(rename.status).toBe(200);
    expect(rename.body.contentVersion).toBe(before.contentVersion);
    const draft = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Retry-safe' }] }] };
    const patch = await owner.agent.patch(path).send({ content: draft, baseContentVersion: before.contentVersion });
    expect(patch.status).toBe(200);
    const repeated = await owner.agent.patch(path).send({ content: draft, baseContentVersion: before.contentVersion });
    expect(repeated.status).toBe(200);
    expect(repeated.body.contentVersion).toBe(patch.body.contentVersion);
    expect((await owner.agent.get(path)).body.document.title).toBe('Renamed');
  });

  it('restores a checkpoint with a fresh content token and blocks a pre-restore stale editor write', async () => {
    const path = `/api/documents/${docId}`;
    const checkpoint = await owner.agent.post(`${path}/versions`).send({});
    expect(checkpoint.status).toBe(201);
    const before = (await owner.agent.get(path)).body.document;
    const changed = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Before restore' }] }] };
    expect((await owner.agent.patch(path).send({ content: changed, baseContentVersion: before.contentVersion })).status).toBe(200);
    const stale = (await collaborator.agent.get(path)).body.document;
    const restore = await owner.agent.post(`${path}/versions/${checkpoint.body.version.id}/restore`).send({});
    expect(restore.status).toBe(200);
    expect(restore.body.document.contentVersion).toEqual(before.contentVersion);
    expect(restore.body.document.content).toEqual(before.content);
    const staleDraft = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Stale write' }] }] };
    expect((await collaborator.agent.patch(path).send({ content: staleDraft, baseContentVersion: stale.contentVersion })).status).toBe(409);
    const recoveryVersions = await owner.agent.get(`${path}/versions`);
    expect(recoveryVersions.body.versions.length).toBeGreaterThanOrEqual(2);
    expect((await owner.agent.get(path)).body.document.content).toEqual(before.content);
  });

  it('rejects malformed or excessive editor documents through the HTTP entry point', async () => {
    const path = `/api/documents/${docId}`;
    const before = (await owner.agent.get(path)).body.document;
    const invalid = { type: 'doc', content: [{ type: 'script', content: [{ type: 'text', text: 'Unknown node' }] }] };
    expect((await owner.agent.patch(path).send({ content: invalid, baseContentVersion: before.contentVersion })).status).toBe(400);
    expect((await owner.agent.post('/api/documents').send({ content: invalid })).status).toBe(400);
    expect((await owner.agent.post('/api/import').send({ filename: 'broken.txt', text: 'bad\0null' })).status).toBe(400);
    expect((await owner.agent.post('/api/import').send({ filename: 'too-many-lines.txt', text: '\n'.repeat(25_000) })).status).toBe(400);
    expect((await owner.agent.get(path)).body.document.content).toEqual(before.content);
  });

  afterAll(async () => {
    const { close } = await vi.importMock<{ close: () => Promise<void> }>('../server/db.js');
    await close();
  });
});

