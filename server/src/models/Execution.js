import mongoose from 'mongoose';

const executionStepSchema = new mongoose.Schema(
  {
    nodeId: { type: String, required: true },
    nodeType: { type: String, required: true },
    label: { type: String, default: '' },
    status: {
      type: String,
      enum: ['pending', 'running', 'success', 'failed', 'skipped'],
      default: 'pending',
    },
    startedAt: { type: Date, default: null },
    finishedAt: { type: Date, default: null },
    durationMs: { type: Number, default: 0 },
    input: { type: mongoose.Schema.Types.Mixed, default: null },
    output: { type: mongoose.Schema.Types.Mixed, default: null },
    error: { type: String, default: null },
  },
  { _id: false }
);

const executionLogSchema = new mongoose.Schema(
  {
    timestamp: { type: Date, default: Date.now },
    level: {
      type: String,
      enum: ['info', 'warn', 'error'],
      default: 'info',
    },
    nodeId: { type: String, default: null },
    message: { type: String, required: true },
  },
  { _id: false }
);

const executionSchema = new mongoose.Schema(
  {
    workflow: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Workflow',
      required: true,
      index: true,
    },
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    workflowName: {
      type: String,
      required: true,
    },
    status: {
      type: String,
      enum: ['queued', 'running', 'success', 'failed'],
      default: 'queued',
      index: true,
    },
    triggerType: {
      type: String,
      enum: ['manual', 'webhook'],
      default: 'manual',
    },
    triggerPayload: {
      type: mongoose.Schema.Types.Mixed,
      default: () => ({}),
    },
    queueDriver: {
      type: String,
      enum: ['bullmq', 'in-process'],
      default: 'in-process',
    },
    steps: {
      type: [executionStepSchema],
      default: [],
    },
    logs: {
      type: [executionLogSchema],
      default: [],
    },
    startedAt: { type: Date, default: null },
    finishedAt: { type: Date, default: null },
    durationMs: { type: Number, default: 0 },
    error: { type: String, default: null },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.__v;
        return ret;
      },
    },
  }
);

executionSchema.index({ owner: 1, createdAt: -1 });
executionSchema.index({ workflow: 1, createdAt: -1 });

export const Execution = mongoose.model('Execution', executionSchema);
