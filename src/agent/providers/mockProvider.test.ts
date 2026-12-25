import {
  AgentMessage,
  ProviderChunk,
} from '../contracts';
import { MockProvider } from './mockProvider';

async function next(provider: MockProvider, messages: AgentMessage[]): Promise<ProviderChunk[]> {
  const chunks: ProviderChunk[] = [];
  for await (const chunk of provider.nextStep(messages, [], new AbortController().signal)) {
    chunks.push(chunk);
  }
  return chunks;
}

describe('MockProvider', () => {
  it('calls tools in order and derives tags from post text and similar posts', async () => {
    const provider = new MockProvider();
    const messages: AgentMessage[] = [
      { role: 'user', content: 'postId=507f1f77bcf86cd799439011' },
    ];

    const postCall = await next(provider, messages);
    expect(postCall).toEqual([{
      type: 'tool_call',
      id: 'get-post',
      name: 'getPost',
      args: { postId: '507f1f77bcf86cd799439011' },
    }]);
    messages.push({
      role: 'tool',
      name: 'getPost',
      toolCallId: 'get-post',
      content: JSON.stringify({
        title: 'Safer cycling',
        tags: [],
        content: 'Cyclists need protected lanes.',
      }),
    });

    expect((await next(provider, messages))[0]).toMatchObject({
      type: 'tool_call',
      name: 'searchPosts',
    });
    messages.push({
      role: 'tool',
      name: 'searchPosts',
      toolCallId: 'search-posts',
      content: JSON.stringify([{ title: 'Related', tags: ['road-safety'] }]),
    });

    const proposalCall = await next(provider, messages);
    expect(proposalCall[0]).toMatchObject({
      type: 'tool_call',
      name: 'proposeEdit',
      args: {
        postId: '507f1f77bcf86cd799439011',
        tags: expect.arrayContaining(['Safer', 'cycling', 'Cyclists', 'road-safety']),
      },
    });
    messages.push({
      role: 'tool',
      name: 'proposeEdit',
      toolCallId: 'propose-edit',
      content: '{}',
    });
    expect(await next(provider, messages)).toEqual([{
      type: 'text',
      delta: 'I prepared an improved title and tags for approval.',
    }]);
  });

  it('adds one Improved prefix when the source title has none', async () => {
    const provider = new MockProvider();
    const messages: AgentMessage[] = [
      { role: 'user', content: 'postId=507f1f77bcf86cd799439011' },
      {
        role: 'tool',
        name: 'getPost',
        toolCallId: 'get-post',
        content: JSON.stringify({
          title: 'Safer cycling',
          tags: [],
          content: 'Cyclists need protected lanes.',
        }),
      },
      {
        role: 'tool',
        name: 'searchPosts',
        toolCallId: 'search-posts',
        content: JSON.stringify([{ title: 'Related', tags: ['road-safety'] }]),
      },
    ];

    const proposalCall = await next(provider, messages);
    expect(proposalCall[0]).toMatchObject({
      type: 'tool_call',
      name: 'proposeEdit',
      args: {
        postId: '507f1f77bcf86cd799439011',
        title: 'Improved: Safer cycling',
      },
    });
  });

  it('preserves a source title that already has the Improved prefix', async () => {
    const provider = new MockProvider();
    const messages: AgentMessage[] = [
      { role: 'user', content: 'postId=507f1f77bcf86cd799439011' },
      {
        role: 'tool',
        name: 'getPost',
        toolCallId: 'get-post',
        content: JSON.stringify({
          title: 'Improved: Safer cycling',
          tags: [],
          content: 'Cyclists need protected lanes.',
        }),
      },
      {
        role: 'tool',
        name: 'searchPosts',
        toolCallId: 'search-posts',
        content: JSON.stringify([]),
      },
    ];

    const proposalCall = await next(provider, messages);
    expect(proposalCall[0]).toMatchObject({
      type: 'tool_call',
      name: 'proposeEdit',
      args: { title: 'Improved: Safer cycling' },
    });
  });

  it('fails partway through the run for the error scenario', async () => {
    const provider = new MockProvider('error');
    const messages: AgentMessage[] = [
      { role: 'user', content: 'postId=507f1f77bcf86cd799439011' },
    ];
    await next(provider, messages);
    messages.push({
      role: 'tool',
      name: 'getPost',
      toolCallId: 'get-post',
      content: JSON.stringify({ title: 'Title', tags: [], content: '' }),
    });

    await expect(next(provider, messages)).rejects.toThrow('Mock provider error');
  });
});
