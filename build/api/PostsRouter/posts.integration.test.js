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
const supertest_1 = __importDefault(require("supertest"));
const cookie_parser_1 = __importDefault(require("cookie-parser"));
const createObjectId_1 = __importDefault(require("../../lib/createObjectId"));
const tests_utils_1 = require("../../common/tests-utils");
const PostModel_1 = require("../../models/PostModel");
const _1 = __importDefault(require("."));
jest.mock('../../models/PostModel', () => ({
    PostModel: {
        findOne: jest.fn(),
        find: jest.fn(),
        create: jest.fn(),
        findOneAndUpdate: jest.fn(),
        deleteOne: jest.fn(),
    },
    PostType: {},
}));
const MockedPostModel = PostModel_1.PostModel;
/**
 * One-liners for stubbing the model:
 *   stubPostModel.findOne(post)
 *   stubPostModel.find([a, b])
 *   stubPostModel.deleteOne({ deletedCount: 1 })
 *   stubPostModel.create(post)   // create returns a plain promise, not a Query
 */
const stubPostModel = {
    findOne: (result) => MockedPostModel.findOne.mockReturnValue((0, tests_utils_1.mockQuery)(result)),
    find: (result) => MockedPostModel.find.mockReturnValue((0, tests_utils_1.mockQuery)(result)),
    deleteOne: (result) => MockedPostModel.deleteOne.mockReturnValue((0, tests_utils_1.mockQuery)(result)),
    create: (result) => MockedPostModel.create.mockResolvedValue(result),
    findOneAndUpdate: (result) => MockedPostModel.findOneAndUpdate.mockReturnValue((0, tests_utils_1.mockQuery)(result)),
};
const publishedPostId = (0, createObjectId_1.default)();
const unpublishedPostId = (0, createObjectId_1.default)();
const otherUserUnpublishedId = (0, createObjectId_1.default)();
const guestId = (0, createObjectId_1.default)();
const userOneId = (0, createObjectId_1.default)();
const userTwoId = (0, createObjectId_1.default)();
const adminId = (0, createObjectId_1.default)();
const publishedPost = {
    _id: publishedPostId,
    title: 'Published Post',
    subtitle: 'Sub',
    img: 'img.jpg',
    views: 0,
    createdAt: Date.now(),
    tags: [],
    blocks: [],
    userId: userOneId,
    published: true,
};
const unpublishedPost = {
    _id: unpublishedPostId,
    title: 'Draft Post',
    subtitle: 'Sub',
    img: 'img.jpg',
    views: 0,
    createdAt: Date.now(),
    tags: [],
    blocks: [],
    userId: userOneId,
    published: false,
};
const otherUserUnpublished = {
    _id: otherUserUnpublishedId,
    title: "Other's Draft",
    subtitle: 'Sub',
    img: 'img.jpg',
    views: 0,
    createdAt: Date.now(),
    tags: [],
    blocks: [],
    userId: userTwoId,
    published: false,
};
const makeUser = (id, roles) => ({ id, roles });
function createTestApp(user) {
    const app = (0, express_1.default)();
    app.use(express_1.default.json());
    app.use((0, cookie_parser_1.default)());
    app.use('/posts', (req, _res, next) => {
        req.user = user !== null && user !== void 0 ? user : undefined;
        next();
    });
    app.use('/posts', _1.default);
    return app;
}
describe('Posts API — RBAC enforcement', () => {
    beforeEach(() => {
        jest.clearAllMocks();
    });
    describe('GET /posts/:postId — view', () => {
        it('GUEST can view published post', () => __awaiter(void 0, void 0, void 0, function* () {
            stubPostModel.findOne(publishedPost);
            const app = createTestApp(makeUser(guestId.toString(), ['GUEST']));
            const res = yield (0, supertest_1.default)(app).get(`/posts/${publishedPostId}`);
            expect(res.status).toBe(200);
            expect(String(res.body._id)).toBe(publishedPostId.toString());
        }));
        it('GUEST cannot view unpublished post', () => __awaiter(void 0, void 0, void 0, function* () {
            stubPostModel.findOne(unpublishedPost);
            const app = createTestApp(makeUser(guestId.toString(), ['GUEST']));
            const res = yield (0, supertest_1.default)(app).get(`/posts/${unpublishedPostId}`);
            expect(res.status).toBe(403);
        }));
        it('USER can view own unpublished draft', () => __awaiter(void 0, void 0, void 0, function* () {
            stubPostModel.findOne(unpublishedPost);
            const app = createTestApp(makeUser(userOneId.toString(), ['USER']));
            const res = yield (0, supertest_1.default)(app).get(`/posts/${unpublishedPostId}`);
            expect(res.status).toBe(200);
        }));
        it('USER cannot view other user unpublished draft', () => __awaiter(void 0, void 0, void 0, function* () {
            stubPostModel.findOne(otherUserUnpublished);
            const app = createTestApp(makeUser(userOneId.toString(), ['USER']));
            const res = yield (0, supertest_1.default)(app).get(`/posts/${otherUserUnpublishedId}`);
            expect(res.status).toBe(403);
        }));
        it('ADMIN can view any post', () => __awaiter(void 0, void 0, void 0, function* () {
            stubPostModel.findOne(otherUserUnpublished);
            const app = createTestApp(makeUser(adminId.toString(), ['ADMIN']));
            const res = yield (0, supertest_1.default)(app).get(`/posts/${otherUserUnpublishedId}`);
            expect(res.status).toBe(200);
        }));
        it('unauthenticated gets 401', () => __awaiter(void 0, void 0, void 0, function* () {
            stubPostModel.findOne(publishedPost);
            const app = createTestApp(null);
            const res = yield (0, supertest_1.default)(app).get(`/posts/${publishedPostId}`);
            expect(res.status).toBe(401);
        }));
    });
    describe('GET /posts — list filtering', () => {
        it('GUEST only gets published posts', () => __awaiter(void 0, void 0, void 0, function* () {
            stubPostModel.find([publishedPost]);
            const app = createTestApp(makeUser(guestId.toString(), ['GUEST']));
            const res = yield (0, supertest_1.default)(app).get('/posts');
            expect(res.status).toBe(200);
            expect(Array.isArray(res.body)).toBeTruthy();
            expect(JSON.stringify(res.body)).toEqual(JSON.stringify([publishedPost]));
            expect(MockedPostModel.find).toHaveBeenCalledTimes(1);
            expect(MockedPostModel.find).toHaveBeenCalledWith({ published: true });
        }));
        it('USER gets published or own drafts', () => __awaiter(void 0, void 0, void 0, function* () {
            stubPostModel.find([publishedPost, unpublishedPost]);
            const app = createTestApp(makeUser(userOneId.toString(), ['USER']));
            const res = yield (0, supertest_1.default)(app).get('/posts');
            expect(res.status).toBe(200);
            expect(JSON.stringify(res.body)).toEqual(JSON.stringify([publishedPost, unpublishedPost]));
            expect(MockedPostModel.find).toHaveBeenCalledTimes(1);
            expect(MockedPostModel.find).toHaveBeenCalledWith({
                $or: [{ published: true }, { userId: userOneId.toString() }],
            });
        }));
        it('ADMIN gets all posts', () => __awaiter(void 0, void 0, void 0, function* () {
            const allPosts = [publishedPost, unpublishedPost, otherUserUnpublished];
            stubPostModel.find(allPosts);
            const app = createTestApp(makeUser(adminId.toString(), ['ADMIN']));
            const res = yield (0, supertest_1.default)(app).get('/posts');
            expect(res.status).toBe(200);
            expect(JSON.stringify(res.body)).toEqual(JSON.stringify(allPosts));
            expect(MockedPostModel.find).toHaveBeenCalledTimes(1);
            expect(MockedPostModel.find).toHaveBeenCalledWith({});
        }));
    });
    describe('POST /posts — create', () => {
        const body = {
            title: 'New Post',
            subtitle: 'Sub',
            img: 'img.jpg',
            tags: [],
            blocks: [],
            published: false,
        };
        it('USER can create post', () => __awaiter(void 0, void 0, void 0, function* () {
            const createdPost = Object.assign(Object.assign({}, publishedPost), { populate: jest.fn().mockResolvedValue(publishedPost) });
            stubPostModel.create(createdPost);
            const app = createTestApp(makeUser(userOneId.toString(), ['USER']));
            const res = yield (0, supertest_1.default)(app).post('/posts').send(Object.assign(Object.assign({}, body), { id: 'client-id', userId: userTwoId.toString(), views: 100, createdAt: 1 }));
            expect(res.status).toBe(200);
            expect(MockedPostModel.create).toHaveBeenCalledTimes(1);
            expect(MockedPostModel.create).toHaveBeenCalledWith(Object.assign(Object.assign({}, body), { userId: userOneId.toString() }));
            expect(res.body._id).toBe(publishedPostId.toString());
        }));
        it('rejects invalid post data', () => __awaiter(void 0, void 0, void 0, function* () {
            const app = createTestApp(makeUser(userOneId.toString(), ['USER']));
            const res = yield (0, supertest_1.default)(app).post('/posts').send(Object.assign(Object.assign({}, body), { tags: 'not-an-array' }));
            expect(res.status).toBe(400);
            expect(res.body.error).toBe('Invalid post data');
            expect(MockedPostModel.create).not.toHaveBeenCalled();
        }));
        it('GUEST cannot create post', () => __awaiter(void 0, void 0, void 0, function* () {
            const app = createTestApp(makeUser(guestId.toString(), ['GUEST']));
            const res = yield (0, supertest_1.default)(app).post('/posts').send(body);
            expect(res.status).toBe(403);
        }));
        it('unauthenticated gets 401', () => __awaiter(void 0, void 0, void 0, function* () {
            const app = createTestApp(null);
            const res = yield (0, supertest_1.default)(app).post('/posts').send(body);
            expect(res.status).toBe(401);
        }));
    });
    describe('PATCH /posts/:postId — update', () => {
        it('USER can update own post and server-managed fields are ignored', () => __awaiter(void 0, void 0, void 0, function* () {
            const updatedPost = Object.assign(Object.assign({}, unpublishedPost), { title: 'Updated title', published: true });
            stubPostModel.findOne(unpublishedPost);
            stubPostModel.findOneAndUpdate(updatedPost);
            const app = createTestApp(makeUser(userOneId.toString(), ['USER']));
            const res = yield (0, supertest_1.default)(app).patch(`/posts/${unpublishedPostId}`).send({
                title: 'Updated title',
                published: true,
                userId: userTwoId.toString(),
                views: 500,
                createdAt: 1,
                id: 'client-id',
            });
            expect(res.status).toBe(200);
            expect(res.body.title).toBe('Updated title');
            expect(res.body.userId).toBe(userOneId.toString());
            expect(MockedPostModel.findOneAndUpdate).toHaveBeenCalledWith({ _id: unpublishedPostId.toString() }, { $set: { title: 'Updated title', published: true } }, { new: true, runValidators: true });
        }));
        it('ADMIN can update another user post', () => __awaiter(void 0, void 0, void 0, function* () {
            const updatedPost = Object.assign(Object.assign({}, otherUserUnpublished), { subtitle: 'Admin edit' });
            stubPostModel.findOne(otherUserUnpublished);
            stubPostModel.findOneAndUpdate(updatedPost);
            const app = createTestApp(makeUser(adminId.toString(), ['ADMIN']));
            const res = yield (0, supertest_1.default)(app)
                .patch(`/posts/${otherUserUnpublishedId}`)
                .send({ subtitle: 'Admin edit' });
            expect(res.status).toBe(200);
            expect(res.body.subtitle).toBe('Admin edit');
        }));
        it('returns 404 when the post does not exist', () => __awaiter(void 0, void 0, void 0, function* () {
            stubPostModel.findOne(null);
            const app = createTestApp(makeUser(userOneId.toString(), ['USER']));
            const res = yield (0, supertest_1.default)(app).patch(`/posts/${unpublishedPostId}`).send({ title: 'Edit' });
            expect(res.status).toBe(404);
            expect(res.body.error).toBe('Not found');
            expect(MockedPostModel.findOneAndUpdate).not.toHaveBeenCalled();
        }));
        it('rejects invalid update data', () => __awaiter(void 0, void 0, void 0, function* () {
            stubPostModel.findOne(unpublishedPost);
            const app = createTestApp(makeUser(userOneId.toString(), ['USER']));
            const res = yield (0, supertest_1.default)(app)
                .patch(`/posts/${unpublishedPostId}`)
                .send({ published: 'yes' });
            expect(res.status).toBe(400);
            expect(res.body.error).toBe('Invalid post data');
            expect(MockedPostModel.findOneAndUpdate).not.toHaveBeenCalled();
        }));
        it('rejects an empty update', () => __awaiter(void 0, void 0, void 0, function* () {
            stubPostModel.findOne(unpublishedPost);
            const app = createTestApp(makeUser(userOneId.toString(), ['USER']));
            const res = yield (0, supertest_1.default)(app).patch(`/posts/${unpublishedPostId}`).send({});
            expect(res.status).toBe(400);
            expect(MockedPostModel.findOneAndUpdate).not.toHaveBeenCalled();
        }));
        it('USER cannot update another user post', () => __awaiter(void 0, void 0, void 0, function* () {
            stubPostModel.findOne(otherUserUnpublished);
            const app = createTestApp(makeUser(userOneId.toString(), ['USER']));
            const res = yield (0, supertest_1.default)(app)
                .patch(`/posts/${otherUserUnpublishedId}`)
                .send({ title: 'Not allowed' });
            expect(res.status).toBe(403);
            expect(res.body.error).toBe('Forbidden');
            expect(MockedPostModel.findOneAndUpdate).not.toHaveBeenCalled();
        }));
        it('unauthenticated gets 401', () => __awaiter(void 0, void 0, void 0, function* () {
            const app = createTestApp(null);
            const res = yield (0, supertest_1.default)(app).patch(`/posts/${unpublishedPostId}`).send({ title: 'Edit' });
            expect(res.status).toBe(401);
            expect(res.body.error).toBe('Unauthenticated');
            expect(MockedPostModel.findOne).not.toHaveBeenCalled();
        }));
    });
    describe('DELETE /posts/:postId — delete', () => {
        it('USER can delete own post', () => __awaiter(void 0, void 0, void 0, function* () {
            stubPostModel.findOne(unpublishedPost);
            stubPostModel.deleteOne({ deletedCount: 1 });
            const app = createTestApp(makeUser(userOneId.toString(), ['USER']));
            const res = yield (0, supertest_1.default)(app).delete(`/posts/${unpublishedPostId}`);
            expect(res.status).toBe(200);
        }));
        it('USER cannot delete other user post', () => __awaiter(void 0, void 0, void 0, function* () {
            stubPostModel.findOne(otherUserUnpublished);
            const app = createTestApp(makeUser(userOneId.toString(), ['USER']));
            const res = yield (0, supertest_1.default)(app).delete(`/posts/${otherUserUnpublishedId}`);
            expect(res.status).toBe(403);
        }));
        it('ADMIN can delete any post', () => __awaiter(void 0, void 0, void 0, function* () {
            stubPostModel.findOne(otherUserUnpublished);
            stubPostModel.deleteOne({ deletedCount: 1 });
            const app = createTestApp(makeUser(adminId.toString(), ['ADMIN']));
            const res = yield (0, supertest_1.default)(app).delete(`/posts/${otherUserUnpublishedId}`);
            expect(res.status).toBe(200);
        }));
        it('GUEST cannot delete post', () => __awaiter(void 0, void 0, void 0, function* () {
            stubPostModel.findOne(publishedPost);
            const app = createTestApp(makeUser(guestId.toString(), ['GUEST']));
            const res = yield (0, supertest_1.default)(app).delete(`/posts/${publishedPostId}`);
            expect(res.status).toBe(403);
        }));
    });
});
