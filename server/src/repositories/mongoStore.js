import { User } from '../models/User.js';
import { Workflow } from '../models/Workflow.js';
import { Execution } from '../models/Execution.js';

function toPlain(doc) {
  if (!doc) return null;
  const obj = doc.toJSON ? doc.toJSON() : doc;
  return {
    ...obj,
    _id: String(obj._id),
    ...(obj.owner ? { owner: String(obj.owner) } : {}),
    ...(obj.workflow ? { workflow: String(obj.workflow) } : {}),
  };
}

export const mongoStore = {
  driverName: 'mongodb',

  users: {
    async findByEmail(email, { includePassword = false } = {}) {
      const q = User.findOne({ email: String(email).toLowerCase().trim() });
      if (includePassword) q.select('+password');
      const user = await q;
      if (!user) return null;
      return includePassword ? user : toPlain(user);
    },
    async findById(id) {
      const user = await User.findById(id);
      return toPlain(user);
    },
    async create({ name, email, password }) {
      const user = await User.create({ name, email, password });
      return toPlain(user);
    },
    async comparePassword(userDoc, candidate) {
      return userDoc.comparePassword(candidate);
    },
  },

  workflows: {
    async listByOwner(ownerId, { search = '', status } = {}) {
      const filter = { owner: ownerId };
      if (search) {
        filter.name = { $regex: search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' };
      }
      if (status === 'active') filter.isActive = true;
      else if (status === 'inactive') filter.isActive = false;

      const [workflows, allOwned] = await Promise.all([
        Workflow.find(filter).sort({ updatedAt: -1 }),
        Workflow.find({ owner: ownerId }).select('isActive'),
      ]);

      return {
        workflows: workflows.map(toPlain),
        totalCount: allOwned.length,
        activeCount: allOwned.filter((w) => w.isActive).length,
      };
    },
    async findByIdForOwner(id, ownerId) {
      const wf = await Workflow.findOne({ _id: id, owner: ownerId });
      return toPlain(wf);
    },
    async findByIdForWebhook(id) {
      const wf = await Workflow.findById(id);
      return toPlain(wf);
    },
    async findById(id) {
      const wf = await Workflow.findById(id);
      return toPlain(wf);
    },
    async create(ownerId, data) {
      const wf = await Workflow.create({ ...data, owner: ownerId });
      return toPlain(wf);
    },
    async updateForOwner(id, ownerId, patch) {
      const wf = await Workflow.findOne({ _id: id, owner: ownerId });
      if (!wf) return null;
      for (const [k, v] of Object.entries(patch)) {
        if (v !== undefined) wf[k] = v;
      }
      await wf.save();
      return toPlain(wf);
    },
    async deleteForOwner(id, ownerId) {
      const wf = await Workflow.findOneAndDelete({ _id: id, owner: ownerId });
      if (!wf) return false;
      await Execution.deleteMany({ workflow: wf._id, owner: ownerId });
      return true;
    },
    async insertManyForOwner(ownerId, items) {
      if (!items.length) return [];
      const created = await Workflow.insertMany(items.map((item) => ({ ...item, owner: ownerId })));
      return created.map(toPlain);
    },
    async incrementStats(workflowId, { success, finishedAt }) {
      await Workflow.findByIdAndUpdate(workflowId, {
        $inc: {
          'stats.totalRuns': 1,
          ...(success ? { 'stats.successRuns': 1 } : { 'stats.failedRuns': 1 }),
        },
        $set: { 'stats.lastRunAt': finishedAt },
      });
    },
  },

  executions: {
    async listByOwner(ownerId, { workflowId, status, page = 1, limit = 25 } = {}) {
      const filter = { owner: ownerId };
      if (workflowId) filter.workflow = workflowId;
      if (status && ['queued', 'running', 'success', 'failed'].includes(status)) {
        filter.status = status;
      }

      const [executions, total] = await Promise.all([
        Execution.find(filter)
          .sort({ createdAt: -1 })
          .skip((page - 1) * limit)
          .limit(limit)
          .select('-triggerPayload'),
        Execution.countDocuments(filter),
      ]);

      return { executions: executions.map(toPlain), total };
    },
    async getSummaryByOwner(ownerId) {
      const [recentExecutions, executionStatsAgg] = await Promise.all([
        Execution.find({ owner: ownerId })
          .sort({ createdAt: -1 })
          .limit(5)
          .select('workflow workflowName status triggerType durationMs createdAt'),
        Execution.aggregate([
          { $match: { owner: ownerId } },
          { $group: { _id: '$status', count: { $sum: 1 } } },
        ]),
      ]);

      const statusCounts = executionStatsAgg.reduce(
        (acc, item) => {
          acc[item._id] = item.count;
          return acc;
        },
        { queued: 0, running: 0, success: 0, failed: 0 }
      );

      return { recentExecutions: recentExecutions.map(toPlain), statusCounts };
    },
    async findByIdForOwner(id, ownerId) {
      const exec = await Execution.findOne({ _id: id, owner: ownerId });
      return toPlain(exec);
    },
    async findById(id) {
      const exec = await Execution.findById(id);
      return toPlain(exec);
    },
    async create(data) {
      const exec = await Execution.create(data);
      return toPlain(exec);
    },
    async updateById(id, patch) {
      const exec = await Execution.findByIdAndUpdate(id, { $set: patch }, { new: true });
      return toPlain(exec);
    },
  },
};
