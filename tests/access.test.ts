import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../server/app';
import { sql } from '../server/db';
import { ensureSeed } from '../server/seed';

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
          content: [{ type: 'text', text: 'Shared editing works. ' }, { type: 'text', text: 'Bold bit.', marks: [{ type: 'strong' }] }],
        },
      ],
    };
    const patch = await collaborator.agent
      .patch(`/api/documents/${docId}`)
      .send({ content: richContent });
    expect(patch.status).toBe(200);

    const reread = await owner.agent.get(`/api/documents/${docId}`);
    expect(reread.status).toBe(200);
    expect(reread.body.document.content).toEqual(richContent);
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

  afterAll(async () => {
    for (const id of createdDocIds) {
      await sql`DELETE FROM documents WHERE id = ${id}`;
    }
  });
});

