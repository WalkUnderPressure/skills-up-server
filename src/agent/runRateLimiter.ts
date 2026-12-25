import { RootFilterQuery, Types } from 'mongoose';

import {
  AgentRunLimitModel,
  AgentRunLimitType,
} from '../models/AgentRunLimitModel';

const RATE_WINDOW_MS = 10 * 60 * 1000;
const RATE_LIMIT = 10;
const RETENTION_MS = 30 * 24 * 60 * 60 * 1000;

function isDuplicateKeyError(error: unknown): boolean {
  return Boolean(
    error &&
      typeof error === 'object' &&
      'code' in error &&
      error.code === 11000,
  );
}

export async function consumeAgentRunLimit(
  userId: string,
  now = Date.now(),
): Promise<number | null> {
  const id = new Types.ObjectId(userId);
  const nowDate = new Date(now);
  const cutoff = new Date(now - RATE_WINDOW_MS);

  try {
    await AgentRunLimitModel.updateOne(
      { _id: id },
      {
        $setOnInsert: {
          timestamps: [],
          expiresAt: new Date(now + RETENTION_MS),
        },
      },
      { upsert: true },
    );
  } catch (error) {
    if (!isDuplicateKeyError(error)) throw error;
  }

  const recentTimestamps = {
    $filter: {
      input: { $ifNull: ['$timestamps', []] },
      as: 'timestamp',
      cond: { $gt: ['$$timestamp', cutoff] },
    },
  };
  const eligibleFilter: RootFilterQuery<AgentRunLimitType> & {
    $expr: { $lt: [object, number] };
  } = {
    _id: id,
    $expr: { $lt: [{ $size: recentTimestamps }, RATE_LIMIT] },
  };
  const updated = await AgentRunLimitModel.findOneAndUpdate(
    eligibleFilter,
    [{
      $set: {
        timestamps: { $concatArrays: [recentTimestamps, [nowDate]] },
        expiresAt: new Date(now + RETENTION_MS),
      },
    }],
    { new: true },
  ).lean<AgentRunLimitType>();

  if (updated) return null;

  const current = await AgentRunLimitModel.findById(id).lean<AgentRunLimitType>();
  if (!current) throw new Error('Agent rate limit state disappeared unexpectedly.');

  const activeTimestamps = current.timestamps
    .map((timestamp) => timestamp.getTime())
    .filter((timestamp) => timestamp > now - RATE_WINDOW_MS);
  if (activeTimestamps.length < RATE_LIMIT) {
    throw new Error('Agent rate limit state changed unexpectedly.');
  }

  const earliest = Math.min(...activeTimestamps);
  return Math.max(1, Math.ceil((earliest + RATE_WINDOW_MS - now) / 1000));
}
