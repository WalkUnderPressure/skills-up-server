import { randomUUID } from 'crypto';
import express, { Response } from 'express';
import jwt from 'jsonwebtoken';
import { Types } from 'mongoose';
import { z } from 'zod';

import {
  AgentEvent,
  ApiError,
  ErrorCode,
  RunRequest,
} from '../agent/contracts';
import { createAiProvider } from '../agent/providers';
import { runAgent } from '../agent/runAgent';
import { consumeAgentRunLimit } from '../agent/runRateLimiter';
import { AgentTools } from '../agent/tools';
import {
  AgentProposalModel,
  AgentProposalType,
} from '../models/AgentProposalModel';
import { PostModel } from '../models/PostModel';
import createObjectId from '../lib/createObjectId';
import { hasPermission } from '../permissions';
import { AuthRequest, AuthUser, JwtPayload } from '../types/auth';
import { UserRoles } from '../types/auth/roles';
import { Post } from '../types/entities/Post';
import { ensureImprovedTitlePrefix } from '../agent/title';

const router = express.Router();
const validRoles: UserRoles[] = ['GUEST', 'USER', 'ADMIN'];

type ApiFailure = {
  status: number;
  code: ErrorCode;
  message: string;
};

function sendError(res: Response, failure: ApiFailure): void {
  res.status(failure.status).json(ApiError.parse({
    code: failure.code,
    message: failure.message,
  }));
}

function toAuthUser(user: NonNullable<AuthRequest['user']>): AuthUser | null {
  if (!Types.ObjectId.isValid(user.id)) return null;
  return { ...user, id: createObjectId(user.id) };
}

function requireUser(req: AuthRequest, res: Response): AuthUser | null {
  if (!req.user) {
    sendError(res, { status: 401, code: 'UNAUTHORIZED', message: 'Authentication required.' });
    return null;
  }
  const user = toAuthUser(req.user);
  if (!user) {
    sendError(res, { status: 401, code: 'UNAUTHORIZED', message: 'Invalid session.' });
    return null;
  }
  if (!user.roles.includes('USER') && !user.roles.includes('ADMIN')) {
    sendError(res, { status: 401, code: 'UNAUTHORIZED', message: 'Authentication required.' });
    return null;
  }
  return user;
}

function asyncRoute(
  handler: (req: AuthRequest, res: Response) => Promise<void>,
) {
  return (req: AuthRequest, res: Response, next: express.NextFunction) => {
    void handler(req, res).catch(next);
  };
}

function canUpdate(user: AuthUser, post: Post) {
  return hasPermission({
    user,
    resource: 'posts',
    action: 'update',
    data: post,
  });
}

function createOptionalSessionMiddleware() {
  return (req: AuthRequest, res: Response, next: express.NextFunction) => {
    const token = req.cookies?.token;
    if (!token) return next();

    const secret = process.env.JWT_SECRET_KEY;
    if (!secret) {
      sendError(res, { status: 500, code: 'PROVIDER_ERROR', message: 'Authentication is unavailable.' });
      return;
    }

    try {
      const payload = jwt.verify(token, secret) as JwtPayload;
      const roles = Array.isArray(payload.roles)
        ? payload.roles.filter((role): role is UserRoles => validRoles.includes(role))
        : [];
      if (!payload.userId || !Types.ObjectId.isValid(payload.userId) || !roles.length) {
        sendError(res, { status: 401, code: 'UNAUTHORIZED', message: 'Invalid session.' });
        return;
      }
      req.user = { id: payload.userId, roles };
      next();
    } catch {
      sendError(res, { status: 401, code: 'UNAUTHORIZED', message: 'Invalid session.' });
    }
  };
}

router.use(createOptionalSessionMiddleware());

router.post('/runs', asyncRoute(async (req, res) => {
  const user = requireUser(req, res);
  if (!user) return;

  const parsed = RunRequest.safeParse(req.body);
  if (!parsed.success) {
    sendError(res, { status: 400, code: 'BAD_REQUEST', message: 'Invalid run request.' });
    return;
  }

  if (!Types.ObjectId.isValid(parsed.data.postId)) {
    sendError(res, { status: 404, code: 'NOT_FOUND', message: 'Post not found.' });
    return;
  }

  const post = await PostModel.findById(parsed.data.postId).lean<Post>();
  if (!post) {
    sendError(res, { status: 404, code: 'NOT_FOUND', message: 'Post not found.' });
    return;
  }
  if (!canUpdate(user, post)) {
    sendError(res, { status: 403, code: 'FORBIDDEN', message: 'Post cannot be updated.' });
    return;
  }

  const retryAfter = await consumeAgentRunLimit(user.id.toString());
  if (retryAfter !== null) {
    res.setHeader('Retry-After', String(retryAfter));
    sendError(res, { status: 429, code: 'RATE_LIMITED', message: 'Too many agent runs.' });
    return;
  }

  let provider;
  try {
    provider = createAiProvider(
      process.env.AI_PROVIDER ?? 'mock',
      parsed.data.mockScenario,
    );
  } catch {
    sendError(res, { status: 500, code: 'PROVIDER_ERROR', message: 'Agent provider is unavailable.' });
    return;
  }

  const runId = randomUUID();
  const controller = new AbortController();
  const callStarted = new Map<string, { tool: string; startedAt: number }>();
  const abortOnDisconnect = () => {
    if (!res.writableEnded) controller.abort();
  };
  req.once('aborted', abortOnDisconnect);
  res.once('close', abortOnDisconnect);

  res.status(200);
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders();

  const writeEvent = (event: AgentEvent) => {
    const validated = AgentEvent.parse(event);
    if (validated.type === 'tool') {
      if (validated.status === 'running') {
        callStarted.set(validated.callId, {
          tool: validated.name,
          startedAt: Date.now(),
        });
      } else {
        const call = callStarted.get(validated.callId);
        if (call) {
          console.info(JSON.stringify({
            runId,
            userId: user.id.toString(),
            tool: call.tool,
            durationMs: Date.now() - call.startedAt,
            status: validated.status,
          }));
          callStarted.delete(validated.callId);
        }
      }
    }
    res.write(`data: ${JSON.stringify(validated)}\n\n`);
  };

  try {
    const tools = new AgentTools({
      user: { id: user.id.toString(), roles: user.roles },
      postId: parsed.data.postId,
    });
    await runAgent({
      runId,
      postId: parsed.data.postId,
      instruction: parsed.data.instruction,
      provider,
      tools,
      signal: controller.signal,
      emit: writeEvent,
    });
  } catch {
    if (!controller.signal.aborted && !res.destroyed) {
      writeEvent({
        type: 'error',
        code: 'PROVIDER_ERROR',
        message: 'The agent run failed.',
        retryable: true,
      });
    }
  } finally {
    for (const [callId, call] of callStarted) {
      console.info(JSON.stringify({
        runId,
        userId: user.id.toString(),
        tool: call.tool,
        durationMs: Date.now() - call.startedAt,
        status: 'cancelled',
      }));
      callStarted.delete(callId);
    }
    req.removeListener('aborted', abortOnDisconnect);
    res.removeListener('close', abortOnDisconnect);
    if (!res.destroyed) res.end();
  }
}));

const ProposalParams = z.object({ proposalId: z.string().min(1) });

async function getResolvableProposal(
  req: AuthRequest,
  res: Response,
): Promise<{
  proposal: AgentProposalType & { _id: Types.ObjectId };
  user: AuthUser;
} | null> {
  const user = requireUser(req, res);
  if (!user) return null;

  const params = ProposalParams.safeParse(req.params);
  if (!params.success || !Types.ObjectId.isValid(params.data.proposalId)) {
    sendError(res, { status: 404, code: 'NOT_FOUND', message: 'Proposal not found.' });
    return null;
  }

  const proposal = await AgentProposalModel.findById(params.data.proposalId)
    .lean<AgentProposalType & { _id: Types.ObjectId }>();
  if (!proposal) {
    sendError(res, { status: 404, code: 'NOT_FOUND', message: 'Proposal not found.' });
    return null;
  }
  if (!proposal.userId.equals(user.id) && !user.roles.includes('ADMIN')) {
    sendError(res, { status: 403, code: 'FORBIDDEN', message: 'Proposal cannot be resolved.' });
    return null;
  }
  if (proposal.status !== 'pending') {
    sendError(res, { status: 409, code: 'CONFLICT', message: 'Proposal is already resolved.' });
    return null;
  }

  const post = await PostModel.findById(proposal.postId).lean<Post>();
  if (!post) {
    sendError(res, { status: 404, code: 'NOT_FOUND', message: 'Post not found.' });
    return null;
  }
  if (!canUpdate(user, post)) {
    sendError(res, { status: 403, code: 'FORBIDDEN', message: 'Post cannot be updated.' });
    return null;
  }
  return { proposal, user };
}

router.post('/proposals/:proposalId/accept', asyncRoute(async (req, res) => {
  const resolved = await getResolvableProposal(req, res);
  if (!resolved) return;
  const { proposal, user } = resolved;

  const claimed = await AgentProposalModel.findOneAndUpdate(
    { _id: proposal._id, status: 'pending' },
    { $set: { status: 'resolving', resolvedBy: user.id, resolvedAt: new Date() } },
    { new: true },
  );
  if (!claimed) {
    sendError(res, { status: 409, code: 'CONFLICT', message: 'Proposal is already resolved.' });
    return;
  }

  const postVersionFilter = proposal.postUpdatedAt
    ? { updatedAt: proposal.postUpdatedAt }
    : { $or: [{ updatedAt: null }, { updatedAt: { $exists: false } }] };
  const tagsFilter = proposal.before.tags.length
    ? { tags: proposal.before.tags }
    : { $or: [{ tags: [] }, { tags: { $exists: false } }] };
  const acceptedTitle = ensureImprovedTitlePrefix(proposal.after.title);
  const acceptedTags = proposal.after.tags;
  let post;
  try {
    post = await PostModel.findOneAndUpdate(
      {
        _id: proposal.postId,
        title: proposal.before.title,
        $and: [tagsFilter, postVersionFilter],
      },
      { $set: { title: acceptedTitle, tags: acceptedTags } },
      { new: true, runValidators: true },
    ).lean<Post>();
  } catch (error) {
    await AgentProposalModel.updateOne(
      { _id: proposal._id, status: 'resolving' },
      { $set: { status: 'pending' }, $unset: { resolvedBy: 1, resolvedAt: 1 } },
    );
    throw error;
  }

  if (!post) {
    await AgentProposalModel.updateOne(
      { _id: proposal._id, status: 'resolving' },
      { $set: { status: 'pending' }, $unset: { resolvedBy: 1, resolvedAt: 1 } },
    );
    sendError(res, { status: 409, code: 'CONFLICT', message: 'Post changed since the proposal.' });
    return;
  }

  await AgentProposalModel.updateOne(
    { _id: proposal._id, status: 'resolving' },
    { $set: { status: 'accepted' } },
  );
  res.status(200).json({
    post: {
      id: post._id.toString(),
      title: post.title,
      tags: post.tags ?? [],
    },
  });
}));

router.post('/proposals/:proposalId/reject', asyncRoute(async (req, res) => {
  const resolved = await getResolvableProposal(req, res);
  if (!resolved) return;
  const { proposal, user } = resolved;

  const result = await AgentProposalModel.updateOne(
    { _id: proposal._id, status: 'pending' },
    { $set: { status: 'rejected', resolvedBy: user.id, resolvedAt: new Date() } },
  );
  if (result.modifiedCount !== 1) {
    sendError(res, { status: 409, code: 'CONFLICT', message: 'Proposal is already resolved.' });
    return;
  }
  res.status(204).end();
}));

router.use((
  error: unknown,
  _req: AuthRequest,
  res: Response,
  next: express.NextFunction,
) => {
  if (res.headersSent) {
    next(error);
    return;
  }
  console.error('Agent API request failed:', error instanceof Error ? error.name : 'UnknownError');
  sendError(res, {
    status: 500,
    code: 'PROVIDER_ERROR',
    message: 'Agent API request failed.',
  });
});

export default router;
