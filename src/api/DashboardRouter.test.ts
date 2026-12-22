import express from 'express';
import request from 'supertest';

import { mockQuery } from '../common/tests-utils';
import { AuthRequest, RequestAuthUser } from '../types/auth';
import { PostModel } from '../models/PostModel';
import { UserModel } from '../models/UserModel';
import createObjectId from '../lib/createObjectId';
import dashboardRouter from './DashboardRouter';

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

const mockedPosts = PostModel as unknown as {
    aggregate: jest.Mock;
    countDocuments: jest.Mock;
};
const mockedUsers = UserModel as unknown as {
    find: jest.Mock;
    countDocuments: jest.Mock;
};

function createTestApp(user: RequestAuthUser | null) {
    const app = express();
    app.use(express.json());
    app.use('/dashboard', (req: AuthRequest, _res, next) => {
        req.user = user ?? undefined;
        next();
    });
    app.use('/dashboard', dashboardRouter);
    return app;
}

function setUserResults(items: unknown[], totalCount: number) {
    mockedUsers.find.mockReturnValue(mockQuery(items));
    mockedUsers.countDocuments.mockReturnValue(mockQuery(totalCount));
}

function setPostResults(items: unknown[], totalCount: number) {
    mockedPosts.aggregate.mockReturnValue({
        exec: jest.fn().mockResolvedValue(items),
    });
    mockedPosts.countDocuments.mockReturnValue(mockQuery(totalCount));
}

describe('Dashboard list API', () => {
    const admin: RequestAuthUser = { id: createObjectId().toString(), roles: ['ADMIN'] };

    beforeEach(() => {
        jest.clearAllMocks();
    });

    it('rejects unauthenticated and non-admin users before querying', async () => {
        const unauthenticated = await request(createTestApp(null)).get('/dashboard/users');
        expect(unauthenticated.status).toBe(401);

        const nonAdmin = await request(createTestApp({
            id: createObjectId().toString(),
            roles: ['USER'],
        })).get('/dashboard/posts');
        expect(nonAdmin.status).toBe(403);
        expect(mockedUsers.find).not.toHaveBeenCalled();
        expect(mockedPosts.aggregate).not.toHaveBeenCalled();
    });

    it('validates pagination bounds and rejects unknown sorting and filters', async () => {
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
            const response = await request(app).get(url);
            expect(response.status).toBe(400);
        }

        expect(mockedUsers.find).not.toHaveBeenCalled();
        expect(mockedPosts.aggregate).not.toHaveBeenCalled();
    });

    it('applies user role and inclusive date filters to both results and count', async () => {
        const users = [{
            _id: createObjectId(),
            username: 'admin-user',
            roles: ['USER'],
            createdAt: 1735689600000,
            password: 'must-not-be-returned',
        }];
        setUserResults(users, 1);

        const response = await request(createTestApp(admin))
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
    });

    it('adds id as the deterministic final sort key when values tie', async () => {
        setUserResults([], 3);

        const response = await request(createTestApp(admin))
            .get('/dashboard/users?sortBy=createdAt&sortDir=desc');

        expect(response.status).toBe(200);
        const query = mockedUsers.find.mock.results[0].value;
        expect(query.sort).toHaveBeenCalledWith({ createdAt: -1, _id: -1 });
        expect(query.skip).toHaveBeenCalledWith(0);
        expect(query.limit).toHaveBeenCalledWith(100);
        expect(response.body).toEqual({ items: [], totalCount: 3, page: 1, pageSize: 100 });
    });

    it('returns an empty result for an out-of-range page without clamping it', async () => {
        setUserResults([], 3);

        const response = await request(createTestApp(admin))
            .get('/dashboard/users?page=4&pageSize=1000');

        expect(response.status).toBe(200);
        expect(response.body).toEqual({ items: [], totalCount: 3, page: 4, pageSize: 1000 });
        expect(mockedUsers.find.mock.results[0].value.skip).toHaveBeenCalledWith(3000);
    });

    it('applies post status, author, and date filters and projects one author lookup', async () => {
        const authorId = createObjectId();
        const postId = createObjectId();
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

        const response = await request(createTestApp(admin))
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
    });
});
