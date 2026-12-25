import { Types } from 'mongoose';

import { AgentRunLimitModel } from '../models/AgentRunLimitModel';
import { consumeAgentRunLimit } from './runRateLimiter';

jest.mock('../models/AgentRunLimitModel', () => ({
  AgentRunLimitModel: {
    updateOne: jest.fn(),
    findOneAndUpdate: jest.fn(),
    findById: jest.fn(),
  },
}));

const mockedLimitModel = jest.mocked(AgentRunLimitModel);

describe('consumeAgentRunLimit', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockedLimitModel.updateOne.mockResolvedValue({ acknowledged: true } as never);
  });

  it('atomically records a run only while fewer than ten are in the rolling window', async () => {
    const userId = new Types.ObjectId().toString();
    const now = Date.parse('2026-12-25T00:00:00.000Z');
    mockedLimitModel.findOneAndUpdate.mockReturnValue({
      lean: jest.fn().mockResolvedValue({
        _id: new Types.ObjectId(userId),
        timestamps: [new Date(now)],
        expiresAt: new Date(now + 1_000),
      }),
    } as never);

    await expect(consumeAgentRunLimit(userId, now)).resolves.toBeNull();
    expect(mockedLimitModel.updateOne).toHaveBeenCalledWith(
      { _id: expect.any(Types.ObjectId) },
      expect.objectContaining({ $setOnInsert: expect.any(Object) }),
      { upsert: true },
    );
    const [filter, update] = mockedLimitModel.findOneAndUpdate.mock.calls[0];
    expect(filter).toEqual(expect.objectContaining({
      $expr: { $lt: [expect.objectContaining({ $size: expect.any(Object) }), 10] },
    }));
    expect(update).toEqual([{
      $set: expect.objectContaining({
        timestamps: expect.objectContaining({ $concatArrays: expect.any(Array) }),
      }),
    }]);
  });

  it('returns Retry-After based on the oldest active run when the limit is reached', async () => {
    const userId = new Types.ObjectId().toString();
    const now = Date.parse('2026-12-25T00:00:00.000Z');
    const earliest = now - 9 * 60 * 1000;
    mockedLimitModel.findOneAndUpdate.mockReturnValue({
      lean: jest.fn().mockResolvedValue(null),
    } as never);
    mockedLimitModel.findById.mockReturnValue({
      lean: jest.fn().mockResolvedValue({
        _id: new Types.ObjectId(userId),
        timestamps: Array.from({ length: 10 }, (_, index) =>
          new Date(earliest + index * 1000)),
        expiresAt: new Date(now + 1_000),
      }),
    } as never);

    await expect(consumeAgentRunLimit(userId, now)).resolves.toBe(60);
  });
});
