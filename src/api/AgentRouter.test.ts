import express from 'express';
import cookieParser from 'cookie-parser';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { Types } from 'mongoose';

import { runAgent } from '../agent/runAgent';
import { consumeAgentRunLimit } from '../agent/runRateLimiter';
import { AgentProposalModel } from '../models/AgentProposalModel';
import { PostModel } from '../models/PostModel';
import agentRouter from './AgentRouter';

jest.mock('../models/PostModel', () => ({
  PostModel: {
    findById: jest.fn(),
    findOneAndUpdate: jest.fn(),
  },
}));

jest.mock('../models/AgentProposalModel', () => ({
  AgentProposalModel: {
    findById: jest.fn(),
    findOneAndUpdate: jest.fn(),
    updateOne: jest.fn(),
  },
}));

jest.mock('../agent/providers', () => ({
  createAiProvider: jest.fn(() => ({})),
}));

jest.mock('../agent/tools', () => ({
  AgentTools: jest.fn(() => ({})),
}));

jest.mock('../agent/runRateLimiter', () => ({
  consumeAgentRunLimit: jest.fn().mockResolvedValue(null),
}));

jest.mock('../agent/runAgent', () => ({
  runAgent: jest.fn(async ({ runId, emit }) => {
    emit({ type: 'start', runId });
    emit({ type: 'done' });
  }),
}));

const mockedPostModel = jest.mocked(PostModel);
const mockedProposalModel = jest.mocked(AgentProposalModel);
const mockedRunAgent = jest.mocked(runAgent);
const mockedRunLimiter = jest.mocked(consumeAgentRunLimit);

function query<T>(value: T) {
  return { lean: jest.fn().mockResolvedValue(value) };
}

function createApp() {
  const app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use('/api/agent', agentRouter);
  return app;
}

function authCookie(userId: Types.ObjectId, roles: string[]): string {
  const token = jwt.sign(
    { userId: userId.toString(), roles, time: Date.now() },
    process.env.JWT_SECRET_KEY!,
  );
  return `token=${token}`;
}

function makePost(userId: Types.ObjectId, id = new Types.ObjectId()) {
  return {
    _id: id,
    title: 'Source title',
    subtitle: '',
    img: '',
    views: 0,
    createdAt: Date.now(),
    tags: ['source'],
    blocks: [],
    userId,
    published: false,
    updatedAt: new Date('2025-01-01T00:00:00.000Z'),
  };
}

function makeProposal(userId: Types.ObjectId, postId: Types.ObjectId) {
  return {
    _id: new Types.ObjectId(),
    postId,
    userId,
    before: { title: 'Source title', tags: ['source'] },
    after: { title: 'Stored proposal title', tags: ['stored'] },
    postUpdatedAt: new Date('2025-01-01T00:00:00.000Z'),
    status: 'pending',
    createdAt: new Date(),
  };
}

describe('Agent API', () => {
  const app = createApp();

  beforeAll(() => {
    process.env.JWT_SECRET_KEY = 'test-secret';
  });

  beforeEach(() => {
    jest.clearAllMocks();
    mockedRunLimiter.mockResolvedValue(null);
  });

  it('rejects guests before loading the post or starting a provider', async () => {
    const response = await request(app)
      .post('/api/agent/runs')
      .send({ postId: 'not-important' });

    expect(response.status).toBe(401);
    expect(response.body.code).toBe('UNAUTHORIZED');
    expect(mockedPostModel.findById).not.toHaveBeenCalled();
    expect(mockedRunAgent).not.toHaveBeenCalled();
  });

  it('streams SSE events after checking post update permission', async () => {
    const userId = new Types.ObjectId();
    const post = makePost(userId);
    mockedPostModel.findById.mockReturnValue(query(post) as never);

    const response = await request(app)
      .post('/api/agent/runs')
      .set('Cookie', authCookie(userId, ['USER']))
      .send({ postId: post._id.toString() });

    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toContain('text/event-stream');
    expect(response.text).toContain('data: {"type":"start","runId":');
    expect(response.text).toContain('data: {"type":"done"}\n\n');
    expect(mockedRunAgent).toHaveBeenCalledTimes(1);
  });

  it('prevents a USER from running the agent on another user post', async () => {
    const userId = new Types.ObjectId();
    const post = makePost(new Types.ObjectId());
    mockedPostModel.findById.mockReturnValue(query(post) as never);

    const response = await request(app)
      .post('/api/agent/runs')
      .set('Cookie', authCookie(userId, ['USER']))
      .send({ postId: post._id.toString() });

    expect(response.status).toBe(403);
    expect(response.body.code).toBe('FORBIDDEN');
    expect(mockedRunAgent).not.toHaveBeenCalled();
  });

  it('limits each user to ten runs in a ten-minute window', async () => {
    const userId = new Types.ObjectId();
    const post = makePost(userId);
    mockedPostModel.findById.mockReturnValue(query(post) as never);
    mockedRunLimiter.mockImplementation(async (_id) =>
      mockedRunLimiter.mock.calls.length > 10 ? 600 : null);
    const cookie = authCookie(userId, ['USER']);

    for (let index = 0; index < 10; index += 1) {
      const response = await request(app)
        .post('/api/agent/runs')
        .set('Cookie', cookie)
        .send({ postId: post._id.toString() });
      expect(response.status).toBe(200);
    }

    const limited = await request(app)
      .post('/api/agent/runs')
      .set('Cookie', cookie)
      .send({ postId: post._id.toString() });
    expect(limited.status).toBe(429);
    expect(limited.body.code).toBe('RATE_LIMITED');
    expect(Number(limited.headers['retry-after'])).toBeGreaterThan(0);
  });

  it('returns 409 for a stale proposal and reopens its pending state', async () => {
    const userId = new Types.ObjectId();
    const proposal = makeProposal(userId, new Types.ObjectId());
    mockedProposalModel.findById.mockReturnValue(query(proposal) as never);
    mockedPostModel.findById.mockReturnValue(query(makePost(userId, proposal.postId)) as never);
    mockedProposalModel.findOneAndUpdate.mockResolvedValue(proposal as never);
    mockedPostModel.findOneAndUpdate.mockReturnValue(query(null) as never);
    mockedProposalModel.updateOne.mockResolvedValue({ modifiedCount: 1 } as never);

    const response = await request(app)
      .post(`/api/agent/proposals/${proposal._id}/accept`)
      .set('Cookie', authCookie(userId, ['USER']));

    expect(response.status).toBe(409);
    expect(response.body.code).toBe('CONFLICT');
    expect(mockedProposalModel.updateOne).toHaveBeenCalledWith(
      { _id: proposal._id, status: 'resolving' },
      { $set: { status: 'pending' }, $unset: { resolvedBy: 1, resolvedAt: 1 } },
    );
  });

  it('accepts only stored proposal values, not client-supplied metadata', async () => {
    const userId = new Types.ObjectId();
    const proposal = makeProposal(userId, new Types.ObjectId());
    const acceptedPost = {
      ...makePost(userId, proposal.postId),
      title: `Improved: ${proposal.after.title}`,
      tags: proposal.after.tags,
    };
    mockedProposalModel.findById.mockReturnValue(query(proposal) as never);
    mockedPostModel.findById.mockReturnValue(query(makePost(userId, proposal.postId)) as never);
    mockedProposalModel.findOneAndUpdate.mockResolvedValue(proposal as never);
    mockedPostModel.findOneAndUpdate.mockReturnValue(query(acceptedPost) as never);
    mockedProposalModel.updateOne.mockResolvedValue({ modifiedCount: 1 } as never);

    const response = await request(app)
      .post(`/api/agent/proposals/${proposal._id}/accept`)
      .set('Cookie', authCookie(userId, ['USER']))
      .send({ title: 'Client supplied title', tags: ['client'] });

    expect(response.status).toBe(200);
    expect(response.body.post).toEqual({
      id: proposal.postId.toString(),
      title: 'Improved: Stored proposal title',
      tags: ['stored'],
    });
    expect(mockedPostModel.findOneAndUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        title: proposal.before.title,
        $and: [
          { tags: proposal.before.tags },
          { updatedAt: proposal.postUpdatedAt },
        ],
      }),
      {
        $set: {
          title: `Improved: ${proposal.after.title}`,
          tags: proposal.after.tags,
        },
      },
      { new: true, runValidators: true },
    );
  });

  it('rejects a pending proposal without modifying the post', async () => {
    const userId = new Types.ObjectId();
    const proposal = makeProposal(userId, new Types.ObjectId());
    mockedProposalModel.findById.mockReturnValue(query(proposal) as never);
    mockedPostModel.findById.mockReturnValue(query(makePost(userId, proposal.postId)) as never);
    mockedProposalModel.updateOne.mockResolvedValue({ modifiedCount: 1 } as never);

    const response = await request(app)
      .post(`/api/agent/proposals/${proposal._id}/reject`)
      .set('Cookie', authCookie(userId, ['USER']));

    expect(response.status).toBe(204);
    expect(mockedProposalModel.updateOne).toHaveBeenCalledWith(
      { _id: proposal._id, status: 'pending' },
      {
        $set: {
          status: 'rejected',
          resolvedBy: userId,
          resolvedAt: expect.any(Date),
        },
      },
    );
    expect(mockedPostModel.findOneAndUpdate).not.toHaveBeenCalled();
  });

  it('returns 409 when a proposal is already resolved', async () => {
    const userId = new Types.ObjectId();
    const proposal = { ...makeProposal(userId, new Types.ObjectId()), status: 'accepted' };
    mockedProposalModel.findById.mockReturnValue(query(proposal) as never);

    const response = await request(app)
      .post(`/api/agent/proposals/${proposal._id}/reject`)
      .set('Cookie', authCookie(userId, ['USER']));

    expect(response.status).toBe(409);
    expect(response.body.code).toBe('CONFLICT');
    expect(mockedPostModel.findById).not.toHaveBeenCalled();
    expect(mockedProposalModel.updateOne).not.toHaveBeenCalled();
  });
});
