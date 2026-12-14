import http from 'node:http';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { Workflow } from '../src/models/Workflow.js';
import { resolveTemplateValue, getValueByPath } from '../src/engine/templateResolver.js';
import { clearTestDB, startTestDB, stopTestDB } from './mongoHelper.js';

const app = createApp();

async function registerUser(email, name = 'Test User') {
  const res = await request(app).post('/api/auth/register').send({
    name,
    email,
    password: 'Password123!',
  });
  return res.body.data;
}

describe('Phase 3: Template Resolver, Execution Engine & Webhooks', () => {
  let mockServer;
  let mockBaseUrl;

  beforeAll(async () => {
    await startTestDB();

    mockServer = http.createServer((req, res) => {
      if (req.url === '/hello') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ greeting: 'Welcome from local API', ok: true }));
        return;
      }
      res.writeHead(404, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Not found' }));
    });

    await new Promise((resolve) => {
      mockServer.listen(0, '127.0.0.1', () => {
        const addr = mockServer.address();
        mockBaseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });
  });

  beforeEach(async () => {
    await clearTestDB();
  });

  afterAll(async () => {
    await new Promise((resolve) => mockServer.close(resolve));
    await stopTestDB();
  });

  it('resolves exact and inline templates and blocks prototype paths', () => {
    const ctx = {
      trigger: { user: { name: 'Megaraj', age: 24 } },
      steps: { 'http-1': { status: 201 } },
    };

    expect(resolveTemplateValue('Hello {{trigger.user.name}}!', ctx)).toBe('Hello Megaraj!');
    expect(resolveTemplateValue('{{steps.http-1.status}}', ctx)).toBe(201);
    expect(getValueByPath(ctx, '__proto__.polluted')).toBeUndefined();
    expect(getValueByPath(ctx, 'trigger.constructor')).toBeUndefined();
  });

  it('executes conditional branching (true and false paths) and skips untaken branch', async () => {
    const { token } = await registerUser('branch@flowforge.dev');

    const createRes = await request(app)
      .post('/api/workflows')
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: 'Branching Flow',
        nodes: [
          {
            id: 't1',
            type: 'trigger',
            position: { x: 0, y: 0 },
            data: { label: 'Trigger' },
          },
          {
            id: 'c1',
            type: 'condition',
            position: { x: 0, y: 100 },
            data: {
              label: 'Check Plan',
              field: 'trigger.plan',
              operator: 'equals',
              value: 'pro',
            },
          },
          {
            id: 'd1',
            type: 'delay',
            position: { x: -100, y: 200 },
            data: { label: 'Tiny Delay', durationMs: 20 },
          },
          {
            id: 'a-true',
            type: 'action',
            position: { x: -100, y: 300 },
            data: {
              label: 'Pro Action',
              actionType: 'transform',
              message: 'Pro tier for {{trigger.name}}',
            },
          },
          {
            id: 'a-false',
            type: 'action',
            position: { x: 100, y: 200 },
            data: {
              label: 'Free Action',
              actionType: 'log',
              message: 'Free tier for {{trigger.name}}',
            },
          },
        ],
        edges: [
          { id: 'e1', source: 't1', target: 'c1' },
          { id: 'e2', source: 'c1', sourceHandle: 'true', target: 'd1' },
          { id: 'e3', source: 'd1', target: 'a-true' },
          { id: 'e4', source: 'c1', sourceHandle: 'false', target: 'a-false' },
        ],
      });

    const workflowId = createRes.body.data.workflow._id;

    // Run TRUE branch
    const proRun = await request(app)
      .post(`/api/workflows/${workflowId}/execute`)
      .set('Authorization', `Bearer ${token}`)
      .send({ payload: { plan: 'pro', name: 'Sri' }, sync: true });

    expect(proRun.status).toBe(200);
    const proExec = proRun.body.data.execution;
    expect(proExec.status).toBe('success');
    const proSteps = Object.fromEntries(proExec.steps.map((s) => [s.nodeId, s]));
    expect(proSteps['a-true'].status).toBe('success');
    expect(proSteps['a-true'].output.message).toBe('Pro tier for Sri');
    expect(proSteps['a-false'].status).toBe('skipped');

    // Run FALSE branch
    const freeRun = await request(app)
      .post(`/api/workflows/${workflowId}/execute`)
      .set('Authorization', `Bearer ${token}`)
      .send({ payload: { plan: 'free', name: 'Sam' }, sync: true });

    expect(freeRun.status).toBe(200);
    const freeExec = freeRun.body.data.execution;
    expect(freeExec.status).toBe('success');
    const freeSteps = Object.fromEntries(freeExec.steps.map((s) => [s.nodeId, s]));
    expect(freeSteps['a-false'].status).toBe('success');
    expect(freeSteps['d1'].status).toBe('skipped');
    expect(freeSteps['a-true'].status).toBe('skipped');
  });

  it('executes HTTP Request node and passes response into downstream Action node', async () => {
    const { token } = await registerUser('http@flowforge.dev');

    const createRes = await request(app)
      .post('/api/workflows')
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: 'HTTP Chain Flow',
        nodes: [
          { id: 't1', type: 'trigger', position: { x: 0, y: 0 }, data: {} },
          {
            id: 'http-1',
            type: 'httpRequest',
            position: { x: 0, y: 120 },
            data: { label: 'Call Local API', method: 'GET', url: `${mockBaseUrl}/hello` },
          },
          {
            id: 'a1',
            type: 'action',
            position: { x: 0, y: 240 },
            data: {
              label: 'Summarize',
              actionType: 'log',
              message: 'API said: {{steps.http-1.data.greeting}}',
            },
          },
        ],
        edges: [
          { id: 'e1', source: 't1', target: 'http-1' },
          { id: 'e2', source: 'http-1', target: 'a1' },
        ],
      });

    const workflowId = createRes.body.data.workflow._id;
    const runRes = await request(app)
      .post(`/api/workflows/${workflowId}/execute`)
      .set('Authorization', `Bearer ${token}`)
      .send({ sync: true });

    expect(runRes.status).toBe(200);
    const exec = runRes.body.data.execution;
    expect(exec.status).toBe('success');
    const stepMap = Object.fromEntries(exec.steps.map((s) => [s.nodeId, s]));
    expect(stepMap['http-1'].output.status).toBe(200);
    expect(stepMap['a1'].output.message).toBe('API said: Welcome from local API');
  });

  it('captures node failure, skips downstream nodes, and updates workflow failure stats', async () => {
    const { token } = await registerUser('fail@flowforge.dev');

    const createRes = await request(app)
      .post('/api/workflows')
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: 'Failure Flow',
        nodes: [
          { id: 't1', type: 'trigger', position: { x: 0, y: 0 }, data: {} },
          {
            id: 'h1',
            type: 'httpRequest',
            position: { x: 0, y: 100 },
            data: { label: 'Bad URL', method: 'GET', url: 'ftp://invalid.example.com' },
          },
          {
            id: 'a1',
            type: 'action',
            position: { x: 0, y: 200 },
            data: { label: 'Never Runs', actionType: 'log', message: 'should skip' },
          },
        ],
        edges: [
          { id: 'e1', source: 't1', target: 'h1' },
          { id: 'e2', source: 'h1', target: 'a1' },
        ],
      });

    const workflowId = createRes.body.data.workflow._id;
    const runRes = await request(app)
      .post(`/api/workflows/${workflowId}/execute`)
      .set('Authorization', `Bearer ${token}`)
      .send({ sync: true });

    expect(runRes.status).toBe(200);
    const exec = runRes.body.data.execution;
    expect(exec.status).toBe('failed');
    expect(exec.error).toContain('Unsupported URL protocol');

    const stepMap = Object.fromEntries(exec.steps.map((s) => [s.nodeId, s]));
    expect(stepMap.h1.status).toBe('failed');
    expect(stepMap.a1.status).toBe('skipped');

    const updatedWf = await Workflow.findById(workflowId);
    expect(updatedWf.stats.totalRuns).toBe(1);
    expect(updatedWf.stats.failedRuns).toBe(1);
  });

  it('triggers active workflow via public webhook and rejects inactive workflows', async () => {
    const { token } = await registerUser('webhook@flowforge.dev');

    const createRes = await request(app)
      .post('/api/workflows')
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: 'Webhook Flow',
        isActive: false,
        nodes: [
          { id: 't1', type: 'trigger', position: { x: 0, y: 0 }, data: { triggerType: 'webhook' } },
          {
            id: 'a1',
            type: 'action',
            position: { x: 0, y: 120 },
            data: { label: 'Handle Event', actionType: 'log', message: 'Got {{trigger.body.event}}' },
          },
        ],
        edges: [{ id: 'e1', source: 't1', target: 'a1' }],
      });

    const wf = createRes.body.data.workflow;

    // Inactive -> 409
    const inactiveRes = await request(app)
      .post(`/api/webhooks/${wf._id}/${wf.webhookToken}`)
      .send({ event: 'order.created' });
    expect(inactiveRes.status).toBe(409);

    // Bad token -> 404
    const badTokenRes = await request(app)
      .post(`/api/webhooks/${wf._id}/wrong-token`)
      .send({ event: 'order.created' });
    expect(badTokenRes.status).toBe(404);

    // Activate workflow
    await request(app)
      .patch(`/api/workflows/${wf._id}/toggle`)
      .set('Authorization', `Bearer ${token}`);

    const okWebhookRes = await request(app)
      .post(`/api/webhooks/${wf._id}/${wf.webhookToken}`)
      .send({ event: 'order.created' });
    expect(okWebhookRes.status).toBe(202);
    const executionId = okWebhookRes.body.data.executionId;

    // Wait briefly for async in-process execution to finish
    let execData;
    for (let i = 0; i < 20; i += 1) {
      const detail = await request(app)
        .get(`/api/executions/${executionId}`)
        .set('Authorization', `Bearer ${token}`);
      execData = detail.body.data.execution;
      if (execData.status === 'success' || execData.status === 'failed') break;
      await new Promise((r) => setTimeout(r, 30));
    }

    expect(execData.status).toBe('success');
    expect(execData.triggerType).toBe('webhook');
    const stepMap = Object.fromEntries(execData.steps.map((s) => [s.nodeId, s]));
    expect(stepMap.a1.output.message).toBe('Got order.created');

    const listExecs = await request(app)
      .get('/api/executions')
      .set('Authorization', `Bearer ${token}`);
    expect(listExecs.status).toBe(200);
    expect(listExecs.body.data.executions).toHaveLength(1);
  });
});
