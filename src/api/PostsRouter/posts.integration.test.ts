import express from 'express';
import request from 'supertest';
import cookieParser from 'cookie-parser';

import { AuthRequest, RequestAuthUser } from '../../types/auth';
import createObjectId from '../../lib/createObjectId';
import { mockQuery } from '../../common/tests-utils';
import { PostModel } from '../../models/PostModel';
import { UserRoles } from '../../types/auth/roles';
import { Post } from '../../types/entities/Post';
import postsRouter from '.';

jest.mock('../../models/PostModel', () => ({
  PostModel: {
    findOne: jest.fn(),
    find: jest.fn(),
    create: jest.fn(),
    deleteOne: jest.fn(),
  },
  PostType: {},
}));

const MockedPostModel = PostModel as unknown as Record<
  'findOne' | 'find' | 'create' | 'deleteOne',
  jest.Mock
>;

/**
 * One-liners for stubbing the model:
 *   stubPostModel.findOne(post)
 *   stubPostModel.find([a, b])
 *   stubPostModel.deleteOne({ deletedCount: 1 })
 *   stubPostModel.create(post)   // create returns a plain promise, not a Query
 */
const stubPostModel = {
  findOne: <T>(result: T) => MockedPostModel.findOne.mockReturnValue(mockQuery(result)),
  find: <T>(result: T) => MockedPostModel.find.mockReturnValue(mockQuery(result)),
  deleteOne: <T>(result: T) => MockedPostModel.deleteOne.mockReturnValue(mockQuery(result)),
  create: <T>(result: T) => MockedPostModel.create.mockResolvedValue(result),
};

const publishedPostId = createObjectId();
const unpublishedPostId = createObjectId();
const otherUserUnpublishedId = createObjectId();

const guestId = createObjectId();
const userOneId = createObjectId();
const userTwoId = createObjectId();
const adminId = createObjectId();

const publishedPost: Post = {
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

const unpublishedPost: Post = {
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

const otherUserUnpublished: Post = {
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

const makeUser = (id: string, roles: Array<UserRoles>) => ({ id, roles });

function createTestApp(user: RequestAuthUser | null) {
  const app = express();

  app.use(express.json());
  app.use(cookieParser());

  app.use('/posts', (req: AuthRequest, _res, next) => {
    req.user = user ?? undefined;
    next();
  });

  app.use('/posts', postsRouter);

  return app;
}

describe('Posts API — RBAC enforcement', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('GET /posts/:postId — view', () => {
    it('GUEST can view published post', async () => {
      stubPostModel.findOne(publishedPost);

      const app = createTestApp(makeUser(guestId.toString(), ['GUEST']));
      const res = await request(app).get(`/posts/${publishedPostId}`);
      expect(res.status).toBe(200);

      expect(String(res.body._id)).toBe(publishedPostId.toString());
    });

    it('GUEST cannot view unpublished post', async () => {
      stubPostModel.findOne(unpublishedPost);

      const app = createTestApp(makeUser(guestId.toString(), ['GUEST']));
      const res = await request(app).get(`/posts/${unpublishedPostId}`);

      expect(res.status).toBe(403);
    });

    it('USER can view own unpublished draft', async () => {
      stubPostModel.findOne(unpublishedPost);

      const app = createTestApp(makeUser(userOneId.toString(), ['USER']));
      const res = await request(app).get(`/posts/${unpublishedPostId}`);
      expect(res.status).toBe(200);
    });

    it('USER cannot view other user unpublished draft', async () => {
      stubPostModel.findOne(otherUserUnpublished);

      const app = createTestApp(makeUser(userOneId.toString(), ['USER']));
      const res = await request(app).get(`/posts/${otherUserUnpublishedId}`);
      expect(res.status).toBe(403);
    });

    it('ADMIN can view any post', async () => {
      stubPostModel.findOne(otherUserUnpublished);

      const app = createTestApp(makeUser(adminId.toString(), ['ADMIN']));
      const res = await request(app).get(`/posts/${otherUserUnpublishedId}`);
      expect(res.status).toBe(200);
    });

    it('unauthenticated gets 401', async () => {
      stubPostModel.findOne(publishedPost);

      const app = createTestApp(null);
      const res = await request(app).get(`/posts/${publishedPostId}`);
      expect(res.status).toBe(401);
    });
  });

  describe('GET /posts — list filtering', () => {
    it('GUEST only gets published posts', async () => {
      stubPostModel.find([publishedPost]);

      const app = createTestApp(makeUser(guestId.toString(), ['GUEST']));
      const res = await request(app).get('/posts');

      expect(res.status).toBe(200);
      expect(Array.isArray(res.body)).toBeTruthy();
      expect(JSON.stringify(res.body)).toEqual(JSON.stringify([publishedPost]));
      expect(MockedPostModel.find).toHaveBeenCalledTimes(1);
      expect(MockedPostModel.find).toHaveBeenCalledWith({ published: true });
    });

    it('USER gets published or own drafts', async () => {
      stubPostModel.find([publishedPost, unpublishedPost]);

      const app = createTestApp(makeUser(userOneId.toString(), ['USER']));
      const res = await request(app).get('/posts');

      expect(res.status).toBe(200);
      expect(JSON.stringify(res.body)).toEqual(JSON.stringify([publishedPost, unpublishedPost]));
      expect(MockedPostModel.find).toHaveBeenCalledTimes(1);
      expect(MockedPostModel.find).toHaveBeenCalledWith({
        $or: [{ published: true }, { userId: userOneId.toString() }],
      });
    });

    it('ADMIN gets all posts', async () => {
      const allPosts = [publishedPost, unpublishedPost, otherUserUnpublished];
      stubPostModel.find(allPosts);

      const app = createTestApp(makeUser(adminId.toString(), ['ADMIN']));
      const res = await request(app).get('/posts');

      expect(res.status).toBe(200);
      expect(JSON.stringify(res.body) ).toEqual(JSON.stringify(allPosts));
      expect(MockedPostModel.find).toHaveBeenCalledTimes(1);
      expect(MockedPostModel.find).toHaveBeenCalledWith({});
    });
  });

  describe('POST /posts — create', () => {
    const body = { title: 'New Post', subtitle: 'Sub', img: 'img.jpg', tags: [], blocks: [] };

    it('USER can create post', async () => {
      stubPostModel.create(publishedPost);

      const app = createTestApp(makeUser(userOneId.toString(), ['USER']));
      const res = await request(app).post('/posts').send(body);

      expect(res.status).toBe(200);
      expect(MockedPostModel.create).toHaveBeenCalledTimes(1);
      expect(MockedPostModel.create).toHaveBeenCalledWith({
        ...body,
        userId: userOneId.toString(),
      });
    });

    it('GUEST cannot create post', async () => {
      const app = createTestApp(makeUser(guestId.toString(), ['GUEST']));
      const res = await request(app).post('/posts').send(body);
      expect(res.status).toBe(403);
    });

    it('unauthenticated gets 401', async () => {
      const app = createTestApp(null);
      const res = await request(app).post('/posts').send(body);
      expect(res.status).toBe(401);
    });
  });

  describe('DELETE /posts/:postId — delete', () => {
    it('USER can delete own post', async () => {
      stubPostModel.findOne(unpublishedPost);
      stubPostModel.deleteOne({ deletedCount: 1 });

      const app = createTestApp(makeUser(userOneId.toString(), ['USER']));
      const res = await request(app).delete(`/posts/${unpublishedPostId}`);
      expect(res.status).toBe(200);
    });

    it('USER cannot delete other user post', async () => {
      stubPostModel.findOne(otherUserUnpublished);

      const app = createTestApp(makeUser(userOneId.toString(), ['USER']));
      const res = await request(app).delete(`/posts/${otherUserUnpublishedId}`);
      expect(res.status).toBe(403);
    });

    it('ADMIN can delete any post', async () => {
      stubPostModel.findOne(otherUserUnpublished);
      stubPostModel.deleteOne({ deletedCount: 1 });

      const app = createTestApp(makeUser(adminId.toString(), ['ADMIN']));
      const res = await request(app).delete(`/posts/${otherUserUnpublishedId}`);
      expect(res.status).toBe(200);
    });

    it('GUEST cannot delete post', async () => {
      stubPostModel.findOne(publishedPost);

      const app = createTestApp(makeUser(guestId.toString(), ['GUEST']));
      const res = await request(app).delete(`/posts/${publishedPostId}`);
      expect(res.status).toBe(403);
    });
  });
});
