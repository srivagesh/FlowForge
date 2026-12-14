import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { Pool } from 'pg';
import { getPostgresConnectionString } from '../config/env.js';

let poolInstance = null;
let schemaInitPromise = null;

function generateId() {
  return crypto.randomBytes(12).toString('hex');
}

function getPool() {
  if (poolInstance) return poolInstance;
  const rawConn = getPostgresConnectionString();
  if (!rawConn) {
    throw new Error('POSTGRES_URL is required for PostgreSQL store.');
  }

  // Strip sslmode from URL if present so explicit ssl config controls TLS cleanly
  const cleanUrl = rawConn.replace(/([?&])sslmode=[^&]+&?/i, '$1').replace(/[?&]$/, '');

  poolInstance = new Pool({
    connectionString: cleanUrl,
    max: 5,
    idleTimeoutMillis: 20000,
    connectionTimeoutMillis: 10000,
    ssl: { rejectUnauthorized: false },
  });

  return poolInstance;
}

export async function ensurePostgresSchema() {
  if (schemaInitPromise) return schemaInitPromise;
  const pool = getPool();

  schemaInitPromise = (async () => {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS public.ff_users (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        email TEXT UNIQUE NOT NULL,
        password_hash TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'user',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS public.ff_workflows (
        id TEXT PRIMARY KEY,
        owner_id TEXT NOT NULL REFERENCES public.ff_users(id) ON DELETE CASCADE,
        name TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        is_active BOOLEAN NOT NULL DEFAULT TRUE,
        webhook_token TEXT UNIQUE,
        nodes JSONB NOT NULL DEFAULT '[]'::jsonb,
        edges JSONB NOT NULL DEFAULT '[]'::jsonb,
        stats JSONB NOT NULL DEFAULT '{"totalRuns":0,"successRuns":0,"failedRuns":0,"lastRunAt":null}'::jsonb,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS public.ff_executions (
        id TEXT PRIMARY KEY,
        workflow_id TEXT NOT NULL REFERENCES public.ff_workflows(id) ON DELETE CASCADE,
        owner_id TEXT NOT NULL REFERENCES public.ff_users(id) ON DELETE CASCADE,
        workflow_name TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'queued',
        trigger_type TEXT NOT NULL DEFAULT 'manual',
        trigger_payload JSONB NOT NULL DEFAULT '{}'::jsonb,
        queue_driver TEXT NOT NULL DEFAULT 'in-process',
        steps JSONB NOT NULL DEFAULT '[]'::jsonb,
        logs JSONB NOT NULL DEFAULT '[]'::jsonb,
        started_at TIMESTAMPTZ,
        finished_at TIMESTAMPTZ,
        duration_ms INTEGER NOT NULL DEFAULT 0,
        error TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE INDEX IF NOT EXISTS idx_ff_workflows_owner_updated
        ON public.ff_workflows(owner_id, updated_at DESC);
      CREATE INDEX IF NOT EXISTS idx_ff_executions_owner_created
        ON public.ff_executions(owner_id, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_ff_executions_workflow_created
        ON public.ff_executions(workflow_id, created_at DESC);

      ALTER TABLE public.ff_users ENABLE ROW LEVEL SECURITY;
      ALTER TABLE public.ff_workflows ENABLE ROW LEVEL SECURITY;
      ALTER TABLE public.ff_executions ENABLE ROW LEVEL SECURITY;
    `);
  })().catch((err) => {
    schemaInitPromise = null;
    throw err;
  });

  return schemaInitPromise;
}

export async function checkPostgresHealth() {
  const pool = getPool();
  await ensurePostgresSchema();
  await pool.query('SELECT 1');
  return true;
}

function mapUserRow(row, includePassword = false) {
  if (!row) return null;
  const mapped = {
    _id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
  if (includePassword) {
    mapped.password = row.password_hash;
  }
  return mapped;
}

function mapWorkflowRow(row) {
  if (!row) return null;
  return {
    _id: row.id,
    owner: row.owner_id,
    name: row.name,
    description: row.description,
    isActive: row.is_active,
    webhookToken: row.webhook_token,
    nodes: row.nodes || [],
    edges: row.edges || [],
    stats: row.stats || { totalRuns: 0, successRuns: 0, failedRuns: 0, lastRunAt: null },
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapExecutionRow(row, includeTriggerPayload = true) {
  if (!row) return null;
  const mapped = {
    _id: row.id,
    workflow: row.workflow_id,
    owner: row.owner_id,
    workflowName: row.workflow_name,
    status: row.status,
    triggerType: row.trigger_type,
    queueDriver: row.queue_driver,
    steps: row.steps || [],
    logs: row.logs || [],
    startedAt: row.started_at,
    finishedAt: row.finished_at,
    durationMs: row.duration_ms,
    error: row.error,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
  if (includeTriggerPayload) {
    mapped.triggerPayload = row.trigger_payload || {};
  }
  return mapped;
}

export const postgresStore = {
  driverName: 'supabase-postgres',

  users: {
    async findByEmail(email, { includePassword = false } = {}) {
      await ensurePostgresSchema();
      const { rows } = await getPool().query(
        'SELECT * FROM public.ff_users WHERE email = $1 LIMIT 1',
        [String(email).toLowerCase().trim()]
      );
      return mapUserRow(rows[0], includePassword);
    },
    async findById(id) {
      await ensurePostgresSchema();
      const { rows } = await getPool().query(
        'SELECT * FROM public.ff_users WHERE id = $1 LIMIT 1',
        [String(id)]
      );
      return mapUserRow(rows[0], false);
    },
    async create({ name, email, password }) {
      await ensurePostgresSchema();
      const id = generateId();
      const normalizedEmail = String(email).toLowerCase().trim();
      const passwordHash = await bcrypt.hash(password, await bcrypt.genSalt(10));
      try {
        const { rows } = await getPool().query(
          `INSERT INTO public.ff_users (id, name, email, password_hash)
           VALUES ($1, $2, $3, $4)
           RETURNING *`,
          [id, name.trim(), normalizedEmail, passwordHash]
        );
        return mapUserRow(rows[0], false);
      } catch (err) {
        if (err.code === '23505') {
          const dupErr = new Error('Duplicate email');
          dupErr.code = 11000;
          dupErr.keyPattern = { email: 1 };
          throw dupErr;
        }
        throw err;
      }
    },
    async comparePassword(user, candidate) {
      return bcrypt.compare(candidate, user.password);
    },
  },

  workflows: {
    async listByOwner(ownerId, { search = '', status } = {}) {
      await ensurePostgresSchema();
      const conditions = ['owner_id = $1'];
      const params = [String(ownerId)];

      if (search) {
        params.push(`%${search}%`);
        conditions.push(`name ILIKE $${params.length}`);
      }
      if (status === 'active') {
        conditions.push('is_active = TRUE');
      } else if (status === 'inactive') {
        conditions.push('is_active = FALSE');
      }

      const pool = getPool();
      const [filteredRes, countsRes] = await Promise.all([
        pool.query(
          `SELECT * FROM public.ff_workflows
           WHERE ${conditions.join(' AND ')}
           ORDER BY updated_at DESC`,
          params
        ),
        pool.query(
          `SELECT COUNT(*)::int AS total,
                  COUNT(*) FILTER (WHERE is_active = TRUE)::int AS active
           FROM public.ff_workflows
           WHERE owner_id = $1`,
          [String(ownerId)]
        ),
      ]);

      return {
        workflows: filteredRes.rows.map(mapWorkflowRow),
        totalCount: countsRes.rows[0]?.total || 0,
        activeCount: countsRes.rows[0]?.active || 0,
      };
    },
    async findByIdForOwner(id, ownerId) {
      await ensurePostgresSchema();
      const { rows } = await getPool().query(
        'SELECT * FROM public.ff_workflows WHERE id = $1 AND owner_id = $2 LIMIT 1',
        [String(id), String(ownerId)]
      );
      return mapWorkflowRow(rows[0]);
    },
    async findByIdForWebhook(id) {
      await ensurePostgresSchema();
      const { rows } = await getPool().query(
        'SELECT * FROM public.ff_workflows WHERE id = $1 LIMIT 1',
        [String(id)]
      );
      return mapWorkflowRow(rows[0]);
    },
    async findById(id) {
      await ensurePostgresSchema();
      const { rows } = await getPool().query(
        'SELECT * FROM public.ff_workflows WHERE id = $1 LIMIT 1',
        [String(id)]
      );
      return mapWorkflowRow(rows[0]);
    },
    async create(ownerId, data) {
      await ensurePostgresSchema();
      const id = generateId();
      const webhookToken = crypto.randomBytes(16).toString('hex');
      const stats = data.stats || {
        totalRuns: 0,
        successRuns: 0,
        failedRuns: 0,
        lastRunAt: null,
      };

      const { rows } = await getPool().query(
        `INSERT INTO public.ff_workflows
          (id, owner_id, name, description, is_active, webhook_token, nodes, edges, stats)
         VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8::jsonb, $9::jsonb)
         RETURNING *`,
        [
          id,
          String(ownerId),
          data.name,
          data.description || '',
          data.isActive ?? true,
          webhookToken,
          JSON.stringify(data.nodes || []),
          JSON.stringify(data.edges || []),
          JSON.stringify(stats),
        ]
      );
      return mapWorkflowRow(rows[0]);
    },
    async updateForOwner(id, ownerId, patch) {
      await ensurePostgresSchema();
      const existing = await this.findByIdForOwner(id, ownerId);
      if (!existing) return null;

      const nextName = patch.name !== undefined ? patch.name : existing.name;
      const nextDesc = patch.description !== undefined ? patch.description : existing.description;
      const nextActive = patch.isActive !== undefined ? patch.isActive : existing.isActive;
      const nextNodes = patch.nodes !== undefined ? patch.nodes : existing.nodes;
      const nextEdges = patch.edges !== undefined ? patch.edges : existing.edges;

      const { rows } = await getPool().query(
        `UPDATE public.ff_workflows
         SET name = $3,
             description = $4,
             is_active = $5,
             nodes = $6::jsonb,
             edges = $7::jsonb,
             updated_at = NOW()
         WHERE id = $1 AND owner_id = $2
         RETURNING *`,
        [
          String(id),
          String(ownerId),
          nextName,
          nextDesc,
          nextActive,
          JSON.stringify(nextNodes),
          JSON.stringify(nextEdges),
        ]
      );
      return mapWorkflowRow(rows[0]);
    },
    async deleteForOwner(id, ownerId) {
      await ensurePostgresSchema();
      const { rowCount } = await getPool().query(
        'DELETE FROM public.ff_workflows WHERE id = $1 AND owner_id = $2',
        [String(id), String(ownerId)]
      );
      return rowCount > 0;
    },
    async insertManyForOwner(ownerId, items) {
      const created = [];
      for (const item of items) {
        created.push(await this.create(ownerId, item));
      }
      return created;
    },
    async incrementStats(workflowId, { success, finishedAt }) {
      await ensurePostgresSchema();
      const wf = await this.findById(workflowId);
      if (!wf) return;
      const stats = wf.stats || { totalRuns: 0, successRuns: 0, failedRuns: 0, lastRunAt: null };
      const updatedStats = {
        totalRuns: (stats.totalRuns || 0) + 1,
        successRuns: (stats.successRuns || 0) + (success ? 1 : 0),
        failedRuns: (stats.failedRuns || 0) + (success ? 0 : 1),
        lastRunAt: finishedAt instanceof Date ? finishedAt.toISOString() : finishedAt,
      };
      await getPool().query(
        'UPDATE public.ff_workflows SET stats = $2::jsonb WHERE id = $1',
        [String(workflowId), JSON.stringify(updatedStats)]
      );
    },
  },

  executions: {
    async listByOwner(ownerId, { workflowId, status, page = 1, limit = 25 } = {}) {
      await ensurePostgresSchema();
      const conditions = ['owner_id = $1'];
      const params = [String(ownerId)];

      if (workflowId) {
        params.push(String(workflowId));
        conditions.push(`workflow_id = $${params.length}`);
      }
      if (status && ['queued', 'running', 'success', 'failed'].includes(status)) {
        params.push(status);
        conditions.push(`status = $${params.length}`);
      }

      const whereSql = conditions.join(' AND ');
      const offset = (page - 1) * limit;
      const pool = getPool();

      const [rowsRes, countRes] = await Promise.all([
        pool.query(
          `SELECT id, workflow_id, owner_id, workflow_name, status, trigger_type, queue_driver,
                  steps, logs, started_at, finished_at, duration_ms, error, created_at, updated_at
           FROM public.ff_executions
           WHERE ${whereSql}
           ORDER BY created_at DESC
           LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
          [...params, limit, offset]
        ),
        pool.query(`SELECT COUNT(*)::int AS total FROM public.ff_executions WHERE ${whereSql}`, params),
      ]);

      return {
        executions: rowsRes.rows.map((r) => mapExecutionRow(r, false)),
        total: countRes.rows[0]?.total || 0,
      };
    },
    async getSummaryByOwner(ownerId) {
      await ensurePostgresSchema();
      const pool = getPool();
      const [recentRes, countsRes] = await Promise.all([
        pool.query(
          `SELECT id, workflow_id, owner_id, workflow_name, status, trigger_type, duration_ms, created_at
           FROM public.ff_executions
           WHERE owner_id = $1
           ORDER BY created_at DESC
           LIMIT 5`,
          [String(ownerId)]
        ),
        pool.query(
          `SELECT status, COUNT(*)::int AS count
           FROM public.ff_executions
           WHERE owner_id = $1
           GROUP BY status`,
          [String(ownerId)]
        ),
      ]);

      const statusCounts = countsRes.rows.reduce(
        (acc, r) => {
          acc[r.status] = r.count;
          return acc;
        },
        { queued: 0, running: 0, success: 0, failed: 0 }
      );

      return {
        recentExecutions: recentRes.rows.map((r) => ({
          _id: r.id,
          workflow: r.workflow_id,
          workflowName: r.workflow_name,
          status: r.status,
          triggerType: r.trigger_type,
          durationMs: r.duration_ms,
          createdAt: r.created_at,
        })),
        statusCounts,
      };
    },
    async findByIdForOwner(id, ownerId) {
      await ensurePostgresSchema();
      const { rows } = await getPool().query(
        'SELECT * FROM public.ff_executions WHERE id = $1 AND owner_id = $2 LIMIT 1',
        [String(id), String(ownerId)]
      );
      return mapExecutionRow(rows[0], true);
    },
    async findById(id) {
      await ensurePostgresSchema();
      const { rows } = await getPool().query(
        'SELECT * FROM public.ff_executions WHERE id = $1 LIMIT 1',
        [String(id)]
      );
      return mapExecutionRow(rows[0], true);
    },
    async create(data) {
      await ensurePostgresSchema();
      const id = generateId();
      const { rows } = await getPool().query(
        `INSERT INTO public.ff_executions
          (id, workflow_id, owner_id, workflow_name, status, trigger_type, trigger_payload, queue_driver, steps, logs)
         VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8, $9::jsonb, $10::jsonb)
         RETURNING *`,
        [
          id,
          String(data.workflow),
          String(data.owner),
          data.workflowName,
          data.status || 'queued',
          data.triggerType || 'manual',
          JSON.stringify(data.triggerPayload || {}),
          data.queueDriver || 'in-process',
          JSON.stringify(data.steps || []),
          JSON.stringify(data.logs || []),
        ]
      );
      return mapExecutionRow(rows[0], true);
    },
    async updateById(id, patch) {
      await ensurePostgresSchema();
      const fields = [];
      const values = [String(id)];

      const map = {
        status: ['status', false],
        steps: ['steps', true],
        logs: ['logs', true],
        startedAt: ['started_at', false],
        finishedAt: ['finished_at', false],
        durationMs: ['duration_ms', false],
        error: ['error', false],
      };

      for (const [key, [col, isJson]] of Object.entries(map)) {
        if (patch[key] !== undefined) {
          values.push(isJson ? JSON.stringify(patch[key]) : patch[key]);
          fields.push(isJson ? `${col} = $${values.length}::jsonb` : `${col} = $${values.length}`);
        }
      }

      if (!fields.length) return this.findById(id);
      fields.push('updated_at = NOW()');

      const { rows } = await getPool().query(
        `UPDATE public.ff_executions SET ${fields.join(', ')} WHERE id = $1 RETURNING *`,
        values
      );
      return mapExecutionRow(rows[0], true);
    },
  },
};
