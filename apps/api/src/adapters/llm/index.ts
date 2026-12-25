import { env } from '../../config/env';
import { GeminiCopilotAdapter } from './gemini-copilot.adapter';
import type { ILlmAdapter } from './llm.interface';

export function createLlmAdapter(): ILlmAdapter {
  return new GeminiCopilotAdapter(env.GEMINI_MODEL, env.GEMINI_API_KEY);
}

export * from './llm.interface';
export * from './gemini-copilot.adapter';
