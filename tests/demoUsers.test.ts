import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
const mocked = vi.hoisted(() => {
  const sql = vi.fn(); const transaction = vi.fn();
  return { sql: Object.assign(sql, {transaction}), transaction };
});
vi.mock('../server/db.js', () => ({ sql: mocked.sql }));
import { createApp } from '../server/app.js';
const app=createApp();
const seeded={id:'11111111-1111-1111-1111-111111111111',name:'Seeded',email:'seeded@example.test'};
const user={id:'22222222-2222-2222-2222-222222222222',name:'Prince',email:'demo-aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa@example.test'};
beforeEach(()=>{mocked.sql.mockReset();mocked.transaction.mockReset();});
describe('optional simulated account creation',()=>{
  it('validates blank/short/long/control names without starting creation transaction',async()=>{
    for(const name of [undefined,' ','x','a'.repeat(61),'bad\u0000name','a\nb','bad\u202ename']){
      mocked.sql.mockResolvedValueOnce([seeded]);
      expect((await request(app).post('/api/auth/demo-users').send({name})).status).toBe(400);
    }
    expect(mocked.transaction).not.toHaveBeenCalled();
  });
  it('trims name, ignores supplied identity/credentials and selects synthetic user cookie',async()=>{
    mocked.sql.mockResolvedValueOnce([seeded]);
    mocked.sql.mockImplementation((strings:TemplateStringsArray,...values:unknown[])=>({text:strings.join('?'),values}));
    mocked.transaction.mockResolvedValueOnce([[],[user]]);
    const res=await request(app).post('/api/auth/demo-users').send({name:'  Prince  ',email:'malicious@example.com',password:'not used'});
    expect(res.status).toBe(201);expect(res.body.user).toEqual(user);
    expect(res.headers['set-cookie'][0]).toContain(`margin_uid=${user.id}`);
    expect(res.headers['set-cookie'][0]).toContain('HttpOnly');
    const [statements,options]=mocked.transaction.mock.calls[0];
    expect(options).toEqual({isolationLevel:'ReadCommitted'});
    expect(statements).toHaveLength(2);
    expect(statements[0].text).toContain('pg_advisory_xact_lock');
    expect(statements[1].text).toContain("'demo-' || gen_random_uuid()::text || '@example.test'");
    expect(statements[1].text).toContain('< 50');
    expect(statements[1].values).toEqual(['Prince']);
  });
  it('returns 409 when demo capacity is reached',async()=>{
    mocked.sql.mockResolvedValueOnce([seeded]);mocked.transaction.mockResolvedValueOnce([[],[]]);
    const res=await request(app).post('/api/auth/demo-users').send({name:'Valid name'});
    expect(res.status).toBe(409);expect(res.body.error).toContain('limit reached');
  });
});
