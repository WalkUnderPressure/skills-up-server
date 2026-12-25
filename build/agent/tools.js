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
exports.AgentTools = exports.AgentToolError = void 0;
exports.toToolMessage = toToolMessage;
const mongoose_1 = require("mongoose");
const zod_1 = require("zod");
const contracts_1 = require("./contracts");
const AgentProposalModel_1 = require("../models/AgentProposalModel");
const PostModel_1 = require("../models/PostModel");
const createObjectId_1 = __importDefault(require("../lib/createObjectId"));
const permissions_1 = require("../permissions");
const title_1 = require("./title");
const GetPostInput = zod_1.z.object({
    postId: zod_1.z.string().min(1),
});
const SearchPostsInput = zod_1.z.object({
    query: zod_1.z.string().max(200).default(''),
    tags: zod_1.z.array(zod_1.z.string().min(1).max(30)).max(10).default([]),
    limit: zod_1.z.number().int().min(1).max(10).default(5),
});
const ProposeEditInput = zod_1.z.object({
    postId: zod_1.z.string().min(1),
    title: contracts_1.ProposedMeta.shape.title.transform(title_1.ensureImprovedTitlePrefix),
    tags: contracts_1.ProposedMeta.shape.tags,
});
const PostResult = zod_1.z.object({
    id: zod_1.z.string(),
    title: zod_1.z.string(),
    tags: zod_1.z.array(zod_1.z.string()),
    content: zod_1.z.string(),
});
const SearchResult = zod_1.z.array(zod_1.z.object({
    id: zod_1.z.string(),
    title: zod_1.z.string(),
    tags: zod_1.z.array(zod_1.z.string()),
}));
const ProposalResult = zod_1.z.object({
    proposalId: zod_1.z.string(),
    postId: zod_1.z.string(),
    before: contracts_1.CurrentMeta,
    after: contracts_1.ProposedMeta,
});
class AgentToolError extends Error {
    constructor(code, message) {
        super(message);
        this.code = code;
        this.name = 'AgentToolError';
    }
}
exports.AgentToolError = AgentToolError;
function getAuthUser(user) {
    if (!mongoose_1.Types.ObjectId.isValid(user.id)) {
        throw new AgentToolError('UNAUTHORIZED', 'Invalid session user.');
    }
    return Object.assign(Object.assign({}, user), { id: (0, createObjectId_1.default)(user.id) });
}
function canAccess(user, post, action) {
    return (0, permissions_1.hasPermission)({
        user,
        resource: 'posts',
        action,
        data: post,
    });
}
function getPostContent(post) {
    return post.blocks.flatMap((block) => {
        if (block.type === 'TEXT') {
            return [block.title, ...block.paragraphs].filter(Boolean);
        }
        if (block.type === 'CODE')
            return [block.code];
        return [block.title];
    }).join('\n');
}
function escapeRegex(value) {
    return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
class AgentTools {
    constructor(context) {
        const user = getAuthUser(context.user);
        if (!mongoose_1.Types.ObjectId.isValid(context.postId)) {
            throw new AgentToolError('BAD_REQUEST', 'Invalid post id.');
        }
        const targetPostId = new mongoose_1.Types.ObjectId(context.postId);
        this.definitions = {
            getPost: {
                name: 'getPost',
                description: 'Read an post the current user is allowed to view.',
                inputSchema: GetPostInput,
                resultSchema: PostResult,
                execute: (rawArgs, signal) => __awaiter(this, void 0, void 0, function* () {
                    var _a, _b;
                    const args = this.parseInput(GetPostInput, rawArgs);
                    signal.throwIfAborted();
                    if (args.postId !== targetPostId.toString()) {
                        throw new AgentToolError('INVALID_OUTPUT', 'Provider requested a different post.');
                    }
                    if (!mongoose_1.Types.ObjectId.isValid(args.postId)) {
                        throw new AgentToolError('NOT_FOUND', 'Post not found.');
                    }
                    const post = yield PostModel_1.PostModel.findById(args.postId).lean();
                    signal.throwIfAborted();
                    if (!post)
                        throw new AgentToolError('NOT_FOUND', 'Post not found.');
                    if (!canAccess(user, post, 'view')) {
                        throw new AgentToolError('FORBIDDEN', 'Post is not available.');
                    }
                    return {
                        id: post._id.toString(),
                        title: (_a = post.title) !== null && _a !== void 0 ? _a : '',
                        tags: (_b = post.tags) !== null && _b !== void 0 ? _b : [],
                        content: getPostContent(post),
                    };
                }),
            },
            searchPosts: {
                name: 'searchPosts',
                description: 'Find viewable posts by text or matching tags.',
                inputSchema: SearchPostsInput,
                resultSchema: SearchResult,
                execute: (rawArgs, signal) => __awaiter(this, void 0, void 0, function* () {
                    const args = this.parseInput(SearchPostsInput, rawArgs);
                    signal.throwIfAborted();
                    const conditions = [];
                    const text = args.query.trim();
                    if (text) {
                        const textRegex = new RegExp(escapeRegex(text), 'i');
                        conditions.push({ title: textRegex }, { subtitle: textRegex }, { tags: textRegex });
                    }
                    if (args.tags.length) {
                        conditions.push({
                            tags: { $in: args.tags.map((tag) => new RegExp(`^${escapeRegex(tag)}$`, 'i')) },
                        });
                    }
                    const posts = yield PostModel_1.PostModel.find(conditions.length ? { $or: conditions } : {}).limit(50).lean();
                    signal.throwIfAborted();
                    return posts
                        .filter((post) => canAccess(user, post, 'view'))
                        .slice(0, args.limit)
                        .map((post) => {
                        var _a, _b;
                        return ({
                            id: post._id.toString(),
                            title: (_a = post.title) !== null && _a !== void 0 ? _a : '',
                            tags: (_b = post.tags) !== null && _b !== void 0 ? _b : [],
                        });
                    });
                }),
            },
            proposeEdit: {
                name: 'proposeEdit',
                description: 'Save a proposed post title and tags for user approval.',
                inputSchema: ProposeEditInput,
                resultSchema: ProposalResult,
                execute: (rawArgs, signal) => __awaiter(this, void 0, void 0, function* () {
                    var _a, _b, _c;
                    const args = this.parseInput(ProposeEditInput, rawArgs);
                    signal.throwIfAborted();
                    if (args.postId !== targetPostId.toString()) {
                        throw new AgentToolError('INVALID_OUTPUT', 'Provider proposed editing a different post.');
                    }
                    if (!mongoose_1.Types.ObjectId.isValid(args.postId)) {
                        throw new AgentToolError('NOT_FOUND', 'Post not found.');
                    }
                    const post = yield PostModel_1.PostModel.findById(args.postId).lean();
                    signal.throwIfAborted();
                    if (!post)
                        throw new AgentToolError('NOT_FOUND', 'Post not found.');
                    if (!canAccess(user, post, 'update')) {
                        throw new AgentToolError('FORBIDDEN', 'Post cannot be updated.');
                    }
                    const before = {
                        title: (_a = post.title) !== null && _a !== void 0 ? _a : '',
                        tags: (_b = post.tags) !== null && _b !== void 0 ? _b : [],
                    };
                    const after = {
                        title: (0, title_1.ensureImprovedTitlePrefix)(args.title),
                        tags: args.tags,
                    };
                    const proposal = yield AgentProposalModel_1.AgentProposalModel.create({
                        postId: post._id,
                        userId: user.id,
                        before,
                        after,
                        postUpdatedAt: (_c = post.updatedAt) !== null && _c !== void 0 ? _c : null,
                        status: 'pending',
                    });
                    if (signal.aborted) {
                        yield AgentProposalModel_1.AgentProposalModel.deleteOne({
                            _id: proposal._id,
                            status: 'pending',
                        });
                        signal.throwIfAborted();
                    }
                    return {
                        proposalId: proposal._id.toString(),
                        postId: post._id.toString(),
                        before,
                        after,
                    };
                }),
            },
        };
    }
    get specs() {
        return Object.values(this.definitions).map(({ name, description, inputSchema }) => ({ name, description, inputSchema }));
    }
    execute(name_1, args_1) {
        return __awaiter(this, arguments, void 0, function* (name, args, signal = new AbortController().signal) {
            const toolName = contracts_1.ToolName.safeParse(name);
            if (!toolName.success) {
                throw new AgentToolError('INVALID_OUTPUT', 'Provider requested an unknown tool.');
            }
            const definition = this.definitions[toolName.data];
            signal.throwIfAborted();
            const result = yield definition.execute(args, signal);
            signal.throwIfAborted();
            const validated = definition.resultSchema.safeParse(result);
            if (!validated.success) {
                throw new AgentToolError('INVALID_OUTPUT', 'Tool returned invalid output.');
            }
            return validated.data;
        });
    }
    parseInput(schema, rawArgs) {
        const parsed = schema.safeParse(rawArgs);
        if (!parsed.success) {
            throw new AgentToolError('INVALID_OUTPUT', 'Provider supplied invalid tool arguments.');
        }
        return parsed.data;
    }
}
exports.AgentTools = AgentTools;
function toToolMessage(name, callId, result) {
    return {
        role: 'tool',
        toolCallId: callId,
        name,
        content: JSON.stringify(result),
    };
}
