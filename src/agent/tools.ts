import { Types } from 'mongoose';
import { z } from 'zod';

import {
  AgentMessage,
  CurrentMeta,
  ProposedMeta,
  ToolName,
  ToolSpec,
} from './contracts';
import { AgentProposalModel } from '../models/AgentProposalModel';
import { PostModel } from '../models/PostModel';
import createObjectId from '../lib/createObjectId';
import { hasPermission } from '../permissions';
import { AuthUser, RequestAuthUser } from '../types/auth';
import { Post } from '../types/entities/Post';
import { ensureImprovedTitlePrefix } from './title';

const GetPostInput = z.object({
  postId: z.string().min(1),
});

const SearchPostsInput = z.object({
  query: z.string().max(200).default(''),
  tags: z.array(z.string().min(1).max(30)).max(10).default([]),
  limit: z.number().int().min(1).max(10).default(5),
});

const ProposeEditInput = z.object({
  postId: z.string().min(1),
  title: ProposedMeta.shape.title.transform(ensureImprovedTitlePrefix),
  tags: ProposedMeta.shape.tags,
});

const PostResult = z.object({
  id: z.string(),
  title: z.string(),
  tags: z.array(z.string()),
  content: z.string(),
});

const SearchResult = z.array(z.object({
  id: z.string(),
  title: z.string(),
  tags: z.array(z.string()),
}));

const ProposalResult = z.object({
  proposalId: z.string(),
  postId: z.string(),
  before: CurrentMeta,
  after: ProposedMeta,
});

export class AgentToolError extends Error {
  constructor(
    public readonly code:
      | 'BAD_REQUEST'
      | 'UNAUTHORIZED'
      | 'FORBIDDEN'
      | 'NOT_FOUND'
      | 'INVALID_OUTPUT',
    message: string,
  ) {
    super(message);
    this.name = 'AgentToolError';
  }
}

type ToolContext = {
  user: RequestAuthUser;
  postId: string;
};

type ToolDefinition = ToolSpec & {
  execute: (args: unknown, signal: AbortSignal) => Promise<unknown>;
  resultSchema: z.ZodTypeAny;
};

function getAuthUser(user: RequestAuthUser): AuthUser {
  if (!Types.ObjectId.isValid(user.id)) {
    throw new AgentToolError('UNAUTHORIZED', 'Invalid session user.');
  }
  return { ...user, id: createObjectId(user.id) };
}

function canAccess(user: AuthUser, post: Post, action: 'view' | 'update'): boolean {
  return hasPermission({
    user,
    resource: 'posts',
    action,
    data: post,
  });
}

function getPostContent(post: Post): string {
  return post.blocks.flatMap((block) => {
    if (block.type === 'TEXT') {
      return [block.title, ...block.paragraphs].filter(Boolean);
    }
    if (block.type === 'CODE') return [block.code];
    return [block.title];
  }).join('\n');
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export class AgentTools {
  private readonly definitions: Record<ToolName, ToolDefinition>;

  constructor(context: ToolContext) {
    const user = getAuthUser(context.user);
    if (!Types.ObjectId.isValid(context.postId)) {
      throw new AgentToolError('BAD_REQUEST', 'Invalid post id.');
    }
    const targetPostId = new Types.ObjectId(context.postId);

    this.definitions = {
      getPost: {
        name: 'getPost',
        description: 'Read an post the current user is allowed to view.',
        inputSchema: GetPostInput,
        resultSchema: PostResult,
        execute: async (rawArgs, signal) => {
          const args = this.parseInput(GetPostInput, rawArgs);
          signal.throwIfAborted();
          if (args.postId !== targetPostId.toString()) {
            throw new AgentToolError('INVALID_OUTPUT', 'Provider requested a different post.');
          }
          if (!Types.ObjectId.isValid(args.postId)) {
            throw new AgentToolError('NOT_FOUND', 'Post not found.');
          }

          const post = await PostModel.findById(args.postId).lean();
          signal.throwIfAborted();
          if (!post) throw new AgentToolError('NOT_FOUND', 'Post not found.');
          if (!canAccess(user, post, 'view')) {
            throw new AgentToolError('FORBIDDEN', 'Post is not available.');
          }

          return {
            id: post._id.toString(),
            title: post.title ?? '',
            tags: post.tags ?? [],
            content: getPostContent(post),
          };
        },
      },
      searchPosts: {
        name: 'searchPosts',
        description: 'Find viewable posts by text or matching tags.',
        inputSchema: SearchPostsInput,
        resultSchema: SearchResult,
        execute: async (rawArgs, signal) => {
          const args = this.parseInput(SearchPostsInput, rawArgs);
          signal.throwIfAborted();
          const conditions: Record<string, unknown>[] = [];
          const text = args.query.trim();

          if (text) {
            const textRegex = new RegExp(escapeRegex(text), 'i');
            conditions.push(
              { title: textRegex },
              { subtitle: textRegex },
              { tags: textRegex },
            );
          }

          if (args.tags.length) {
            conditions.push({
              tags: { $in: args.tags.map((tag) => new RegExp(`^${escapeRegex(tag)}$`, 'i')) },
            });
          }

          const posts = await PostModel.find(
            conditions.length ? { $or: conditions } : {},
          ).limit(50).lean();
          signal.throwIfAborted();

          return posts
            .filter((post) => canAccess(user, post, 'view'))
            .slice(0, args.limit)
            .map((post) => ({
              id: post._id.toString(),
              title: post.title ?? '',
              tags: post.tags ?? [],
            }));
        },
      },
      proposeEdit: {
        name: 'proposeEdit',
        description: 'Save a proposed post title and tags for user approval.',
        inputSchema: ProposeEditInput,
        resultSchema: ProposalResult,
        execute: async (rawArgs, signal) => {
          const args = this.parseInput(ProposeEditInput, rawArgs);
          signal.throwIfAborted();
          if (args.postId !== targetPostId.toString()) {
            throw new AgentToolError('INVALID_OUTPUT', 'Provider proposed editing a different post.');
          }
          if (!Types.ObjectId.isValid(args.postId)) {
            throw new AgentToolError('NOT_FOUND', 'Post not found.');
          }

          const post = await PostModel.findById(args.postId).lean();
          signal.throwIfAborted();
          if (!post) throw new AgentToolError('NOT_FOUND', 'Post not found.');
          if (!canAccess(user, post, 'update')) {
            throw new AgentToolError('FORBIDDEN', 'Post cannot be updated.');
          }

          const before = {
            title: post.title ?? '',
            tags: post.tags ?? [],
          };
          const after = {
            title: ensureImprovedTitlePrefix(args.title),
            tags: args.tags,
          };
          const proposal = await AgentProposalModel.create({
            postId: post._id,
            userId: user.id,
            before,
            after,
            postUpdatedAt: post.updatedAt ?? null,
            status: 'pending',
          });
          if (signal.aborted) {
            await AgentProposalModel.deleteOne({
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
        },
      },
    };
  }

  get specs(): ToolSpec[] {
    return Object.values(this.definitions).map(
      ({ name, description, inputSchema }) => ({ name, description, inputSchema }),
    );
  }

  async execute(
    name: string,
    args: unknown,
    signal: AbortSignal = new AbortController().signal,
  ): Promise<unknown> {
    const toolName = ToolName.safeParse(name);
    if (!toolName.success) {
      throw new AgentToolError('INVALID_OUTPUT', 'Provider requested an unknown tool.');
    }

    const definition = this.definitions[toolName.data];
    signal.throwIfAborted();
    const result = await definition.execute(args, signal);
    signal.throwIfAborted();
    const validated = definition.resultSchema.safeParse(result);
    if (!validated.success) {
      throw new AgentToolError('INVALID_OUTPUT', 'Tool returned invalid output.');
    }
    return validated.data;
  }

  private parseInput<T extends z.ZodTypeAny>(schema: T, rawArgs: unknown): z.infer<T> {
    const parsed = schema.safeParse(rawArgs);
    if (!parsed.success) {
      throw new AgentToolError('INVALID_OUTPUT', 'Provider supplied invalid tool arguments.');
    }
    return parsed.data;
  }
}

export function toToolMessage(
  name: ToolName,
  callId: string,
  result: unknown,
): AgentMessage {
  return {
    role: 'tool',
    toolCallId: callId,
    name,
    content: JSON.stringify(result),
  };
}
