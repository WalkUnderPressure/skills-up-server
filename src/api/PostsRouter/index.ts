import { RootFilterQuery, SortOrder } from "mongoose";
import express, { Router } from "express";

import { enforcePermission, applyListFilter } from '../../middlewares/rbac';
import { PostModel, PostType } from '../../models/PostModel';
import { AuthRequest } from '../../types/auth';

const router: Router = express.Router();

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
}), async (req: AuthRequest, res) => {
    const { id, userId, ...postData } = req.body;
    const { id: currentUserId } = req.user!;

    try {
        const savedPost = await (await PostModel.create({
            ...postData,
            userId: currentUserId,
        })).populate('profile');

        return res.json(savedPost);
    } catch (error) {
        return res.json({ message: "Can't create post with provided data" });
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
