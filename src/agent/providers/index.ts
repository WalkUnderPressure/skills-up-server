import { AiProvider, MockScenario } from '../contracts';
import { MockProvider } from './mockProvider';

export function createAiProvider(
  providerName = process.env.AI_PROVIDER ?? 'mock',
  mockScenario: MockScenario = 'success',
): AiProvider {
  if (providerName === 'mock') {
    return new MockProvider(mockScenario);
  }

  throw new Error(`Unsupported AI provider: ${providerName}`);
}
