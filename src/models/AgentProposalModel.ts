import { Schema, Types } from 'mongoose';

import createModel from './lib/createModel';

export type AgentProposalType = {
  postId: Types.ObjectId;
  userId: Types.ObjectId;
  before: {
    title: string;
    tags: string[];
  };
  after: {
    title: string;
    tags: string[];
  };
  postUpdatedAt: Date | null;
  status: 'pending' | 'resolving' | 'accepted' | 'rejected';
  resolvedBy?: Types.ObjectId;
  resolvedAt?: Date;
  createdAt: Date;
};

const AgentProposalSchema = new Schema<AgentProposalType>({
  postId: { type: Schema.Types.ObjectId, required: true, index: true },
  userId: { type: Schema.Types.ObjectId, required: true, index: true },
  before: {
    title: { type: String, required: true },
    tags: { type: [String], required: true, default: [] },
  },
  after: {
    title: { type: String, required: true },
    tags: { type: [String], required: true, default: [] },
  },
  postUpdatedAt: { type: Date, default: null },
  status: {
    type: String,
    enum: ['pending', 'resolving', 'accepted', 'rejected'],
    required: true,
    default: 'pending',
  },
  resolvedBy: { type: Schema.Types.ObjectId },
  resolvedAt: { type: Date },
}, { timestamps: { createdAt: true, updatedAt: false } });

AgentProposalSchema.index({ status: 1, createdAt: 1 });

const AgentProposalModel = createModel<AgentProposalType>(
  'agent-proposals',
  AgentProposalSchema,
);

export { AgentProposalSchema, AgentProposalModel };
