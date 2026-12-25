import request from 'supertest';
import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest';

const mocked = vi.hoisted(() => {
  const query = vi.fn();
  const transaction = vi.fn();
  return { query, transaction, sql: Object.assign(query, { transaction }) };
});
vi.mock('../server/db.js', () => ({ sql: mocked.sql }));
import { createApp } from '../server/app.js';
import { migrateCollaboration } from '../server/collaborationSchema.js';

const app = createApp();
const owner = { id: '11111111-1111-1111-1111-111111111111', name: 'Owner', email: 'owner@example.test' };
const editor = { id: '22222222-2222-2222-2222-222222222222', name: 'Editor', email: 'editor@example.test' };
const viewer = { id: '33333333-3333-3333-3333-333333333333', name: 'Viewer', email: 'viewer@example.test' };
const docId = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
const versionId = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
const commentId = 'cccccccc-cccc-cccc-cccc-cccccccccccc';
const content = { type: 'doc', content: [{ type: 'paragraph' }] };
const doc = { id:docId, owner_id:owner.id, title:'Notes', content, updated_at:'2026-12-25T14:00:00Z', owner_name:owner.name, owner_email:owner.email };
const people = [{...owner,role:'owner'},{...viewer,role:'viewer'}];
const version = {id:versionId,title:'Earlier',content,created_at:'2026-12-25T14:00:00Z',user_id:owner.id,user_name:owner.name,user_email:owner.email};
const comment = {id:commentId,body:'A note',created_at:'2026-12-25T14:00:00Z',user_id:editor.id,user_name:editor.name,user_email:editor.email};
const url = `/api/documents/${docId}`;
const query = mocked.query as Mock;
function cookie(user: typeof owner) { return `margin_uid=${user.id}`; }
function asUser(user: typeof owner, role?: 'editor'|'viewer'|null) {
  query.mockResolvedValueOnce([user]).mockResolvedValueOnce([doc]);
  if (user.id !== owner.id) query.mockResolvedValueOnce(role ? [{role}] : []);
}
function sqlText(callIndex: number) { return (query.mock.calls[callIndex]?.[0] as string[]).join('?'); }

beforeEach(() => { query.mockReset(); mocked.transaction.mockReset(); });

describe('collaboration access model', () => {
  it('returns actual viewer role, not editor, for shared documents', async () => {
    asUser(viewer,'viewer');
    const response = await request(app).get(url).set('Cookie',cookie(viewer));
    expect(response.status).toBe(200);
    expect(response.body.document.role).toBe('viewer');
  });
  it('includes role and preserves shared badge in document summaries', async () => {
    query.mockResolvedValueOnce([viewer]).mockResolvedValueOnce([{ id:docId,title:'Notes',updated_at:doc.updated_at,owner_id:owner.id,owner_name:owner.name,owner_email:owner.email,is_owner:false,role:'viewer' }]);
    const response = await request(app).get('/api/documents?filter=shared').set('Cookie',cookie(viewer));
    expect(response.status).toBe(200);
    expect(response.body.documents[0]).toMatchObject({access:'shared',role:'viewer'});
  });
  it('denies viewer writes to title/content and optional write routes', async () => {
    for (const [method,path,body] of [ ['patch',url,{title:'No'}], ['patch',url,{content}], ['post',`${url}/comments`,{body:'No'}], ['post',`${url}/versions`,{}], ['post',`${url}/versions/${versionId}/restore`,{}] ] as const) {
      query.mockReset(); asUser(viewer,'viewer');
      const response = await request(app)[method](path).set('Cookie',cookie(viewer)).send(body);
      expect(response.status).toBe(403);
      expect(query).toHaveBeenCalledTimes(3);
    }
  });
  it('owner can assign viewer and change existing role via upsert', async () => {
    asUser(owner);query.mockResolvedValueOnce([viewer]).mockResolvedValueOnce([]).mockResolvedValueOnce(people);
    const response = await request(app).post(`${url}/share`).set('Cookie',cookie(owner)).send({userId:viewer.id,role:'viewer'});
    expect(response.status).toBe(200);
    expect(response.body.people[1].role).toBe('viewer');
    expect(sqlText(3)).toContain('DO UPDATE SET role = EXCLUDED.role');
    expect(query.mock.calls[3]).toContain('viewer');
  });
  it('nonowner cannot change roles or revoke access', async () => {
    query.mockResolvedValueOnce([editor]).mockResolvedValueOnce([doc]);
    const response = await request(app).delete(`${url}/share/${viewer.id}`).set('Cookie',cookie(editor));
    expect(response.status).toBe(403); expect(query).toHaveBeenCalledTimes(2);
  });
  it('owner can revoke a share', async () => {
    asUser(owner); query.mockResolvedValueOnce([]).mockResolvedValueOnce([{...owner,role:'owner'}]);
    const response = await request(app).delete(`${url}/share/${viewer.id}`).set('Cookie',cookie(owner));
    expect(response.status).toBe(200);expect(response.body.people).toHaveLength(1);
  });
  it('viewer grant gives actionable 503 while old CHECK remains', async () => {
    asUser(owner);query.mockResolvedValueOnce([viewer]).mockRejectedValueOnce(Object.assign(new Error('old constraint'),{code:'23514'}));
    const response=await request(app).post(`${url}/share`).set('Cookie',cookie(owner)).send({userId:viewer.id,role:'viewer'});
    expect(response.status).toBe(503);
  });
});

describe('presence, comments and versions', () => {
  it('returns scoped heartbeat and UTC timestamp for accessible document', async () => {
    asUser(viewer,'viewer');query.mockResolvedValueOnce([]).mockResolvedValueOnce([{user_id:viewer.id,user_name:viewer.name,user_email:viewer.email,last_seen_at:'2026-12-25T14:00:00Z'}]);
    const response = await request(app).post(`${url}/presence`).set('Cookie',cookie(viewer)).send({});
    expect(response.status).toBe(200);
    expect(response.body.presence[0]).toEqual({user:viewer,lastSeenAt:'2026-12-25T14:00:00.000Z'});
    expect(sqlText(4)).toContain("interval '45 seconds'");
  });
  it('rejects outsider from optional routes before accessing new tables', async () => {
    asUser(viewer,null);
    const response=await request(app).get(`${url}/comments`).set('Cookie',cookie(viewer));
    expect(response.status).toBe(403);expect(query).toHaveBeenCalledTimes(3);
  });
  it('allows editor to add a validated comment', async () => {
    asUser(editor,'editor');query.mockResolvedValueOnce([comment]);
    const response=await request(app).post(`${url}/comments`).set('Cookie',cookie(editor)).send({body:' A note  '});
    expect(response.status).toBe(201);expect(response.body.comment).toMatchObject({id:commentId,author:editor,body:'A note'});
    expect(query.mock.calls[3]).toContain('A note');
  });
  it('rejects oversized comment without insert', async () => {
    asUser(owner);
    const response=await request(app).post(`${url}/comments`).set('Cookie',cookie(owner)).send({body:'X'.repeat(2001)});
    expect(response.status).toBe(400);expect(query).toHaveBeenCalledTimes(2);
  });
  it('owner deletes comment without mutating document content', async () => {
    asUser(owner);query.mockResolvedValueOnce([{id:commentId}]);
    const response=await request(app).delete(`${url}/comments/${commentId}`).set('Cookie',cookie(owner));
    expect(response.status).toBe(204);
  });
  it('creates a checkpoint from persisted content, not submitted body', async () => {
    asUser(editor,'editor');query.mockResolvedValueOnce([version]);
    const response=await request(app).post(`${url}/versions`).set('Cookie',cookie(editor)).send({content:{type:'doc',text:'Ignore'}});
    expect(response.status).toBe(201);expect(response.body.version.content).toEqual(content);
    expect(sqlText(3)).toContain('d.title,d.content');
  });
  it('viewer can read version snapshot but history listing omits content', async () => {
    asUser(viewer,'viewer');query.mockResolvedValueOnce([version]);
    const detail=await request(app).get(`${url}/versions/${versionId}`).set('Cookie',cookie(viewer));
    expect(detail.status).toBe(200);expect(detail.body.version.content).toEqual(content);
    query.mockReset();asUser(viewer,'viewer');query.mockResolvedValueOnce([version]);
    const history=await request(app).get(`${url}/versions`).set('Cookie',cookie(viewer));
    expect(history.status).toBe(200);expect(history.body.versions[0]).not.toHaveProperty('content');
  });
  it('owner restore snapshots previous state and returns restored document in one SQL statement', async () => {
    asUser(owner);query.mockResolvedValueOnce([{...doc,title:'Earlier'}]);
    const response=await request(app).post(`${url}/versions/${versionId}/restore`).set('Cookie',cookie(owner)).send({});
    expect(response.status).toBe(200);expect(response.body.document).toMatchObject({title:'Earlier',role:'owner'});
    expect(sqlText(2)).toContain('prior AS');expect(sqlText(2)).toContain('FOR UPDATE OF d');expect(sqlText(2)).toContain('UPDATE documents');
  });
  it('new endpoint failure due to missing migration is actionable, separate from core reads', async () => {
    asUser(owner);query.mockRejectedValueOnce(Object.assign(new Error('no table'),{code:'42P01'}));
    const response=await request(app).get(`${url}/versions`).set('Cookie',cookie(owner));
    expect(response.status).toBe(503);expect(response.body.error).toContain('database migration');
    query.mockReset();asUser(owner);
    const core=await request(app).get(url).set('Cookie',cookie(owner));
    expect(core.status).toBe(200);
  });
});

describe('explicit collaboration migration contract', () => {
  it('runs all idempotent statements through one explicit transaction', async () => {
    query.mockImplementation((strings: TemplateStringsArray,...values:unknown[])=>({ text: strings.join('?'),values }));
    mocked.transaction.mockResolvedValue([]);
    await migrateCollaboration();
    expect(mocked.transaction).toHaveBeenCalledTimes(1);
    expect(mocked.transaction.mock.calls[0]?.[0]).toHaveLength(7);
    expect(sqlText(0)).toContain('pg_advisory_xact_lock');
    expect(sqlText(1)).toContain("CHECK (role IN ('editor','viewer'))");
    expect(sqlText(2)).toContain('CREATE TABLE IF NOT EXISTS document_presence');
    expect(sqlText(3)).toContain('CREATE TABLE IF NOT EXISTS document_comments');
    expect(sqlText(5)).toContain('CREATE TABLE IF NOT EXISTS document_versions');
  });
});
