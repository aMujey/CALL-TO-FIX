import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { api, getCtx, registerCustomer, uniq, uniqMobile, type Ctx } from './helpers.js';

let c: Ctx;
beforeAll(async () => { c = await getCtx(); });
afterAll(async () => { /* app shared across files; closed by process exit */ });

describe('customer registration & login', () => {
  it('registers a customer with a unique customer ID', async () => {
    const { user } = await registerCustomer(c.app);
    expect(user.kind).toBe('CUSTOMER');
    const cust = await c.prisma.customer.findUniqueOrThrow({ where: { id: user.customerId } });
    expect(cust.code).toMatch(/^CUS-\d{5}$/);
  });

  it('rejects duplicate email or mobile', async () => {
    const { body } = await registerCustomer(c.app);
    await api(c.app).post('/api/v1/auth/register').send({ ...body, mobile: uniqMobile() }).expect(409);
    await api(c.app).post('/api/v1/auth/register').send({ ...body, email: `x${uniq()}@example.com` }).expect(409);
  });

  it('validates input on the server', async () => {
    const r = await api(c.app).post('/api/v1/auth/register').send({ name: 'A', mobile: 'abc', email: 'bad', island: '', password: 'short' }).expect(400);
    expect(Object.keys(r.body.fieldErrors)).toEqual(expect.arrayContaining(['name', 'mobile', 'email', 'island', 'password']));
  });

  it('logs in with email or mobile, sets httpOnly cookies for browsers', async () => {
    const { body } = await registerCustomer(c.app);
    const r = await api(c.app).post('/api/v1/auth/login').send({ identifier: body.mobile, password: body.password }).expect(200);
    const cookies = ([] as string[]).concat(r.headers['set-cookie'] ?? []);
    expect(cookies.some((x) => x.startsWith('ctf_at=') && /HttpOnly/i.test(x))).toBe(true);
    expect(r.body.accessToken).toBeUndefined();
    await api(c.app).post('/api/v1/auth/login').send({ identifier: body.email, password: 'wrong-pass1' }).expect(401);
  });

  it('locks the account after 5 failed attempts', async () => {
    const { body } = await registerCustomer(c.app);
    for (let i = 0; i < 5; i++) await api(c.app).post('/api/v1/auth/login').send({ identifier: body.email, password: 'nope12345' }).expect(401);
    const r = await api(c.app).post('/api/v1/auth/login').send({ identifier: body.email, password: body.password }).expect(401);
    expect(r.body.message).toMatch(/Too many attempts/);
  });

  it('rotates refresh tokens and detects reuse', async () => {
    const { refreshToken } = await registerCustomer(c.app);
    const r1 = await api(c.app).post('/api/v1/auth/refresh').set('X-Client', 'mobile').send({ refreshToken }).expect(200);
    expect(r1.body.refreshToken).not.toBe(refreshToken);
    // Re-using the old token revokes the family, so the new one stops working too.
    await api(c.app).post('/api/v1/auth/refresh').set('X-Client', 'mobile').send({ refreshToken }).expect(401);
    await api(c.app).post('/api/v1/auth/refresh').set('X-Client', 'mobile').send({ refreshToken: r1.body.refreshToken }).expect(401);
  });

  it('resets a password with a one-time token', async () => {
    const { body } = await registerCustomer(c.app);
    const f = await api(c.app).post('/api/v1/auth/forgot-password').send({ email: body.email }).expect(200);
    expect(f.body.testToken).toBeDefined();
    await api(c.app).post('/api/v1/auth/reset-password').send({ token: f.body.testToken, password: 'newpass123' }).expect(200);
    await api(c.app).post('/api/v1/auth/reset-password').send({ token: f.body.testToken, password: 'newpass456' }).expect(400);
    await api(c.app).post('/api/v1/auth/login').send({ identifier: body.email, password: 'newpass123' }).expect(200);
    // Unknown emails get the same response.
    const u = await api(c.app).post('/api/v1/auth/forgot-password').send({ email: 'nobody@example.com' }).expect(200);
    expect(u.body.testToken).toBeUndefined();
  });

  it('requires login for protected endpoints', async () => {
    await api(c.app).get('/api/v1/auth/me').expect(401);
    await api(c.app).get('/api/v1/auth/me').set('Authorization', 'Bearer forged.token.value').expect(401);
  });

  it('blocks cookie-authenticated writes from foreign origins (CSRF)', async () => {
    const { body } = await registerCustomer(c.app);
    const login = await api(c.app).post('/api/v1/auth/login').send({ identifier: body.email, password: body.password }).expect(200);
    const cookies = ([] as string[]).concat(login.headers['set-cookie'] ?? []).map((x) => x.split(';')[0]).join('; ');
    await api(c.app).post('/api/v1/notifications/read').set('Cookie', cookies).set('Origin', 'https://evil.example').send({ ids: 'all' }).expect(403);
    await api(c.app).post('/api/v1/notifications/read').set('Cookie', cookies).set('Origin', 'http://localhost:3000').send({ ids: 'all' }).expect(200);
  });
});
