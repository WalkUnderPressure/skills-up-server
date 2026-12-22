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
const tests_utils_1 = require("../common/tests-utils");
const PostModel_1 = require("../models/PostModel");
const UserModel_1 = require("../models/UserModel");
const createObjectId_1 = __importDefault(require("../lib/createObjectId"));
const DashboardRouter_1 = __importDefault(require("./DashboardRouter"));
jest.mock('../models/PostModel', () => ({
    PostModel: {
        aggregate: jest.fn(),
        countDocuments: jest.fn(),
    },
}));
jest.mock('../models/UserModel', () => ({
    UserModel: {
        find: jest.fn(),
        countDocuments: jest.fn(),
    },
}));
const mockedPosts = PostModel_1.PostModel;
const mockedUsers = UserModel_1.UserModel;
function createTestApp(user) {
    const app = (0, express_1.default)();
    app.use(express_1.default.json());
    app.use('/dashboard', (req, _res, next) => {
        req.user = user !== null && user !== void 0 ? user : undefined;
        next();
    });
    app.use('/dashboard', DashboardRouter_1.default);
    return app;
}
function setUserResults(items, totalCount) {
    mockedUsers.find.mockReturnValue((0, tests_utils_1.mockQuery)(items));
    mockedUsers.countDocuments.mockReturnValue((0, tests_utils_1.mockQuery)(totalCount));
}
function setPostResults(items, totalCount) {
    mockedPosts.aggregate.mockReturnValue({
        exec: jest.fn().mockResolvedValue(items),
    });
    mockedPosts.countDocuments.mockReturnValue((0, tests_utils_1.mockQuery)(totalCount));
}
describe('Dashboard list API', () => {
    const admin = { id: (0, createObjectId_1.default)().toString(), roles: ['ADMIN'] };
    beforeEach(() => {
        jest.clearAllMocks();
    });
    it('rejects unauthenticated and non-admin users before querying', () => __awaiter(void 0, void 0, void 0, function* () {
        const unauthenticated = yield (0, supertest_1.default)(createTestApp(null)).get('/dashboard/users');
        expect(unauthenticated.status).toBe(401);
        const nonAdmin = yield (0, supertest_1.default)(createTestApp({
            id: (0, createObjectId_1.default)().toString(),
            roles: ['USER'],
        })).get('/dashboard/posts');
        expect(nonAdmin.status).toBe(403);
        expect(mockedUsers.find).not.toHaveBeenCalled();
        expect(mockedPosts.aggregate).not.toHaveBeenCalled();
    }));
    it('validates pagination bounds and rejects unknown sorting and filters', () => __awaiter(void 0, void 0, void 0, function* () {
        const app = createTestApp(admin);
        for (const url of [
            '/dashboard/users?page=0',
            '/dashboard/users?page=9999999999999999999',
            '/dashboard/users?pageSize=30',
            '/dashboard/users?sortBy=password',
            `/dashboard/users?filters=${encodeURIComponent('{"unknown":"value"}')}`,
            `/dashboard/posts?filters=${encodeURIComponent('{"status":"archived"}')}`,
            '/dashboard/posts?sortDir=sideways',
        ]) {
            const response = yield (0, supertest_1.default)(app).get(url);
            expect(response.status).toBe(400);
        }
        expect(mockedUsers.find).not.toHaveBeenCalled();
        expect(mockedPosts.aggregate).not.toHaveBeenCalled();
    }));
    it('applies user role and inclusive date filters to both results and count', () => __awaiter(void 0, void 0, void 0, function* () {
        const users = [{
                _id: (0, createObjectId_1.default)(),
                username: 'admin-user',
                roles: ['USER'],
                createdAt: 1735689600000,
                password: 'must-not-be-returned',
            }];
        setUserResults(users, 1);
        const response = yield (0, supertest_1.default)(createTestApp(admin))
            .get('/dashboard/users')
            .query({
            page: '2',
            pageSize: '20',
            sortBy: 'username',
            sortDir: 'asc',
            search: 'admin',
            filters: JSON.stringify({
                role: 'USER',
                createdFrom: '2025-01-01T00:00:00.000Z',
                createdTo: '2025-12-31',
            }),
        });
        expect(response.status).toBe(200);
        expect(response.body).toEqual({
            items: [{
                    id: users[0]._id.toString(),
                    username: 'admin-user',
                    roles: ['USER'],
                    createdAt: 1735689600000,
                }],
            totalCount: 1,
            page: 2,
            pageSize: 20,
        });
        const filter = mockedUsers.find.mock.calls[0][0];
        expect(filter.roles).toEqual({ $in: ['USER'] });
        expect(filter.createdAt).toEqual({ $gte: 1735689600000, $lte: 1767225599999 });
        expect(filter.username.$regex).toBe('admin');
        expect(filter.username.$options).toBe('i');
        expect(mockedUsers.countDocuments).toHaveBeenCalledWith(filter);
        const query = mockedUsers.find.mock.results[0].value;
        expect(query.skip).toHaveBeenCalledWith(20);
        expect(query.limit).toHaveBeenCalledWith(20);
        expect(query.sort).toHaveBeenCalledWith({ username: 1, _id: 1 });
        expect(query.select).toHaveBeenCalledWith({ username: 1, roles: 1, createdAt: 1 });
    }));
    it('adds id as the deterministic final sort key when values tie', () => __awaiter(void 0, void 0, void 0, function* () {
        setUserResults([], 3);
        const response = yield (0, supertest_1.default)(createTestApp(admin))
            .get('/dashboard/users?sortBy=createdAt&sortDir=desc');
        expect(response.status).toBe(200);
        const query = mockedUsers.find.mock.results[0].value;
        expect(query.sort).toHaveBeenCalledWith({ createdAt: -1, _id: -1 });
        expect(query.skip).toHaveBeenCalledWith(0);
        expect(query.limit).toHaveBeenCalledWith(100);
        expect(response.body).toEqual({ items: [], totalCount: 3, page: 1, pageSize: 100 });
    }));
    it('returns an empty result for an out-of-range page without clamping it', () => __awaiter(void 0, void 0, void 0, function* () {
        setUserResults([], 3);
        const response = yield (0, supertest_1.default)(createTestApp(admin))
            .get('/dashboard/users?page=4&pageSize=1000');
        expect(response.status).toBe(200);
        expect(response.body).toEqual({ items: [], totalCount: 3, page: 4, pageSize: 1000 });
        expect(mockedUsers.find.mock.results[0].value.skip).toHaveBeenCalledWith(3000);
    }));
    it('applies post status, author, and date filters and projects one author lookup', () => __awaiter(void 0, void 0, void 0, function* () {
        const authorId = (0, createObjectId_1.default)();
        const postId = (0, createObjectId_1.default)();
        setPostResults([{
                _id: postId,
                title: 'A post',
                subtitle: 'A subtitle',
                published: false,
                createdAt: 1735689600000,
                views: 10,
                userId: authorId,
                _dashboardAuthor: [{ _id: authorId, username: 'post-author' }],
                password: 'not-a-post-field',
            }], 1);
        const response = yield (0, supertest_1.default)(createTestApp(admin))
            .get('/dashboard/posts')
            .query({
            page: '1',
            pageSize: '100',
            sortBy: 'authorId',
            sortDir: 'asc',
            search: 'post',
            filters: JSON.stringify({
                status: 'draft',
                authorId: authorId.toString(),
                createdFrom: '2025-01-01',
                createdTo: '2025-12-31T23:59:59.999Z',
            }),
        });
        expect(response.status).toBe(200);
        expect(response.body).toEqual({
            items: [{
                    id: postId.toString(),
                    title: 'A post',
                    subtitle: 'A subtitle',
                    published: false,
                    createdAt: 1735689600000,
                    views: 10,
                    authorId: authorId.toString(),
                    author: { id: authorId.toString(), username: 'post-author' },
                }],
            totalCount: 1,
            page: 1,
            pageSize: 100,
        });
        const filter = mockedPosts.countDocuments.mock.calls[0][0];
        expect(filter.published).toBe(false);
        expect(filter.userId.equals(authorId)).toBe(true);
        expect(filter.createdAt).toEqual({ $gte: 1735689600000, $lte: 1767225599999 });
        expect(filter.$or).toHaveLength(2);
        expect(mockedPosts.countDocuments).toHaveBeenCalledWith(filter);
        const pipeline = mockedPosts.aggregate.mock.calls[0][0];
        expect(pipeline[1]).toEqual({ $sort: { userId: 1, _id: 1 } });
        expect(pipeline[2]).toEqual({ $skip: 0 });
        expect(pipeline[3]).toEqual({ $limit: 100 });
        expect(pipeline[4].$lookup).toMatchObject({
            from: 'users',
            localField: 'userId',
            foreignField: '_id',
        });
        expect(JSON.stringify(response.body)).not.toContain('password');
    }));
});
