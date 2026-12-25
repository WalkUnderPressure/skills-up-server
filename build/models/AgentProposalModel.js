"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AgentProposalModel = exports.AgentProposalSchema = void 0;
const mongoose_1 = require("mongoose");
const createModel_1 = __importDefault(require("./lib/createModel"));
const AgentProposalSchema = new mongoose_1.Schema({
    postId: { type: mongoose_1.Schema.Types.ObjectId, required: true, index: true },
    userId: { type: mongoose_1.Schema.Types.ObjectId, required: true, index: true },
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
    resolvedBy: { type: mongoose_1.Schema.Types.ObjectId },
    resolvedAt: { type: Date },
}, { timestamps: { createdAt: true, updatedAt: false } });
exports.AgentProposalSchema = AgentProposalSchema;
AgentProposalSchema.index({ status: 1, createdAt: 1 });
const AgentProposalModel = (0, createModel_1.default)('agent-proposals', AgentProposalSchema);
exports.AgentProposalModel = AgentProposalModel;
