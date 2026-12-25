import type { CompactContextSnapshot, CopilotToolName } from '@exomap/shared';

export interface LlmToolCall {
  id: string;
  name: CopilotToolName;
  args: Record<string, unknown>;
}

export interface LlmTurnRequest {
  userText: string;
  contextSnapshot: CompactContextSnapshot;
  systemInstruction: string;
  signal: AbortSignal;
}

export interface LlmTurnResponse {
  text: string;
  toolCalls: LlmToolCall[];
}

export interface LlmStreamChunk {
  textDelta?: string;
  toolCall?: LlmToolCall;
}

export interface ILlmAdapter {
  readonly model: string;
  generateTurn(req: LlmTurnRequest): Promise<LlmTurnResponse>;
  streamTurn(req: LlmTurnRequest): AsyncIterable<LlmStreamChunk>;
}
