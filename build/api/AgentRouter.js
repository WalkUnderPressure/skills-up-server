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
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const crypto_1 = require("crypto");
const express_1 = __importDefault(require("express"));
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const mongoose_1 = require("mongoose");
const zod_1 = require("zod");
const contracts_1 = require("../agent/contracts");
const providers_1 = require("../agent/providers");
const runAgent_1 = require("../agent/runAgent");
const runRateLimiter_1 = require("../agent/runRateLimiter");
const tools_1 = require("../agent/tools");
const AgentProposalModel_1 = require("../models/AgentProposalModel");
const PostModel_1 = require("../models/PostModel");
const createObjectId_1 = __importDefault(require("../lib/createObjectId"));
const permissions_1 = require("../permissions");
const title_1 = require("../agent/title");
const router = express_1.default.Router();
const validRoles = ['GUEST', 'USER', 'ADMIN'];
function sendError(res, failure) {
    res.status(failure.status).json(contracts_1.ApiError.parse({
        code: failure.code,
        message: failure.message,
    }));
}
function toAuthUser(user) {
    if (!mongoose_1.Types.ObjectId.isValid(user.id))
        return null;
    return Object.assign(Object.assign({}, user), { id: (0, createObjectId_1.default)(user.id) });
}
function requireUser(req, res) {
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
function asyncRoute(handler) {
    return (req, res, next) => {
        void handler(req, res).catch(next);
    };
}
function canUpdate(user, post) {
    return (0, permissions_1.hasPermission)({
        user,
        resource: 'posts',
        action: 'update',
        data: post,
    });
}
function createOptionalSessionMiddleware() {
    return (req, res, next) => {
        var _a;
        const token = (_a = req.cookies) === null || _a === void 0 ? void 0 : _a.token;
        if (!token)
            return next();
        const secret = process.env.JWT_SECRET_KEY;
        if (!secret) {
            sendError(res, { status: 500, code: 'PROVIDER_ERROR', message: 'Authentication is unavailable.' });
            return;
        }
        try {
            const payload = jsonwebtoken_1.default.verify(token, secret);
            const roles = Array.isArray(payload.roles)
                ? payload.roles.filter((role) => validRoles.includes(role))
                : [];
            if (!payload.userId || !mongoose_1.Types.ObjectId.isValid(payload.userId) || !roles.length) {
                sendError(res, { status: 401, code: 'UNAUTHORIZED', message: 'Invalid session.' });
                return;
            }
            req.user = { id: payload.userId, roles };
            next();
        }
        catch (_b) {
            sendError(res, { status: 401, code: 'UNAUTHORIZED', message: 'Invalid session.' });
        }
    };
}
router.use(createOptionalSessionMiddleware());
router.post('/runs', asyncRoute((req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    const user = requireUser(req, res);
    if (!user)
        return;
    const parsed = contracts_1.RunRequest.safeParse(req.body);
    if (!parsed.success) {
        sendError(res, { status: 400, code: 'BAD_REQUEST', message: 'Invalid run request.' });
        return;
    }
    if (!mongoose_1.Types.ObjectId.isValid(parsed.data.postId)) {
        sendError(res, { status: 404, code: 'NOT_FOUND', message: 'Post not found.' });
        return;
    }
    const post = yield PostModel_1.PostModel.findById(parsed.data.postId).lean();
    if (!post) {
        sendError(res, { status: 404, code: 'NOT_FOUND', message: 'Post not found.' });
        return;
    }
    if (!canUpdate(user, post)) {
        sendError(res, { status: 403, code: 'FORBIDDEN', message: 'Post cannot be updated.' });
        return;
    }
    const retryAfter = yield (0, runRateLimiter_1.consumeAgentRunLimit)(user.id.toString());
    if (retryAfter !== null) {
        res.setHeader('Retry-After', String(retryAfter));
        sendError(res, { status: 429, code: 'RATE_LIMITED', message: 'Too many agent runs.' });
        return;
    }
    let provider;
    try {
        provider = (0, providers_1.createAiProvider)((_a = process.env.AI_PROVIDER) !== null && _a !== void 0 ? _a : 'mock', parsed.data.mockScenario);
    }
    catch (_b) {
        sendError(res, { status: 500, code: 'PROVIDER_ERROR', message: 'Agent provider is unavailable.' });
        return;
    }
    const runId = (0, crypto_1.randomUUID)();
    const controller = new AbortController();
    const callStarted = new Map();
    const abortOnDisconnect = () => {
        if (!res.writableEnded)
            controller.abort();
    };
    req.once('aborted', abortOnDisconnect);
    res.once('close', abortOnDisconnect);
    res.status(200);
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();
    const writeEvent = (event) => {
        const validated = contracts_1.AgentEvent.parse(event);
        if (validated.type === 'tool') {
            if (validated.status === 'running') {
                callStarted.set(validated.callId, {
                    tool: validated.name,
                    startedAt: Date.now(),
                });
            }
            else {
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
        const tools = new tools_1.AgentTools({
            user: { id: user.id.toString(), roles: user.roles },
            postId: parsed.data.postId,
        });
        yield (0, runAgent_1.runAgent)({
            runId,
            postId: parsed.data.postId,
            instruction: parsed.data.instruction,
            provider,
            tools,
            signal: controller.signal,
            emit: writeEvent,
        });
    }
    catch (_c) {
        if (!controller.signal.aborted && !res.destroyed) {
            writeEvent({
                type: 'error',
                code: 'PROVIDER_ERROR',
                message: 'The agent run failed.',
                retryable: true,
            });
        }
    }
    finally {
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
        if (!res.destroyed)
            res.end();
    }
})));
const ProposalParams = zod_1.z.object({ proposalId: zod_1.z.string().min(1) });
function getResolvableProposal(req, res) {
    return __awaiter(this, void 0, void 0, function* () {
        const user = requireUser(req, res);
        if (!user)
            return null;
        const params = ProposalParams.safeParse(req.params);
        if (!params.success || !mongoose_1.Types.ObjectId.isValid(params.data.proposalId)) {
            sendError(res, { status: 404, code: 'NOT_FOUND', message: 'Proposal not found.' });
            return null;
        }
        const proposal = yield AgentProposalModel_1.AgentProposalModel.findById(params.data.proposalId)
            .lean();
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
        const post = yield PostModel_1.PostModel.findById(proposal.postId).lean();
        if (!post) {
            sendError(res, { status: 404, code: 'NOT_FOUND', message: 'Post not found.' });
            return null;
        }
        if (!canUpdate(user, post)) {
            sendError(res, { status: 403, code: 'FORBIDDEN', message: 'Post cannot be updated.' });
            return null;
        }
        return { proposal, user };
    });
}
router.post('/proposals/:proposalId/accept', asyncRoute((req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    const resolved = yield getResolvableProposal(req, res);
    if (!resolved)
        return;
    const { proposal, user } = resolved;
    const claimed = yield AgentProposalModel_1.AgentProposalModel.findOneAndUpdate({ _id: proposal._id, status: 'pending' }, { $set: { status: 'resolving', resolvedBy: user.id, resolvedAt: new Date() } }, { new: true });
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
    const acceptedTitle = (0, title_1.ensureImprovedTitlePrefix)(proposal.after.title);
    const acceptedTags = proposal.after.tags;
    let post;
    try {
        post = yield PostModel_1.PostModel.findOneAndUpdate({
            _id: proposal.postId,
            title: proposal.before.title,
            $and: [tagsFilter, postVersionFilter],
        }, { $set: { title: acceptedTitle, tags: acceptedTags } }, { new: true, runValidators: true }).lean();
    }
    catch (error) {
        yield AgentProposalModel_1.AgentProposalModel.updateOne({ _id: proposal._id, status: 'resolving' }, { $set: { status: 'pending' }, $unset: { resolvedBy: 1, resolvedAt: 1 } });
        throw error;
    }
    if (!post) {
        yield AgentProposalModel_1.AgentProposalModel.updateOne({ _id: proposal._id, status: 'resolving' }, { $set: { status: 'pending' }, $unset: { resolvedBy: 1, resolvedAt: 1 } });
        sendError(res, { status: 409, code: 'CONFLICT', message: 'Post changed since the proposal.' });
        return;
    }
    yield AgentProposalModel_1.AgentProposalModel.updateOne({ _id: proposal._id, status: 'resolving' }, { $set: { status: 'accepted' } });
    res.status(200).json({
        post: {
            id: post._id.toString(),
            title: post.title,
            tags: (_a = post.tags) !== null && _a !== void 0 ? _a : [],
        },
    });
})));
router.post('/proposals/:proposalId/reject', asyncRoute((req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const resolved = yield getResolvableProposal(req, res);
    if (!resolved)
        return;
    const { proposal, user } = resolved;
    const result = yield AgentProposalModel_1.AgentProposalModel.updateOne({ _id: proposal._id, status: 'pending' }, { $set: { status: 'rejected', resolvedBy: user.id, resolvedAt: new Date() } });
    if (result.modifiedCount !== 1) {
        sendError(res, { status: 409, code: 'CONFLICT', message: 'Proposal is already resolved.' });
        return;
    }
    res.status(204).end();
})));
router.use((error, _req, res, next) => {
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
exports.default = router;
