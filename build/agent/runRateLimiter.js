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
exports.consumeAgentRunLimit = consumeAgentRunLimit;
const mongoose_1 = require("mongoose");
const AgentRunLimitModel_1 = require("../models/AgentRunLimitModel");
const RATE_WINDOW_MS = 10 * 60 * 1000;
const RATE_LIMIT = 10;
const RETENTION_MS = 30 * 24 * 60 * 60 * 1000;
function isDuplicateKeyError(error) {
    return Boolean(error &&
        typeof error === 'object' &&
        'code' in error &&
        error.code === 11000);
}
function consumeAgentRunLimit(userId_1) {
    return __awaiter(this, arguments, void 0, function* (userId, now = Date.now()) {
        const id = new mongoose_1.Types.ObjectId(userId);
        const nowDate = new Date(now);
        const cutoff = new Date(now - RATE_WINDOW_MS);
        try {
            yield AgentRunLimitModel_1.AgentRunLimitModel.updateOne({ _id: id }, {
                $setOnInsert: {
                    timestamps: [],
                    expiresAt: new Date(now + RETENTION_MS),
                },
            }, { upsert: true });
        }
        catch (error) {
            if (!isDuplicateKeyError(error))
                throw error;
        }
        const recentTimestamps = {
            $filter: {
                input: { $ifNull: ['$timestamps', []] },
                as: 'timestamp',
                cond: { $gt: ['$$timestamp', cutoff] },
            },
        };
        const eligibleFilter = {
            _id: id,
            $expr: { $lt: [{ $size: recentTimestamps }, RATE_LIMIT] },
        };
        const updated = yield AgentRunLimitModel_1.AgentRunLimitModel.findOneAndUpdate(eligibleFilter, [{
                $set: {
                    timestamps: { $concatArrays: [recentTimestamps, [nowDate]] },
                    expiresAt: new Date(now + RETENTION_MS),
                },
            }], { new: true }).lean();
        if (updated)
            return null;
        const current = yield AgentRunLimitModel_1.AgentRunLimitModel.findById(id).lean();
        if (!current)
            throw new Error('Agent rate limit state disappeared unexpectedly.');
        const activeTimestamps = current.timestamps
            .map((timestamp) => timestamp.getTime())
            .filter((timestamp) => timestamp > now - RATE_WINDOW_MS);
        if (activeTimestamps.length < RATE_LIMIT) {
            throw new Error('Agent rate limit state changed unexpectedly.');
        }
        const earliest = Math.min(...activeTimestamps);
        return Math.max(1, Math.ceil((earliest + RATE_WINDOW_MS - now) / 1000));
    });
}
