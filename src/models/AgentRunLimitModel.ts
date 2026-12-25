import { Schema, Types } from 'mongoose';

import createModel from './lib/createModel';

export type AgentRunLimitType = {
  _id: Types.ObjectId;
  timestamps: Date[];
  expiresAt: Date;
};

const AgentRunLimitSchema = new Schema<AgentRunLimitType>({
  _id: { type: Schema.Types.ObjectId, required: true },
  timestamps: { type: [Date], required: true, default: [] },
  expiresAt: { type: Date, required: true },
});

AgentRunLimitSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const AgentRunLimitModel = createModel<AgentRunLimitType>(
  'agent-run-limits',
  AgentRunLimitSchema,
);

export { AgentRunLimitSchema, AgentRunLimitModel };
