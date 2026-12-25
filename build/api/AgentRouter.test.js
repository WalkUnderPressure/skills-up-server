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
const express_1 = __importDefault(require("express"));
const cookie_parser_1 = __importDefault(require("cookie-parser"));
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const supertest_1 = __importDefault(require("supertest"));
const mongoose_1 = require("mongoose");
const runAgent_1 = require("../agent/runAgent");
const runRateLimiter_1 = require("../agent/runRateLimiter");
const AgentProposalModel_1 = require("../models/AgentProposalModel");
const PostModel_1 = require("../models/PostModel");
const AgentRouter_1 = __importDefault(require("./AgentRouter"));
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
    runAgent: jest.fn((_a) => __awaiter(void 0, [_a], void 0, function* ({ runId, emit }) {
        emit({ type: 'start', runId });
        emit({ type: 'done' });
    })),
}));
const mockedPostModel = jest.mocked(PostModel_1.PostModel);
const mockedProposalModel = jest.mocked(AgentProposalModel_1.AgentProposalModel);
const mockedRunAgent = jest.mocked(runAgent_1.runAgent);
const mockedRunLimiter = jest.mocked(runRateLimiter_1.consumeAgentRunLimit);
function query(value) {
    return { lean: jest.fn().mockResolvedValue(value) };
}
function createApp() {
    const app = (0, express_1.default)();
    app.use(express_1.default.json());
    app.use((0, cookie_parser_1.default)());
    app.use('/api/agent', AgentRouter_1.default);
    return app;
}
function authCookie(userId, roles) {
    const token = jsonwebtoken_1.default.sign({ userId: userId.toString(), roles, time: Date.now() }, process.env.JWT_SECRET_KEY);
    return `token=${token}`;
}
function makePost(userId, id = new mongoose_1.Types.ObjectId()) {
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
function makeProposal(userId, postId) {
    return {
        _id: new mongoose_1.Types.ObjectId(),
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
    it('rejects guests before loading the post or starting a provider', () => __awaiter(void 0, void 0, void 0, function* () {
        const response = yield (0, supertest_1.default)(app)
            .post('/api/agent/runs')
            .send({ postId: 'not-important' });
        expect(response.status).toBe(401);
        expect(response.body.code).toBe('UNAUTHORIZED');
        expect(mockedPostModel.findById).not.toHaveBeenCalled();
        expect(mockedRunAgent).not.toHaveBeenCalled();
    }));
    it('streams SSE events after checking post update permission', () => __awaiter(void 0, void 0, void 0, function* () {
        const userId = new mongoose_1.Types.ObjectId();
        const post = makePost(userId);
        mockedPostModel.findById.mockReturnValue(query(post));
        const response = yield (0, supertest_1.default)(app)
            .post('/api/agent/runs')
            .set('Cookie', authCookie(userId, ['USER']))
            .send({ postId: post._id.toString() });
        expect(response.status).toBe(200);
        expect(response.headers['content-type']).toContain('text/event-stream');
        expect(response.text).toContain('data: {"type":"start","runId":');
        expect(response.text).toContain('data: {"type":"done"}\n\n');
        expect(mockedRunAgent).toHaveBeenCalledTimes(1);
    }));
    it('prevents a USER from running the agent on another user post', () => __awaiter(void 0, void 0, void 0, function* () {
        const userId = new mongoose_1.Types.ObjectId();
        const post = makePost(new mongoose_1.Types.ObjectId());
        mockedPostModel.findById.mockReturnValue(query(post));
        const response = yield (0, supertest_1.default)(app)
            .post('/api/agent/runs')
            .set('Cookie', authCookie(userId, ['USER']))
            .send({ postId: post._id.toString() });
        expect(response.status).toBe(403);
        expect(response.body.code).toBe('FORBIDDEN');
        expect(mockedRunAgent).not.toHaveBeenCalled();
    }));
    it('limits each user to ten runs in a ten-minute window', () => __awaiter(void 0, void 0, void 0, function* () {
        const userId = new mongoose_1.Types.ObjectId();
        const post = makePost(userId);
        mockedPostModel.findById.mockReturnValue(query(post));
        mockedRunLimiter.mockImplementation((_id) => __awaiter(void 0, void 0, void 0, function* () { return mockedRunLimiter.mock.calls.length > 10 ? 600 : null; }));
        const cookie = authCookie(userId, ['USER']);
        for (let index = 0; index < 10; index += 1) {
            const response = yield (0, supertest_1.default)(app)
                .post('/api/agent/runs')
                .set('Cookie', cookie)
                .send({ postId: post._id.toString() });
            expect(response.status).toBe(200);
        }
        const limited = yield (0, supertest_1.default)(app)
            .post('/api/agent/runs')
            .set('Cookie', cookie)
            .send({ postId: post._id.toString() });
        expect(limited.status).toBe(429);
        expect(limited.body.code).toBe('RATE_LIMITED');
        expect(Number(limited.headers['retry-after'])).toBeGreaterThan(0);
    }));
    it('returns 409 for a stale proposal and reopens its pending state', () => __awaiter(void 0, void 0, void 0, function* () {
        const userId = new mongoose_1.Types.ObjectId();
        const proposal = makeProposal(userId, new mongoose_1.Types.ObjectId());
        mockedProposalModel.findById.mockReturnValue(query(proposal));
        mockedPostModel.findById.mockReturnValue(query(makePost(userId, proposal.postId)));
        mockedProposalModel.findOneAndUpdate.mockResolvedValue(proposal);
        mockedPostModel.findOneAndUpdate.mockReturnValue(query(null));
        mockedProposalModel.updateOne.mockResolvedValue({ modifiedCount: 1 });
        const response = yield (0, supertest_1.default)(app)
            .post(`/api/agent/proposals/${proposal._id}/accept`)
            .set('Cookie', authCookie(userId, ['USER']));
        expect(response.status).toBe(409);
        expect(response.body.code).toBe('CONFLICT');
        expect(mockedProposalModel.updateOne).toHaveBeenCalledWith({ _id: proposal._id, status: 'resolving' }, { $set: { status: 'pending' }, $unset: { resolvedBy: 1, resolvedAt: 1 } });
    }));
    it('accepts only stored proposal values, not client-supplied metadata', () => __awaiter(void 0, void 0, void 0, function* () {
        const userId = new mongoose_1.Types.ObjectId();
        const proposal = makeProposal(userId, new mongoose_1.Types.ObjectId());
        const acceptedPost = Object.assign(Object.assign({}, makePost(userId, proposal.postId)), { title: `Improved: ${proposal.after.title}`, tags: proposal.after.tags });
        mockedProposalModel.findById.mockReturnValue(query(proposal));
        mockedPostModel.findById.mockReturnValue(query(makePost(userId, proposal.postId)));
        mockedProposalModel.findOneAndUpdate.mockResolvedValue(proposal);
        mockedPostModel.findOneAndUpdate.mockReturnValue(query(acceptedPost));
        mockedProposalModel.updateOne.mockResolvedValue({ modifiedCount: 1 });
        const response = yield (0, supertest_1.default)(app)
            .post(`/api/agent/proposals/${proposal._id}/accept`)
            .set('Cookie', authCookie(userId, ['USER']))
            .send({ title: 'Client supplied title', tags: ['client'] });
        expect(response.status).toBe(200);
        expect(response.body.post).toEqual({
            id: proposal.postId.toString(),
            title: 'Improved: Stored proposal title',
            tags: ['stored'],
        });
        expect(mockedPostModel.findOneAndUpdate).toHaveBeenCalledWith(expect.objectContaining({
            title: proposal.before.title,
            $and: [
                { tags: proposal.before.tags },
                { updatedAt: proposal.postUpdatedAt },
            ],
        }), {
            $set: {
                title: `Improved: ${proposal.after.title}`,
                tags: proposal.after.tags,
            },
        }, { new: true, runValidators: true });
    }));
    it('rejects a pending proposal without modifying the post', () => __awaiter(void 0, void 0, void 0, function* () {
        const userId = new mongoose_1.Types.ObjectId();
        const proposal = makeProposal(userId, new mongoose_1.Types.ObjectId());
        mockedProposalModel.findById.mockReturnValue(query(proposal));
        mockedPostModel.findById.mockReturnValue(query(makePost(userId, proposal.postId)));
        mockedProposalModel.updateOne.mockResolvedValue({ modifiedCount: 1 });
        const response = yield (0, supertest_1.default)(app)
            .post(`/api/agent/proposals/${proposal._id}/reject`)
            .set('Cookie', authCookie(userId, ['USER']));
        expect(response.status).toBe(204);
        expect(mockedProposalModel.updateOne).toHaveBeenCalledWith({ _id: proposal._id, status: 'pending' }, {
            $set: {
                status: 'rejected',
                resolvedBy: userId,
                resolvedAt: expect.any(Date),
            },
        });
        expect(mockedPostModel.findOneAndUpdate).not.toHaveBeenCalled();
    }));
    it('returns 409 when a proposal is already resolved', () => __awaiter(void 0, void 0, void 0, function* () {
        const userId = new mongoose_1.Types.ObjectId();
        const proposal = Object.assign(Object.assign({}, makeProposal(userId, new mongoose_1.Types.ObjectId())), { status: 'accepted' });
        mockedProposalModel.findById.mockReturnValue(query(proposal));
        const response = yield (0, supertest_1.default)(app)
            .post(`/api/agent/proposals/${proposal._id}/reject`)
            .set('Cookie', authCookie(userId, ['USER']));
        expect(response.status).toBe(409);
        expect(response.body.code).toBe('CONFLICT');
        expect(mockedPostModel.findById).not.toHaveBeenCalled();
        expect(mockedProposalModel.updateOne).not.toHaveBeenCalled();
    }));
});
