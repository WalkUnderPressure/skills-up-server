import { RootFilterQuery, SortOrder, Types } from "mongoose";
import express, { Router } from "express";
import { z } from 'zod';

import { enforcePermission, applyListFilter } from '../../middlewares/rbac';
import { PostModel, PostType } from '../../models/PostModel';
import createObjectId from '../../lib/createObjectId';
import { hasPermission } from '../../permissions';
import { AuthRequest } from '../../types/auth';

const router: Router = express.Router();

const PostBlockSchema = z.discriminatedUnion('type', [
  z.object({
    id: z.string(),
    type: z.literal('CODE'),
    code: z.string(),
  }),
  z.object({
    id: z.string(),
    type: z.literal('IMAGE'),
    src: z.string(),
    title: z.string(),
  }),
  z.object({
    id: z.string(),
    type: z.literal('TEXT'),
    paragraphs: z.array(z.string()),
    title: z.string().optional(),
  }),
]);

const EditablePostSchema = z.object({
  title: z.string(),
  subtitle: z.string(),
  img: z.string(),
  tags: z.array(z.string()),
  blocks: z.array(PostBlockSchema),
  published: z.boolean().optional(),
});

const CreatePostSchema = EditablePostSchema;
const UpdatePostSchema = EditablePostSchema.partial().refine(
  (post) => Object.keys(post).length > 0,
);

// /posts/:postId
router.get('/:postId', enforcePermission({
  resource: 'posts',
  action: 'view',
  loadData: async (req) => {
    return PostModel.findOne({ _id: req.params.postId }).populate('profile');
  },
}), async (req, res) => {
    const { postId } = req.params;

    try {
        const post = await PostModel.findOne({ _id: postId }).populate('profile');

        return res.json(post);
    } catch (error) {
        return res.json({ message: "Can't find post with provided id" });
    }
});

const DEFAULT_PER_PAGE = 20;
const DEFAULT_PAGE = 1;

// /posts/?_limit=10&_page=2&_sort=views&_order=asc&tags=IT&q=async
router.get('/', async (req: AuthRequest, res) => {
    const {
        _limit = DEFAULT_PER_PAGE, _page = DEFAULT_PAGE,
        _sort = '', _order = 'asc',
        tags = [], q = '',
    } = req.query;

    const limit = Number.parseInt(String(_limit)) ?? DEFAULT_PER_PAGE;
    const page = Number.parseInt(String(_page)) ?? DEFAULT_PAGE;
    const skip = (page - 1) * limit;

    const findQuery: RootFilterQuery<PostType> = {};
    let sortQuery: Array<[string, SortOrder]> = [];

    if (tags.length) {
        findQuery.tags = { $in: tags };
    }

    if (q) {
        findQuery.$or = [
            { title: { $regex: q, $options: 'i' } },
            { subtitle: { $regex: q, $options: 'i' } },
        ]
    }

    if (_sort && _order) {
        sortQuery.push([String(_sort), _order as SortOrder]);
    }

    applyListFilter(req.user ?? null, findQuery);

    const posts = await PostModel
        .find(findQuery)
        .sort(sortQuery)
        .skip(skip)
        .limit(limit)
        .populate('profile');

    return res.json(posts);
});

// /posts/
router.post('', enforcePermission({
  resource: 'posts',
  action: 'create',
}), async (req: AuthRequest, res, next) => {
    const parsedPost = CreatePostSchema.safeParse(req.body);
    if (!parsedPost.success) {
        return res.status(400).json({ error: 'Invalid post data' });
    }

    const { id: currentUserId } = req.user!;

    try {
        const savedPost = await (await PostModel.create({
            ...parsedPost.data,
            userId: currentUserId,
        })).populate('profile');

        return res.json(savedPost);
    } catch (error) {
        return next(error);
    }
});

// /posts/:postId
router.patch('/:postId', async (req: AuthRequest, res, next) => {
    if (!req.user) {
        return res.status(401).json({ error: 'Unauthenticated' });
    }

    if (!Types.ObjectId.isValid(req.user.id)) {
        return res.status(401).json({ error: 'Unauthenticated' });
    }

    if (!Types.ObjectId.isValid(req.params.postId)) {
        return res.status(404).json({ error: 'Not found' });
    }

    try {
        const post = await PostModel.findOne({ _id: req.params.postId });
        if (!post) {
            return res.status(404).json({ error: 'Not found' });
        }

        const permitted = hasPermission({
            user: { ...req.user, id: createObjectId(req.user.id) },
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

        const updatedPost = await PostModel.findOneAndUpdate(
            { _id: req.params.postId },
            { $set: parsedPost.data },
            { new: true, runValidators: true },
        ).populate('profile');

        if (!updatedPost) {
            return res.status(404).json({ error: 'Not found' });
        }

        return res.json(updatedPost);
    } catch (error) {
        return next(error);
    }
});

// /posts/:postId
router.delete('/:postId', enforcePermission({
  resource: 'posts',
  action: 'delete',
  loadData: async (req) => {
    return PostModel.findOne({ _id: req.params.postId }).populate('profile');
  },
}), async (req, res) => {
    const { postId } = req.params;

    try {
        await PostModel.deleteOne({ _id: postId });

        return res.json({ status: 200, message: "Post deleted!" });
    } catch (error) {
        return res.json({ message: "Can't delete post with provided id" });
    }
});

export default router;
