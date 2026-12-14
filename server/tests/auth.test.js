import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { clearTestDB, startTestDB, stopTestDB } from './mongoHelper.js';

const app = createApp();

describe('Phase 1: Health & Auth API', () => {
  beforeAll(async () => {
    await startTestDB();
  });

  beforeEach(async () => {
    await clearTestDB();
  });

  afterAll(async () => {
    await stopTestDB();
  });

  it('GET /api/health returns service status', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.service).toBe('flowforge-server');
  });

  it('POST /api/auth/register creates a user, hashes password, and returns JWT', async () => {
    const res = await request(app).post('/api/auth/register').send({
      name: 'Megaraj Srivagesh',
      email: 'Srivagesh@Example.com',
      password: 'Password123!',
    });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.token).toBeTruthy();
    expect(res.body.data.user.email).toBe('srivagesh@example.com');
    expect(res.body.data.user.password).toBeUndefined();
  });

  it('POST /api/auth/register rejects invalid payload and duplicate email', async () => {
    const invalidRes = await request(app).post('/api/auth/register').send({
      name: 'A',
      email: 'not-an-email',
      password: '123',
    });
    expect(invalidRes.status).toBe(400);
    expect(invalidRes.body.details.length).toBeGreaterThanOrEqual(3);

    await request(app).post('/api/auth/register').send({
      name: 'Megaraj Srivagesh',
      email: 'dup@example.com',
      password: 'Password123!',
    });

    const dupRes = await request(app).post('/api/auth/register').send({
      name: 'Another User',
      email: 'dup@example.com',
      password: 'Password123!',
    });
    expect(dupRes.status).toBe(409);
  });

  it('POST /api/auth/login authenticates valid credentials and rejects bad password', async () => {
    await request(app).post('/api/auth/register').send({
      name: 'Megaraj Srivagesh',
      email: 'login@example.com',
      password: 'Password123!',
    });

    const badRes = await request(app).post('/api/auth/login').send({
      email: 'login@example.com',
      password: 'WrongPassword!',
    });
    expect(badRes.status).toBe(401);

    const okRes = await request(app).post('/api/auth/login').send({
      email: 'login@example.com',
      password: 'Password123!',
    });
    expect(okRes.status).toBe(200);
    expect(okRes.body.data.token).toBeTruthy();
  });

  it('GET /api/auth/me requires valid JWT and returns current user', async () => {
    const unauthRes = await request(app).get('/api/auth/me');
    expect(unauthRes.status).toBe(401);

    const regRes = await request(app).post('/api/auth/register').send({
      name: 'Megaraj Srivagesh',
      email: 'me@example.com',
      password: 'Password123!',
    });

    const meRes = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${regRes.body.data.token}`);

    expect(meRes.status).toBe(200);
    expect(meRes.body.data.user.email).toBe('me@example.com');
  });
});
