"use strict";
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
Object.defineProperty(exports, "__esModule", { value: true });
const mongoose_1 = require("mongoose");
const AgentRunLimitModel_1 = require("../models/AgentRunLimitModel");
const runRateLimiter_1 = require("./runRateLimiter");
jest.mock('../models/AgentRunLimitModel', () => ({
    AgentRunLimitModel: {
        updateOne: jest.fn(),
        findOneAndUpdate: jest.fn(),
        findById: jest.fn(),
    },
}));
const mockedLimitModel = jest.mocked(AgentRunLimitModel_1.AgentRunLimitModel);
describe('consumeAgentRunLimit', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        mockedLimitModel.updateOne.mockResolvedValue({ acknowledged: true });
    });
    it('atomically records a run only while fewer than ten are in the rolling window', () => __awaiter(void 0, void 0, void 0, function* () {
        const userId = new mongoose_1.Types.ObjectId().toString();
        const now = Date.parse('2026-12-25T00:00:00.000Z');
        mockedLimitModel.findOneAndUpdate.mockReturnValue({
            lean: jest.fn().mockResolvedValue({
                _id: new mongoose_1.Types.ObjectId(userId),
                timestamps: [new Date(now)],
                expiresAt: new Date(now + 1000),
            }),
        });
        yield expect((0, runRateLimiter_1.consumeAgentRunLimit)(userId, now)).resolves.toBeNull();
        expect(mockedLimitModel.updateOne).toHaveBeenCalledWith({ _id: expect.any(mongoose_1.Types.ObjectId) }, expect.objectContaining({ $setOnInsert: expect.any(Object) }), { upsert: true });
        const [filter, update] = mockedLimitModel.findOneAndUpdate.mock.calls[0];
        expect(filter).toEqual(expect.objectContaining({
            $expr: { $lt: [expect.objectContaining({ $size: expect.any(Object) }), 10] },
        }));
        expect(update).toEqual([{
                $set: expect.objectContaining({
                    timestamps: expect.objectContaining({ $concatArrays: expect.any(Array) }),
                }),
            }]);
    }));
    it('returns Retry-After based on the oldest active run when the limit is reached', () => __awaiter(void 0, void 0, void 0, function* () {
        const userId = new mongoose_1.Types.ObjectId().toString();
        const now = Date.parse('2026-12-25T00:00:00.000Z');
        const earliest = now - 9 * 60 * 1000;
        mockedLimitModel.findOneAndUpdate.mockReturnValue({
            lean: jest.fn().mockResolvedValue(null),
        });
        mockedLimitModel.findById.mockReturnValue({
            lean: jest.fn().mockResolvedValue({
                _id: new mongoose_1.Types.ObjectId(userId),
                timestamps: Array.from({ length: 10 }, (_, index) => new Date(earliest + index * 1000)),
                expiresAt: new Date(now + 1000),
            }),
        });
        yield expect((0, runRateLimiter_1.consumeAgentRunLimit)(userId, now)).resolves.toBe(60);
    }));
});
