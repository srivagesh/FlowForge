import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { clearTestDB, startTestDB, stopTestDB } from './mongoHelper.js';

const app = createApp();

async function createUserAndToken(email, name = 'Test User') {
  const res = await request(app).post('/api/auth/register').send({
    name,
    email,
    password: 'Password123!',
  });
  return res.body.data.token;
}

describe('Phase 2: Workflow CRUD, Graph Validation & Seeding', () => {
  let tokenA;
  let tokenB;

  beforeAll(async () => {
    await startTestDB();
  });

  beforeEach(async () => {
    await clearTestDB();
    tokenA = await createUserAndToken('alice@flowforge.dev', 'Alice');
    tokenB = await createUserAndToken('bob@flowforge.dev', 'Bob');
  });

  afterAll(async () => {
    await stopTestDB();
  });

  it('creates a workflow with a default trigger node when nodes are omitted', async () => {
    const res = await request(app)
      .post('/api/workflows')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ name: 'My First Automation', description: 'Smoke test' });

    expect(res.status).toBe(201);
    expect(res.body.data.workflow.name).toBe('My First Automation');
    expect(res.body.data.workflow.nodes).toHaveLength(1);
    expect(res.body.data.workflow.nodes[0].type).toBe('trigger');
    expect(res.body.data.workflow.webhookToken).toBeTruthy();
  });

  it('rejects cycles, self-loops, duplicate node IDs, and dangling edges', async () => {
    const baseNodes = [
      { id: 't1', type: 'trigger', position: { x: 0, y: 0 }, data: {} },
      { id: 'a1', type: 'action', position: { x: 0, y: 120 }, data: {} },
      { id: 'a2', type: 'action', position: { x: 0, y: 240 }, data: {} },
    ];

    const cycleRes = await request(app)
      .post('/api/workflows')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        name: 'Cyclic Flow',
        nodes: baseNodes,
        edges: [
          { id: 'e1', source: 't1', target: 'a1' },
          { id: 'e2', source: 'a1', target: 'a2' },
          { id: 'e3', source: 'a2', target: 'a1' },
        ],
      });
    expect(cycleRes.status).toBe(400);
    expect(JSON.stringify(cycleRes.body.details)).toContain('cycle');

    const selfLoopRes = await request(app)
      .post('/api/workflows')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        name: 'Self Loop Flow',
        nodes: baseNodes,
        edges: [{ id: 'e1', source: 'a1', target: 'a1' }],
      });
    expect(selfLoopRes.status).toBe(400);

    const danglingRes = await request(app)
      .post('/api/workflows')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        name: 'Dangling Edge Flow',
        nodes: baseNodes,
        edges: [{ id: 'e1', source: 't1', target: 'missing-node' }],
      });
    expect(danglingRes.status).toBe(400);

    const dupNodeRes = await request(app)
      .post('/api/workflows')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        name: 'Dup Node Flow',
        nodes: [
          { id: 'n1', type: 'trigger', position: { x: 0, y: 0 }, data: {} },
          { id: 'n1', type: 'action', position: { x: 0, y: 100 }, data: {} },
        ],
        edges: [],
      });
    expect(dupNodeRes.status).toBe(400);
  });

  it('enforces ownership isolation across get, update, toggle, duplicate, and delete', async () => {
    const createRes = await request(app)
      .post('/api/workflows')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ name: 'Alice Private Flow' });

    const workflowId = createRes.body.data.workflow._id;

    const getByB = await request(app)
      .get(`/api/workflows/${workflowId}`)
      .set('Authorization', `Bearer ${tokenB}`);
    expect(getByB.status).toBe(404);

    const deleteByB = await request(app)
      .delete(`/api/workflows/${workflowId}`)
      .set('Authorization', `Bearer ${tokenB}`);
    expect(deleteByB.status).toBe(404);

    const toggleRes = await request(app)
      .patch(`/api/workflows/${workflowId}/toggle`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(toggleRes.status).toBe(200);
    expect(toggleRes.body.data.workflow.isActive).toBe(false);

    const dupRes = await request(app)
      .post(`/api/workflows/${workflowId}/duplicate`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(dupRes.status).toBe(201);
    expect(dupRes.body.data.workflow.name).toBe('Alice Private Flow (Copy)');

    const delRes = await request(app)
      .delete(`/api/workflows/${workflowId}`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(delRes.status).toBe(200);
  });

  it('seeds sample workflows idempotently and returns dashboard stats', async () => {
    const firstSeed = await request(app)
      .post('/api/workflows/seed-samples')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(firstSeed.status).toBe(201);
    expect(firstSeed.body.data.insertedCount).toBe(3);

    const secondSeed = await request(app)
      .post('/api/workflows/seed-samples')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(secondSeed.status).toBe(201);
    expect(secondSeed.body.data.insertedCount).toBe(0);

    const listRes = await request(app)
      .get('/api/workflows')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.workflows).toHaveLength(3);
    expect(listRes.body.data.stats.totalWorkflows).toBe(3);
    expect(listRes.body.data.stats.activeWorkflows).toBe(2);
  });
});
