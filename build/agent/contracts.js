"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.AgentEvent = exports.ApiError = exports.ErrorCode = exports.ProposedMeta = exports.CurrentMeta = exports.ToolName = exports.RunRequest = void 0;
const zod_1 = require("zod");
exports.RunRequest = zod_1.z.object({
    postId: zod_1.z.string().min(1),
    instruction: zod_1.z.string().max(500).optional(),
    mockScenario: zod_1.z.enum(['success', 'error', 'slow']).optional(),
});
exports.ToolName = zod_1.z.enum([
    'getPost',
    'searchPosts',
    'proposeEdit',
]);
exports.CurrentMeta = zod_1.z.object({
    title: zod_1.z.string(),
    tags: zod_1.z.array(zod_1.z.string()),
});
exports.ProposedMeta = zod_1.z.object({
    title: zod_1.z.string().min(1).max(120),
    tags: zod_1.z.array(zod_1.z.string().min(1).max(30)).max(5),
});
exports.ErrorCode = zod_1.z.enum([
    'BAD_REQUEST',
    'UNAUTHORIZED',
    'FORBIDDEN',
    'NOT_FOUND',
    'CONFLICT',
    'RATE_LIMITED',
    'STEP_LIMIT',
    'TIMEOUT',
    'PROVIDER_ERROR',
    'INVALID_OUTPUT',
]);
exports.ApiError = zod_1.z.object({
    code: exports.ErrorCode,
    message: zod_1.z.string(),
});
exports.AgentEvent = zod_1.z.discriminatedUnion('type', [
    zod_1.z.object({ type: zod_1.z.literal('start'), runId: zod_1.z.string() }),
    zod_1.z.object({ type: zod_1.z.literal('text'), delta: zod_1.z.string() }),
    zod_1.z.object({
        type: zod_1.z.literal('tool'),
        callId: zod_1.z.string(),
        name: exports.ToolName,
        status: zod_1.z.enum(['running', 'done', 'failed']),
    }),
    zod_1.z.object({
        type: zod_1.z.literal('approval'),
        proposalId: zod_1.z.string(),
        postId: zod_1.z.string(),
        before: exports.CurrentMeta,
        after: exports.ProposedMeta,
    }),
    zod_1.z.object({
        type: zod_1.z.literal('error'),
        code: exports.ErrorCode,
        message: zod_1.z.string(),
        retryable: zod_1.z.boolean(),
    }),
    zod_1.z.object({ type: zod_1.z.literal('done') }),
]);
