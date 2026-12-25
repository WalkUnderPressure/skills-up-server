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
const mongoose_1 = require("mongoose");
const express_1 = __importDefault(require("express"));
const zod_1 = require("zod");
const rbac_1 = require("../../middlewares/rbac");
const PostModel_1 = require("../../models/PostModel");
const createObjectId_1 = __importDefault(require("../../lib/createObjectId"));
const permissions_1 = require("../../permissions");
const router = express_1.default.Router();
const PostBlockSchema = zod_1.z.discriminatedUnion('type', [
    zod_1.z.object({
        id: zod_1.z.string(),
        type: zod_1.z.literal('CODE'),
        code: zod_1.z.string(),
    }),
    zod_1.z.object({
        id: zod_1.z.string(),
        type: zod_1.z.literal('IMAGE'),
        src: zod_1.z.string(),
        title: zod_1.z.string(),
    }),
    zod_1.z.object({
        id: zod_1.z.string(),
        type: zod_1.z.literal('TEXT'),
        paragraphs: zod_1.z.array(zod_1.z.string()),
        title: zod_1.z.string().optional(),
    }),
]);
const EditablePostSchema = zod_1.z.object({
    title: zod_1.z.string(),
    subtitle: zod_1.z.string(),
    img: zod_1.z.string(),
    tags: zod_1.z.array(zod_1.z.string()),
    blocks: zod_1.z.array(PostBlockSchema),
    published: zod_1.z.boolean().optional(),
});
const CreatePostSchema = EditablePostSchema;
const UpdatePostSchema = EditablePostSchema.partial().refine((post) => Object.keys(post).length > 0);
// /posts/:postId
router.get('/:postId', (0, rbac_1.enforcePermission)({
    resource: 'posts',
    action: 'view',
    loadData: (req) => __awaiter(void 0, void 0, void 0, function* () {
        return PostModel_1.PostModel.findOne({ _id: req.params.postId }).populate('profile');
    }),
}), (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const { postId } = req.params;
    try {
        const post = yield PostModel_1.PostModel.findOne({ _id: postId }).populate('profile');
        return res.json(post);
    }
    catch (error) {
        return res.json({ message: "Can't find post with provided id" });
    }
}));
const DEFAULT_PER_PAGE = 20;
const DEFAULT_PAGE = 1;
// /posts/?_limit=10&_page=2&_sort=views&_order=asc&tags=IT&q=async
router.get('/', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a, _b, _c;
    const { _limit = DEFAULT_PER_PAGE, _page = DEFAULT_PAGE, _sort = '', _order = 'asc', tags = [], q = '', } = req.query;
    const limit = (_a = Number.parseInt(String(_limit))) !== null && _a !== void 0 ? _a : DEFAULT_PER_PAGE;
    const page = (_b = Number.parseInt(String(_page))) !== null && _b !== void 0 ? _b : DEFAULT_PAGE;
    const skip = (page - 1) * limit;
    const findQuery = {};
    let sortQuery = [];
    if (tags.length) {
        findQuery.tags = { $in: tags };
    }
    if (q) {
        findQuery.$or = [
            { title: { $regex: q, $options: 'i' } },
            { subtitle: { $regex: q, $options: 'i' } },
        ];
    }
    if (_sort && _order) {
        sortQuery.push([String(_sort), _order]);
    }
    (0, rbac_1.applyListFilter)((_c = req.user) !== null && _c !== void 0 ? _c : null, findQuery);
    const posts = yield PostModel_1.PostModel
        .find(findQuery)
        .sort(sortQuery)
        .skip(skip)
        .limit(limit)
        .populate('profile');
    return res.json(posts);
}));
// /posts/
router.post('', (0, rbac_1.enforcePermission)({
    resource: 'posts',
    action: 'create',
}), (req, res, next) => __awaiter(void 0, void 0, void 0, function* () {
    const parsedPost = CreatePostSchema.safeParse(req.body);
    if (!parsedPost.success) {
        return res.status(400).json({ error: 'Invalid post data' });
    }
    const { id: currentUserId } = req.user;
    try {
        const savedPost = yield (yield PostModel_1.PostModel.create(Object.assign(Object.assign({}, parsedPost.data), { userId: currentUserId }))).populate('profile');
        return res.json(savedPost);
    }
    catch (error) {
        return next(error);
    }
}));
// /posts/:postId
router.patch('/:postId', (req, res, next) => __awaiter(void 0, void 0, void 0, function* () {
    if (!req.user) {
        return res.status(401).json({ error: 'Unauthenticated' });
    }
    if (!mongoose_1.Types.ObjectId.isValid(req.user.id)) {
        return res.status(401).json({ error: 'Unauthenticated' });
    }
    if (!mongoose_1.Types.ObjectId.isValid(req.params.postId)) {
        return res.status(404).json({ error: 'Not found' });
    }
    try {
        const post = yield PostModel_1.PostModel.findOne({ _id: req.params.postId });
        if (!post) {
            return res.status(404).json({ error: 'Not found' });
        }
        const permitted = (0, permissions_1.hasPermission)({
            user: Object.assign(Object.assign({}, req.user), { id: (0, createObjectId_1.default)(req.user.id) }),
            resource: 'posts',
            action: 'update',
            data: post,
        });
        if (!permitted) {
            return res.status(403).json({ error: 'Forbidden' });
        }
        const parsedPost = UpdatePostSchema.safeParse(req.body);
        if (!parsedPost.success) {
            return res.status(400).json({ error: 'Invalid post data' });
        }
        const updatedPost = yield PostModel_1.PostModel.findOneAndUpdate({ _id: req.params.postId }, { $set: parsedPost.data }, { new: true, runValidators: true }).populate('profile');
        if (!updatedPost) {
            return res.status(404).json({ error: 'Not found' });
        }
        return res.json(updatedPost);
    }
    catch (error) {
        return next(error);
    }
}));
// /posts/:postId
router.delete('/:postId', (0, rbac_1.enforcePermission)({
    resource: 'posts',
    action: 'delete',
    loadData: (req) => __awaiter(void 0, void 0, void 0, function* () {
        return PostModel_1.PostModel.findOne({ _id: req.params.postId }).populate('profile');
    }),
}), (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const { postId } = req.params;
    try {
        yield PostModel_1.PostModel.deleteOne({ _id: postId });
        return res.json({ status: 200, message: "Post deleted!" });
    }
    catch (error) {
        return res.json({ message: "Can't delete post with provided id" });
    }
}));
exports.default = router;
