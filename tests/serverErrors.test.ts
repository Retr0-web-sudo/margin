import request from 'supertest';
import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest';

vi.mock('../server/db.js', () => ({ sql: vi.fn() }));
import { createApp } from '../server/app.js';
import { sql } from '../server/db.js';

const query = sql as unknown as Mock;
const user = { id: '12345678-1234-1234-1234-123456789abc', name: 'Demo', email: 'demo@example.test' };
const app = createApp();

beforeEach(() => query.mockReset());

describe('API error boundary', () => {
  it('ignores malformed cookie encoding and resolves demo account', async () => {
    query.mockResolvedValueOnce([user]);
    const res = await request(app).get('/api/health').set('Cookie', 'broken=%ZZ; margin_uid=%E0%A4%A');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
    expect(res.headers['cache-control']).toBe('no-store');
  });
  it('returns JSON when an asynchronous database route rejects', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      query.mockResolvedValueOnce([user]).mockRejectedValueOnce(new Error('database failure'));
      const res = await request(app).get('/api/users');
      expect(res.status).toBe(500);
      expect(res.body).toEqual({ error: 'Something went wrong on the server.' });
    } finally { spy.mockRestore(); }
  });
  it('rejects oversized JSON with an explicit 413', async () => {
    const res = await request(app).post('/api/import').send({ filename: 'too-large.txt', text: 'a'.repeat(2*1024*1024+1) });
    expect(res.status).toBe(413);
    expect(res.body).toEqual({ error: 'Request body is too large.' });
    expect(query).not.toHaveBeenCalled();
  });
});
