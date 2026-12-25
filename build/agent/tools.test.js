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
const AgentProposalModel_1 = require("../models/AgentProposalModel");
const PostModel_1 = require("../models/PostModel");
const tools_1 = require("./tools");
jest.mock('../models/PostModel', () => ({
    PostModel: {
        findById: jest.fn(),
        find: jest.fn(),
    },
}));
jest.mock('../models/AgentProposalModel', () => ({
    AgentProposalModel: {
        create: jest.fn(),
        deleteOne: jest.fn(),
    },
}));
const mockedPostModel = jest.mocked(PostModel_1.PostModel);
const mockedProposalModel = jest.mocked(AgentProposalModel_1.AgentProposalModel);
function makePost(userId, options = {}) {
    var _a, _b;
    return {
        _id: (_a = options.id) !== null && _a !== void 0 ? _a : new mongoose_1.Types.ObjectId(),
        title: 'Topic title',
        subtitle: '',
        img: '',
        views: 0,
        createdAt: Date.now(),
        tags: ['existing'],
        blocks: [{ type: 'TEXT', id: 'block-1', paragraphs: ['Body text'] }],
        userId,
        published: (_b = options.published) !== null && _b !== void 0 ? _b : false,
        updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    };
}
function leanQuery(value) {
    return { lean: jest.fn().mockResolvedValue(value) };
}
function userTools(userId, targetPostId, roles = ['USER']) {
    return new tools_1.AgentTools({
        user: { id: userId.toString(), roles },
        postId: targetPostId,
    });
}
describe('AgentTools permissions', () => {
    beforeEach(() => {
        jest.clearAllMocks();
    });
    it("does not return another USER's unpublished post from search", () => __awaiter(void 0, void 0, void 0, function* () {
        const userId = new mongoose_1.Types.ObjectId();
        const otherUserId = new mongoose_1.Types.ObjectId();
        const ownDraft = makePost(userId);
        const published = makePost(otherUserId, { published: true });
        const otherDraft = makePost(otherUserId);
        mockedPostModel.find.mockReturnValue({
            limit: jest.fn().mockReturnThis(),
            lean: jest.fn().mockResolvedValue([ownDraft, published, otherDraft]),
        });
        const tools = userTools(userId, ownDraft._id.toString());
        const results = yield tools.execute('searchPosts', { query: 'topic' });
        expect(results).toEqual([
            { id: ownDraft._id.toString(), title: 'Topic title', tags: ['existing'] },
            { id: published._id.toString(), title: 'Topic title', tags: ['existing'] },
        ]);
    }));
    it('checks posts.view before returning post content', () => __awaiter(void 0, void 0, void 0, function* () {
        const userId = new mongoose_1.Types.ObjectId();
        const target = makePost(new mongoose_1.Types.ObjectId());
        mockedPostModel.findById.mockReturnValue(leanQuery(target));
        const tools = userTools(userId, target._id.toString());
        yield expect(tools.execute('getPost', {
            postId: target._id.toString(),
        })).rejects.toMatchObject({
            name: 'AgentToolError',
            code: 'FORBIDDEN',
        });
    }));
    it('checks posts.update before storing a proposal', () => __awaiter(void 0, void 0, void 0, function* () {
        const userId = new mongoose_1.Types.ObjectId();
        const target = makePost(new mongoose_1.Types.ObjectId());
        mockedPostModel.findById.mockReturnValue(leanQuery(target));
        const tools = userTools(userId, target._id.toString());
        yield expect(tools.execute('proposeEdit', {
            postId: target._id.toString(),
            title: 'New title',
            tags: ['new'],
        })).rejects.toMatchObject({
            name: 'AgentToolError',
            code: 'FORBIDDEN',
        });
        expect(mockedProposalModel.create).not.toHaveBeenCalled();
    }));
    it('rejects attempts to read or edit an post outside the run target', () => __awaiter(void 0, void 0, void 0, function* () {
        const userId = new mongoose_1.Types.ObjectId();
        const target = new mongoose_1.Types.ObjectId();
        const tools = userTools(userId, target.toString());
        yield expect(tools.execute('getPost', {
            postId: new mongoose_1.Types.ObjectId().toString(),
        })).rejects.toMatchObject({ code: 'INVALID_OUTPUT' });
        yield expect(tools.execute('proposeEdit', {
            postId: new mongoose_1.Types.ObjectId().toString(),
            title: 'New title',
            tags: [],
        })).rejects.toMatchObject({ code: 'INVALID_OUTPUT' });
        expect(mockedPostModel.findById).not.toHaveBeenCalled();
    }));
    it('adds Improved once when storing a title without the prefix', () => __awaiter(void 0, void 0, void 0, function* () {
        const userId = new mongoose_1.Types.ObjectId();
        const target = makePost(userId);
        mockedPostModel.findById.mockReturnValue(leanQuery(target));
        mockedProposalModel.create.mockResolvedValue({
            _id: new mongoose_1.Types.ObjectId(),
        });
        const tools = userTools(userId, target._id.toString());
        const result = yield tools.execute('proposeEdit', {
            postId: target._id.toString(),
            title: 'healthily that ah beard revenue',
            tags: ['healthily'],
        });
        expect(result).toMatchObject({
            after: { title: 'Improved: healthily that ah beard revenue' },
        });
        expect(mockedProposalModel.create).toHaveBeenCalledWith(expect.objectContaining({
            after: {
                title: 'Improved: healthily that ah beard revenue',
                tags: ['healthily'],
            },
        }));
    }));
});
