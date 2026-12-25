import { Types } from 'mongoose';

import { AgentProposalModel } from '../models/AgentProposalModel';
import { PostModel } from '../models/PostModel';
import { UserRoles } from '../types/auth/roles';
import { AgentToolError, AgentTools } from './tools';

jest.mock('../models/PostModel', () => ({
  PostModel: {
    findById: jest.fn(),
    find: jest.fn(),
  },
}));

jest.mock('../models/AgentProposalModel', () => ({
  AgentProposalModel: {
    create: jest.fn(),
    deleteOne: jest.fn(),
  },
}));

const mockedPostModel = jest.mocked(PostModel);
const mockedProposalModel = jest.mocked(AgentProposalModel);

function makePost(
  userId: Types.ObjectId,
  options: { published?: boolean; id?: Types.ObjectId } = {},
) {
  return {
    _id: options.id ?? new Types.ObjectId(),
    title: 'Topic title',
    subtitle: '',
    img: '',
    views: 0,
    createdAt: Date.now(),
    tags: ['existing'],
    blocks: [{ type: 'TEXT' as const, id: 'block-1', paragraphs: ['Body text'] }],
    userId,
    published: options.published ?? false,
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
  };
}

function leanQuery<T>(value: T) {
  return { lean: jest.fn().mockResolvedValue(value) };
}

function userTools(
  userId: Types.ObjectId,
  targetPostId: string,
  roles: UserRoles[] = ['USER'],
) {
  return new AgentTools({
    user: { id: userId.toString(), roles },
    postId: targetPostId,
  });
}

describe('AgentTools permissions', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("does not return another USER's unpublished post from search", async () => {
    const userId = new Types.ObjectId();
    const otherUserId = new Types.ObjectId();
    const ownDraft = makePost(userId);
    const published = makePost(otherUserId, { published: true });
    const otherDraft = makePost(otherUserId);
    mockedPostModel.find.mockReturnValue({
      limit: jest.fn().mockReturnThis(),
      lean: jest.fn().mockResolvedValue([ownDraft, published, otherDraft]),
    } as never);
    const tools = userTools(userId, ownDraft._id.toString());

    const results = await tools.execute('searchPosts', { query: 'topic' });

    expect(results).toEqual([
      { id: ownDraft._id.toString(), title: 'Topic title', tags: ['existing'] },
      { id: published._id.toString(), title: 'Topic title', tags: ['existing'] },
    ]);
  });

  it('checks posts.view before returning post content', async () => {
    const userId = new Types.ObjectId();
    const target = makePost(new Types.ObjectId());
    mockedPostModel.findById.mockReturnValue(leanQuery(target) as never);
    const tools = userTools(userId, target._id.toString());

    await expect(tools.execute('getPost', {
      postId: target._id.toString(),
    })).rejects.toMatchObject({
      name: 'AgentToolError',
      code: 'FORBIDDEN',
    });
  });

  it('checks posts.update before storing a proposal', async () => {
    const userId = new Types.ObjectId();
    const target = makePost(new Types.ObjectId());
    mockedPostModel.findById.mockReturnValue(leanQuery(target) as never);
    const tools = userTools(userId, target._id.toString());

    await expect(tools.execute('proposeEdit', {
      postId: target._id.toString(),
      title: 'New title',
      tags: ['new'],
    })).rejects.toMatchObject({
      name: 'AgentToolError',
      code: 'FORBIDDEN',
    } satisfies Partial<AgentToolError>);
    expect(mockedProposalModel.create).not.toHaveBeenCalled();
  });

  it('rejects attempts to read or edit an post outside the run target', async () => {
    const userId = new Types.ObjectId();
    const target = new Types.ObjectId();
    const tools = userTools(userId, target.toString());

    await expect(tools.execute('getPost', {
      postId: new Types.ObjectId().toString(),
    })).rejects.toMatchObject({ code: 'INVALID_OUTPUT' });
    await expect(tools.execute('proposeEdit', {
      postId: new Types.ObjectId().toString(),
      title: 'New title',
      tags: [],
    })).rejects.toMatchObject({ code: 'INVALID_OUTPUT' });
    expect(mockedPostModel.findById).not.toHaveBeenCalled();
  });

  it('adds Improved once when storing a title without the prefix', async () => {
    const userId = new Types.ObjectId();
    const target = makePost(userId);
    mockedPostModel.findById.mockReturnValue(leanQuery(target) as never);
    mockedProposalModel.create.mockResolvedValue({
      _id: new Types.ObjectId(),
    } as never);
    const tools = userTools(userId, target._id.toString());

    const result = await tools.execute('proposeEdit', {
      postId: target._id.toString(),
      title: 'healthily that ah beard revenue',
      tags: ['healthily'],
    });

    expect(result).toMatchObject({
      after: { title: 'Improved: healthily that ah beard revenue' },
    });
    expect(mockedProposalModel.create).toHaveBeenCalledWith(
      expect.objectContaining({
        after: {
          title: 'Improved: healthily that ah beard revenue',
          tags: ['healthily'],
        },
      }),
    );
  });
});
