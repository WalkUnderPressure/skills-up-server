import { z } from 'zod';

import {
  AgentMessage,
  AiProvider,
  MockScenario,
  ProviderChunk,
  ToolName,
  ToolSpec,
} from '../contracts';
import { ensureImprovedTitlePrefix } from '../title';

export class MockProvider implements AiProvider {
  constructor(private readonly scenario: MockScenario = 'success') {}

  async *nextStep(
    messages: AgentMessage[],
    _tools: ToolSpec[],
    signal: AbortSignal,
  ): AsyncIterable<ProviderChunk> {
    const postId = this.findPostId(messages);
    const toolNames = messages
      .filter((message) => message.role === 'tool')
      .map((message) => message.name)
      .filter((name): name is ToolName => Boolean(name));

    if (this.scenario === 'error' && toolNames.length === 1) {
      throw new Error('Mock provider error');
    }

    if (!toolNames.includes('getPost')) {
      await this.wait(signal);
      yield {
        type: 'tool_call',
        id: 'get-post',
        name: 'getPost',
        args: { postId },
      };
      return;
    }

    if (!toolNames.includes('searchPosts')) {
      await this.wait(signal);
      yield {
        type: 'tool_call',
        id: 'search-posts',
        name: 'searchPosts',
        args: { query: this.findPostTitle(messages), limit: 5 },
      };
      return;
    }

    if (!toolNames.includes('proposeEdit')) {
      await this.wait(signal);
      const post = this.findPost(messages);
      const title = this.buildTitle(post?.title);
      const tags = this.buildTags(post, this.findSimilarPosts(messages));

      yield {
        type: 'tool_call',
        id: 'propose-edit',
        name: 'proposeEdit',
        args: { postId, title, tags },
      };
      return;
    }

    await this.wait(signal);
    yield { type: 'text', delta: 'I prepared an improved title and tags for approval.' };
  }

  private async wait(signal: AbortSignal): Promise<void> {
    const delay = process.env.NODE_ENV === 'test'
      ? 0
      : this.scenario === 'slow'
        ? 750
        : 30;

    if (delay === 0) {
      if (signal.aborted) throw new DOMException('Aborted', 'AbortError');
      return;
    }

    await new Promise<void>((resolve, reject) => {
      if (signal.aborted) {
        reject(new DOMException('Aborted', 'AbortError'));
        return;
      }

      const onAbort = () => {
        clearTimeout(timer);
        signal.removeEventListener('abort', onAbort);
        reject(new DOMException('Aborted', 'AbortError'));
      };
      const timer = setTimeout(() => {
        signal.removeEventListener('abort', onAbort);
        resolve();
      }, delay);
      signal.addEventListener('abort', onAbort, { once: true });
    });
  }

  private findPostId(messages: AgentMessage[]): string {
    for (const message of messages) {
      const match = message.content.match(/\bpostId=([a-zA-Z0-9]+)/);
      if (match) return match[1];
    }
    return '';
  }

  private findPostTitle(messages: AgentMessage[]): string {
    const post = this.findPost(messages);
    return post?.title ?? '';
  }

  private findSimilarPosts(
    messages: AgentMessage[],
  ): Array<{ title?: string; tags?: string[] }> {
    const toolMessage = messages.find(
      (message) => message.role === 'tool' && message.name === 'searchPosts',
    );
    if (!toolMessage) return [];

    return z.array(z.object({
      title: z.string().optional(),
      tags: z.array(z.string()).optional(),
    })).parse(JSON.parse(toolMessage.content));
  }

  private findPost(
    messages: AgentMessage[],
  ): { title?: string; tags?: string[]; content?: string } | null {
    const toolMessage = messages.find(
      (message) => message.role === 'tool' && message.name === 'getPost',
    );
    if (!toolMessage) return null;

    return z.object({
      title: z.string().optional(),
      tags: z.array(z.string()).optional(),
      content: z.string().optional(),
    }).parse(JSON.parse(toolMessage.content));
  }

  private buildTitle(title?: string): string {
    return ensureImprovedTitlePrefix(title ?? '');
  }

  private buildTags(
    post: { title?: string; tags?: string[]; content?: string } | null,
    similarPosts: Array<{ title?: string; tags?: string[] }>,
  ): string[] {
    const textTags = [
      ...(post?.title ?? '').match(/[A-Za-z][A-Za-z0-9-]{2,}/g) ?? [],
      ...(post?.content ?? '').match(/[A-Za-z][A-Za-z0-9-]{3,}/g) ?? [],
    ];
    const candidates = [
      ...(post?.tags ?? []),
      ...textTags.slice(0, 2),
      ...similarPosts.flatMap((similar) => similar.tags ?? []),
      ...textTags.slice(2),
      'improved',
    ];

    const unique: string[] = [];
    for (const candidate of candidates) {
      const tag = candidate.trim().slice(0, 30);
      if (tag && !unique.some((value) => value.toLowerCase() === tag.toLowerCase())) {
        unique.push(tag);
      }
      if (unique.length === 5) break;
    }
    return unique;
  }
}
