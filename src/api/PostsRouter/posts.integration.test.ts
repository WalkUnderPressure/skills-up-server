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
    findOneAndUpdate: jest.fn(),
    deleteOne: jest.fn(),
  },
  PostType: {},
}));

const MockedPostModel = PostModel as unknown as Record<
  'findOne' | 'find' | 'create' | 'findOneAndUpdate' | 'deleteOne',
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
  findOneAndUpdate: <T>(result: T) =>
    MockedPostModel.findOneAndUpdate.mockReturnValue(mockQuery(result)),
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
    const body = {
      title: 'New Post',
      subtitle: 'Sub',
      img: 'img.jpg',
      tags: [],
      blocks: [],
      published: false,
    };

    it('USER can create post', async () => {
      const createdPost = {
        ...publishedPost,
        populate: jest.fn().mockResolvedValue(publishedPost),
      };
      stubPostModel.create(createdPost);

      const app = createTestApp(makeUser(userOneId.toString(), ['USER']));
      const res = await request(app).post('/posts').send({
        ...body,
        id: 'client-id',
        userId: userTwoId.toString(),
        views: 100,
        createdAt: 1,
      });

      expect(res.status).toBe(200);
      expect(MockedPostModel.create).toHaveBeenCalledTimes(1);
      expect(MockedPostModel.create).toHaveBeenCalledWith({
        ...body,
        userId: userOneId.toString(),
      });
      expect(res.body._id).toBe(publishedPostId.toString());
    });

    it('rejects invalid post data', async () => {
      const app = createTestApp(makeUser(userOneId.toString(), ['USER']));
      const res = await request(app).post('/posts').send({ ...body, tags: 'not-an-array' });

      expect(res.status).toBe(400);
      expect(res.body.error).toBe('Invalid post data');
      expect(MockedPostModel.create).not.toHaveBeenCalled();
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

  describe('PATCH /posts/:postId — update', () => {
    it('USER can update own post and server-managed fields are ignored', async () => {
      const updatedPost = { ...unpublishedPost, title: 'Updated title', published: true };
      stubPostModel.findOne(unpublishedPost);
      stubPostModel.findOneAndUpdate(updatedPost);

      const app = createTestApp(makeUser(userOneId.toString(), ['USER']));
      const res = await request(app).patch(`/posts/${unpublishedPostId}`).send({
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
      expect(MockedPostModel.findOneAndUpdate).toHaveBeenCalledWith(
        { _id: unpublishedPostId.toString() },
        { $set: { title: 'Updated title', published: true } },
        { new: true, runValidators: true },
      );
    });

    it('ADMIN can update another user post', async () => {
      const updatedPost = { ...otherUserUnpublished, subtitle: 'Admin edit' };
      stubPostModel.findOne(otherUserUnpublished);
      stubPostModel.findOneAndUpdate(updatedPost);

      const app = createTestApp(makeUser(adminId.toString(), ['ADMIN']));
      const res = await request(app)
        .patch(`/posts/${otherUserUnpublishedId}`)
        .send({ subtitle: 'Admin edit' });

      expect(res.status).toBe(200);
      expect(res.body.subtitle).toBe('Admin edit');
    });

    it('returns 404 when the post does not exist', async () => {
      stubPostModel.findOne(null);

      const app = createTestApp(makeUser(userOneId.toString(), ['USER']));
      const res = await request(app).patch(`/posts/${unpublishedPostId}`).send({ title: 'Edit' });

      expect(res.status).toBe(404);
      expect(res.body.error).toBe('Not found');
      expect(MockedPostModel.findOneAndUpdate).not.toHaveBeenCalled();
    });

    it('rejects invalid update data', async () => {
      stubPostModel.findOne(unpublishedPost);

      const app = createTestApp(makeUser(userOneId.toString(), ['USER']));
      const res = await request(app)
        .patch(`/posts/${unpublishedPostId}`)
        .send({ published: 'yes' });

      expect(res.status).toBe(400);
      expect(res.body.error).toBe('Invalid post data');
      expect(MockedPostModel.findOneAndUpdate).not.toHaveBeenCalled();
    });

    it('rejects an empty update', async () => {
      stubPostModel.findOne(unpublishedPost);

      const app = createTestApp(makeUser(userOneId.toString(), ['USER']));
      const res = await request(app).patch(`/posts/${unpublishedPostId}`).send({});

      expect(res.status).toBe(400);
      expect(MockedPostModel.findOneAndUpdate).not.toHaveBeenCalled();
    });

    it('USER cannot update another user post', async () => {
      stubPostModel.findOne(otherUserUnpublished);

      const app = createTestApp(makeUser(userOneId.toString(), ['USER']));
      const res = await request(app)
        .patch(`/posts/${otherUserUnpublishedId}`)
        .send({ title: 'Not allowed' });

      expect(res.status).toBe(403);
      expect(res.body.error).toBe('Forbidden');
      expect(MockedPostModel.findOneAndUpdate).not.toHaveBeenCalled();
    });

    it('unauthenticated gets 401', async () => {
      const app = createTestApp(null);
      const res = await request(app).patch(`/posts/${unpublishedPostId}`).send({ title: 'Edit' });

      expect(res.status).toBe(401);
      expect(res.body.error).toBe('Unauthenticated');
      expect(MockedPostModel.findOne).not.toHaveBeenCalled();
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
