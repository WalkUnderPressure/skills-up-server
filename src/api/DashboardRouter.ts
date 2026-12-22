import express, { NextFunction, Response, Router } from 'express';
import { FilterQuery, PipelineStage, Types } from 'mongoose';

import { PostModel } from '../models/PostModel';
import { UserModel } from '../models/UserModel';
import { AuthRequest } from '../types/auth';
import { Post } from '../types/entities/Post';
import { User } from '../types/entities/User';

const router: Router = express.Router();

const PAGE_SIZES = [20, 100, 500, 1000] as const;
const USER_ROLES = ['ADMIN', 'USER', 'GUEST'] as const;
const QUERY_KEYS = new Set(['page', 'pageSize', 'sortBy', 'sortDir', 'search', 'filters']);

type SortDirection = 1 | -1;
type CommonQuery = {
    page: number;
    pageSize: number;
    sortBy: string;
    sortDirection: SortDirection;
    search: string;
    filters: Record<string, unknown>;
};

class QueryValidationError extends Error {}

function invalid(message: string): never {
    throw new QueryValidationError(message);
}

function readScalar(value: unknown, name: string): string | undefined {
    if (value === undefined) {
        return undefined;
    }

    if (typeof value !== 'string') {
        invalid(`${name} must be a single string value`);
    }

    return value;
}

function readPositiveInteger(value: string | undefined, name: string, defaultValue: number): number {
    if (value === undefined) {
        return defaultValue;
    }

    if (!/^[1-9]\d*$/.test(value)) {
        invalid(`${name} must be a positive integer`);
    }

    const parsed = Number(value);
    if (!Number.isSafeInteger(parsed)) {
        invalid(`${name} is outside the supported range`);
    }

    return parsed;
}

function readFilters(value: string | undefined, supported: string[]): Record<string, unknown> {
    if (value === undefined) {
        return {};
    }

    let parsed: unknown;
    try {
        parsed = JSON.parse(value);
    } catch {
        invalid('filters must be a JSON object');
    }

    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        invalid('filters must be a JSON object');
    }

    const filters = parsed as Record<string, unknown>;
    const unsupported = Object.keys(filters).filter((key) => !supported.includes(key));
    if (unsupported.length) {
        invalid(`Unsupported filter(s): ${unsupported.join(', ')}`);
    }

    return filters;
}

function readCommonQuery(
    req: AuthRequest,
    allowedSortFields: string[],
    allowedFilters: string[],
): CommonQuery {
    const unknownKeys = Object.keys(req.query).filter((key) => !QUERY_KEYS.has(key));
    if (unknownKeys.length) {
        invalid(`Unsupported query parameter(s): ${unknownKeys.join(', ')}`);
    }

    const page = readPositiveInteger(readScalar(req.query.page, 'page'), 'page', 1);
    const pageSize = readPositiveInteger(readScalar(req.query.pageSize, 'pageSize'), 'pageSize', 100);
    if (!PAGE_SIZES.includes(pageSize as (typeof PAGE_SIZES)[number])) {
        invalid(`pageSize must be one of ${PAGE_SIZES.join(', ')}`);
    }

    if (!Number.isSafeInteger((page - 1) * pageSize)) {
        invalid('page is outside the supported range');
    }

    const sortBy = readScalar(req.query.sortBy, 'sortBy') ?? 'createdAt';
    if (!allowedSortFields.includes(sortBy)) {
        invalid(`sortBy must be one of ${allowedSortFields.join(', ')}`);
    }

    const sortDir = readScalar(req.query.sortDir, 'sortDir') ?? 'desc';
    if (sortDir !== 'asc' && sortDir !== 'desc') {
        invalid('sortDir must be asc or desc');
    }

    const search = readScalar(req.query.search, 'search') ?? '';
    if (search.length > 200) {
        invalid('search must be 200 characters or fewer');
    }

    const filters = readFilters(readScalar(req.query.filters, 'filters'), allowedFilters);

    return {
        page,
        pageSize,
        sortBy,
        sortDirection: sortDir === 'asc' ? 1 : -1,
        search: search.trim(),
        filters,
    };
}

function readDateBound(value: unknown, name: string): number | undefined {
    if (value === undefined) {
        return undefined;
    }

    if (typeof value !== 'string' ||
        !/^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2}))?$/.test(value)) {
        invalid(`${name} must be an ISO-8601 date or datetime`);
    }

    const [datePart] = value.split('T');
    const [year, month, day] = datePart.split('-').map(Number);
    const calendarDate = new Date(Date.UTC(year, month - 1, day));
    if (calendarDate.getUTCFullYear() !== year ||
        calendarDate.getUTCMonth() !== month - 1 ||
        calendarDate.getUTCDate() !== day) {
        invalid(`${name} must be a valid calendar date`);
    }

    const timestamp = Date.parse(value);
    if (!Number.isFinite(timestamp)) {
        invalid(`${name} must be a valid ISO-8601 date or datetime`);
    }

    return name === 'createdTo' && !value.includes('T')
        ? timestamp + 86_399_999
        : timestamp;
}

function readDateRange(filters: Record<string, unknown>): { $gte?: number; $lte?: number } | undefined {
    const from = readDateBound(filters.createdFrom, 'createdFrom');
    const to = readDateBound(filters.createdTo, 'createdTo');

    if (from !== undefined && to !== undefined && from > to) {
        invalid('createdFrom must be earlier than or equal to createdTo');
    }

    if (from === undefined && to === undefined) {
        return undefined;
    }

    return {
        ...(from === undefined ? {} : { $gte: from }),
        ...(to === undefined ? {} : { $lte: to }),
    };
}

function escapeRegex(value: string): string {
    return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function requireAdmin(req: AuthRequest, res: Response, next: NextFunction) {
    if (!req.user) {
        return res.status(401).json({ error: 'Unauthenticated' });
    }

    if (!req.user.roles.includes('ADMIN')) {
        return res.status(403).json({ error: 'Forbidden' });
    }

    return next();
}

function handleQueryError(error: unknown, res: Response, next: NextFunction) {
    if (error instanceof QueryValidationError) {
        return res.status(400).json({ error: error.message });
    }

    return next(error);
}

const USER_SORT_FIELDS = ['username', 'roles', 'createdAt', 'id'];
const USER_FILTER_FIELDS = ['role', 'createdFrom', 'createdTo'];

router.get('/users', requireAdmin, async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
        const query = readCommonQuery(req, USER_SORT_FIELDS, USER_FILTER_FIELDS);
        const filter: FilterQuery<User> = {};

        if (query.filters.role !== undefined) {
            if (typeof query.filters.role !== 'string' ||
                !USER_ROLES.some((role) => role === query.filters.role)) {
                invalid(`role must be one of ${USER_ROLES.join(', ')}`);
            }
            filter.roles = { $in: [query.filters.role] };
        }

        const dateRange = readDateRange(query.filters);
        if (dateRange) {
            filter.createdAt = dateRange;
        }

        if (query.search) {
            filter.username = { $regex: escapeRegex(query.search), $options: 'i' };
        }

        const sortField = query.sortBy === 'id' ? '_id' : query.sortBy;
        const sort = { [sortField]: query.sortDirection, _id: query.sortDirection };
        const [users, totalCount] = await Promise.all([
            UserModel.find(filter)
                .select({ username: 1, roles: 1, createdAt: 1 })
                .sort(sort)
                .skip((query.page - 1) * query.pageSize)
                .limit(query.pageSize)
                .lean(),
            UserModel.countDocuments(filter).exec(),
        ]);

        return res.json({
            items: users.map((user) => ({
                id: String(user._id),
                username: user.username,
                roles: user.roles,
                createdAt: user.createdAt,
            })),
            totalCount,
            page: query.page,
            pageSize: query.pageSize,
        });
    } catch (error) {
        return handleQueryError(error, res, next);
    }
});

const POST_SORT_FIELDS = ['title', 'createdAt', 'published', 'views', 'authorId', 'id'];
const POST_FILTER_FIELDS = ['status', 'authorId', 'createdFrom', 'createdTo'];

type PostListRow = {
    _id: Types.ObjectId;
    title: string;
    subtitle: string;
    published: boolean;
    createdAt: number;
    views: number;
    userId?: Types.ObjectId;
    _dashboardAuthor: Array<{ _id: Types.ObjectId; username: string }>;
};

router.get('/posts', requireAdmin, async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
        const query = readCommonQuery(req, POST_SORT_FIELDS, POST_FILTER_FIELDS);
        const filter: FilterQuery<Post> = {};

        if (query.filters.status !== undefined) {
            if (query.filters.status !== 'published' && query.filters.status !== 'draft') {
                invalid('status must be published or draft');
            }
            filter.published = query.filters.status === 'published';
        }

        if (query.filters.authorId !== undefined) {
            if (typeof query.filters.authorId !== 'string' ||
                !/^[a-f\d]{24}$/i.test(query.filters.authorId)) {
                invalid('authorId must be a valid MongoDB ObjectId');
            }
            filter.userId = new Types.ObjectId(query.filters.authorId);
        }

        const dateRange = readDateRange(query.filters);
        if (dateRange) {
            filter.createdAt = dateRange;
        }

        if (query.search) {
            const search = new RegExp(escapeRegex(query.search), 'i');
            filter.$or = [
                { title: search },
                { subtitle: search },
            ];
        }

        const sortField = query.sortBy === 'id'
            ? '_id'
            : query.sortBy === 'authorId'
                ? 'userId'
                : query.sortBy;
        const sort = { [sortField]: query.sortDirection, _id: query.sortDirection };
        const skip = (query.page - 1) * query.pageSize;
        const pipeline: PipelineStage[] = [
            { $match: filter },
            { $sort: sort },
            { $skip: skip },
            { $limit: query.pageSize },
            {
                $lookup: {
                    from: 'users',
                    localField: 'userId',
                    foreignField: '_id',
                    pipeline: [{ $project: { username: 1 } }],
                    as: '_dashboardAuthor',
                },
            },
            {
                $project: {
                    _id: 1,
                    title: 1,
                    subtitle: 1,
                    published: 1,
                    createdAt: 1,
                    views: 1,
                    userId: 1,
                    _dashboardAuthor: 1,
                },
            },
        ];

        const [posts, totalCount] = await Promise.all([
            PostModel.aggregate<PostListRow>(pipeline).exec(),
            PostModel.countDocuments(filter).exec(),
        ]);

        return res.json({
            items: posts.map((post) => {
                const author = post._dashboardAuthor[0];
                return {
                    id: String(post._id),
                    title: post.title,
                    subtitle: post.subtitle,
                    published: post.published,
                    createdAt: post.createdAt,
                    views: post.views,
                    authorId: post.userId ? String(post.userId) : null,
                    author: author
                        ? { id: String(author._id), username: author.username }
                        : null,
                };
            }),
            totalCount,
            page: query.page,
            pageSize: query.pageSize,
        });
    } catch (error) {
        return handleQueryError(error, res, next);
    }
});

export default router;
