import type { LLMProviderId } from "../schema.js";

export interface LLMMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface LLMJsonResult {
  rawText: string;
  parsed: unknown;
  model: string;
  provider: LLMProviderId;
  inputTokens?: number;
  outputTokens?: number;
  durationMs: number;
}

export interface LLMProvider {
  readonly id: LLMProviderId;
  readonly model: string;
  completeJson(messages: LLMMessage[]): Promise<LLMJsonResult>;
}

export interface DetectedProviderStatus {
  provider: LLMProviderId;
  configured: boolean;
  defaultModel: string;
  models?: string[];
  hint: string;
}
