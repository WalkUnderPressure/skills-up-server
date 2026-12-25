import { z } from 'zod';

import {
  AgentMessage,
  AiProvider,
  ProviderChunk,
  ToolSpec,
} from './contracts';
import { AGENT_TIMEOUT_MS, runAgent } from './runAgent';
import { MockProvider } from './providers/mockProvider';

class SequenceProvider implements AiProvider {
  private calls = 0;

  constructor(private readonly mode: 'success' | 'tool-loop' | 'wait') {}

  async *nextStep(
    messages: AgentMessage[],
    _tools: ToolSpec[],
    signal: AbortSignal,
  ): AsyncIterable<ProviderChunk> {
    if (this.mode === 'wait') {
      await new Promise<void>((_resolve, reject) => {
        signal.addEventListener('abort', () => reject(signal.reason), { once: true });
      });
      return;
    }

    if (this.mode === 'tool-loop') {
      this.calls += 1;
      yield { type: 'tool_call', id: `call-${this.calls}`, name: 'getPost', args: {} };
      return;
    }

    const toolCount = messages.filter((message) => message.role === 'tool').length;
    const calls: ProviderChunk[] = [
      { type: 'tool_call', id: 'get', name: 'getPost', args: {} },
      { type: 'tool_call', id: 'search', name: 'searchPosts', args: {} },
      { type: 'tool_call', id: 'propose', name: 'proposeEdit', args: {} },
      { type: 'text', delta: 'Ready for review.' },
    ];
    const chunk = calls[toolCount];
    if (!chunk) throw new Error('No more test provider output.');
    yield chunk;
  }
}

const specs: ToolSpec[] = [{
  name: 'getPost',
  description: 'test',
  inputSchema: z.object({}),
}];

function createTools() {
  return {
    specs,
    execute: async (name: string) => {
      if (name === 'proposeEdit') {
        return {
          proposalId: 'proposal-1',
          postId: 'post-1',
          before: { title: 'Before', tags: [] },
          after: { title: 'After', tags: ['tag'] },
        };
      }
      return { result: name };
    },
  };
}

describe('runAgent', () => {
  it('emits ordered tool, approval, text, and terminal events', async () => {
    const events: string[] = [];

    await runAgent({
      runId: 'run-1',
      postId: 'post-1',
      provider: new SequenceProvider('success'),
      tools: createTools(),
      signal: new AbortController().signal,
      emit: (event) => events.push(event.type === 'tool' ? `tool:${event.status}` : event.type),
    });

    expect(events).toEqual([
      'start',
      'tool:running', 'tool:done',
      'tool:running', 'tool:done',
      'tool:running', 'tool:done',
      'approval',
      'text',
      'done',
    ]);
  });

  it('ends with STEP_LIMIT after six tool steps', async () => {
    const events: string[] = [];

    await runAgent({
      runId: 'run-2',
      postId: 'post-1',
      provider: new SequenceProvider('tool-loop'),
      tools: createTools(),
      signal: new AbortController().signal,
      emit: (event) => events.push(
        event.type === 'error'
          ? event.code
          : event.type === 'tool'
            ? `tool:${event.status}`
            : event.type,
      ),
    });

    expect(events.filter((event) => event === 'tool:running')).toHaveLength(6);
    expect(events.at(-1)).toBe('STEP_LIMIT');
  });

  it('stops without a terminal event when the client aborts', async () => {
    const controller = new AbortController();
    const events: string[] = [];
    const run = runAgent({
      runId: 'run-3',
      postId: 'post-1',
      provider: new SequenceProvider('wait'),
      tools: createTools(),
      signal: controller.signal,
      emit: (event) => events.push(event.type),
    });

    await Promise.resolve();
    controller.abort();
    await run;

    expect(events).toEqual(['start']);
  });

  it('reports the configured timeout', async () => {
    jest.useFakeTimers();
    const events: string[] = [];
    const run = runAgent({
      runId: 'run-4',
      postId: 'post-1',
      provider: new SequenceProvider('wait'),
      tools: createTools(),
      signal: new AbortController().signal,
      emit: (event) => events.push(event.type === 'error' ? event.code : event.type),
    });

    await jest.advanceTimersByTimeAsync(AGENT_TIMEOUT_MS);
    await run;
    jest.useRealTimers();

    expect(events).toEqual(['start', 'TIMEOUT']);
  });

  it('turns the mock error scenario into one terminal error event', async () => {
    const events: string[] = [];

    await runAgent({
      runId: 'run-5',
      postId: '507f1f77bcf86cd799439011',
      provider: new MockProvider('error'),
      tools: {
        specs,
        execute: async (name: string) => ({
          id: '507f1f77bcf86cd799439011',
          title: 'Source',
          tags: [],
          content: '',
          tool: name,
        }),
      },
      signal: new AbortController().signal,
      emit: (event) => events.push(event.type === 'error' ? event.code : event.type),
    });

    expect(events).toEqual(['start', 'tool', 'tool', 'PROVIDER_ERROR']);
    expect(events.filter((event) =>
      event === 'done' || event === 'PROVIDER_ERROR')).toHaveLength(1);
  });
});
