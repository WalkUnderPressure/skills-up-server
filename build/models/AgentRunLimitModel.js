"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AgentRunLimitModel = exports.AgentRunLimitSchema = void 0;
const mongoose_1 = require("mongoose");
const createModel_1 = __importDefault(require("./lib/createModel"));
const AgentRunLimitSchema = new mongoose_1.Schema({
    _id: { type: mongoose_1.Schema.Types.ObjectId, required: true },
    timestamps: { type: [Date], required: true, default: [] },
    expiresAt: { type: Date, required: true },
});
exports.AgentRunLimitSchema = AgentRunLimitSchema;
AgentRunLimitSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
const AgentRunLimitModel = (0, createModel_1.default)('agent-run-limits', AgentRunLimitSchema);
exports.AgentRunLimitModel = AgentRunLimitModel;
