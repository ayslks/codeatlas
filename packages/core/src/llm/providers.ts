import type { LLMConfig, LLMProviderId } from "../schema.js";
import type {
  DetectedProviderStatus,
  LLMJsonResult,
  LLMMessage,
  LLMProvider,
} from "./types.js";

export const DEFAULT_MODELS: Record<LLMProviderId, string> = {
  openai: "gpt-4o-mini",
  anthropic: "claude-3-5-haiku-latest",
  gemini: "gemini-2.5-flash",
  ollama: "qwen2.5-coder:7b",
};

export function extractJsonFromText(raw: string): unknown {
  const trimmed = raw.trim();
  // Try direct parse first
  try {
    return JSON.parse(trimmed);
  } catch {
    // Strip markdown code fences if present
  }

  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenceMatch?.[1]) {
    return JSON.parse(fenceMatch[1].trim());
  }

  // Fallback: locate outermost {...}
  const firstBrace = trimmed.indexOf("{");
  const lastBrace = trimmed.lastIndexOf("}");
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return JSON.parse(trimmed.slice(firstBrace, lastBrace + 1));
  }

  throw new Error("Model response did not contain a valid JSON object.");
}

async function fetchWithTimeout(
  fetchImpl: typeof fetch,
  url: string,
  init: RequestInit,
  timeoutMs: number,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetchImpl(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export class OpenAIProvider implements LLMProvider {
  readonly id = "openai" as const;
  readonly model: string;
  private readonly apiKey: string;
  private readonly baseUrl: string;
  private readonly timeoutMs: number;
  private readonly fetchImpl: typeof fetch;

  constructor(config: LLMConfig, fetchImpl: typeof fetch = fetch) {
    this.model = config.model ?? DEFAULT_MODELS.openai;
    this.apiKey = config.apiKey ?? process.env.OPENAI_API_KEY ?? "";
    this.baseUrl = (config.baseUrl ?? process.env.OPENAI_BASE_URL ?? "https://api.openai.com/v1").replace(
      /\/+$/,
      "",
    );
    this.timeoutMs = config.timeoutMs ?? 60_000;
    this.fetchImpl = fetchImpl;
  }

  async completeJson(messages: LLMMessage[]): Promise<LLMJsonResult> {
    if (!this.apiKey && this.baseUrl.includes("api.openai.com")) {
      throw new Error("Missing OpenAI API key. Set OPENAI_API_KEY or pass --api-key.");
    }

    const start = Date.now();
    const res = await fetchWithTimeout(
      this.fetchImpl,
      `${this.baseUrl}/chat/completions`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(this.apiKey ? { Authorization: `Bearer ${this.apiKey}` } : {}),
        },
        body: JSON.stringify({
          model: this.model,
          messages,
          temperature: 0.2,
          response_format: { type: "json_object" },
        }),
      },
      this.timeoutMs,
    );

    if (!res.ok) {
      const body = await res.text().catch(() => "");
      throw new Error(`OpenAI API error (${res.status}): ${body.slice(0, 300)}`);
    }

    const json = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
      usage?: { prompt_tokens?: number; completion_tokens?: number };
    };
    const rawText = json.choices?.[0]?.message?.content ?? "";
    return {
      rawText,
      parsed: extractJsonFromText(rawText),
      model: this.model,
      provider: this.id,
      inputTokens: json.usage?.prompt_tokens,
      outputTokens: json.usage?.completion_tokens,
      durationMs: Date.now() - start,
    };
  }
}

export class AnthropicProvider implements LLMProvider {
  readonly id = "anthropic" as const;
  readonly model: string;
  private readonly apiKey: string;
  private readonly baseUrl: string;
  private readonly timeoutMs: number;
  private readonly fetchImpl: typeof fetch;

  constructor(config: LLMConfig, fetchImpl: typeof fetch = fetch) {
    this.model = config.model ?? DEFAULT_MODELS.anthropic;
    this.apiKey = config.apiKey ?? process.env.ANTHROPIC_API_KEY ?? "";
    this.baseUrl = (config.baseUrl ?? process.env.ANTHROPIC_BASE_URL ?? "https://api.anthropic.com").replace(
      /\/+$/,
      "",
    );
    this.timeoutMs = config.timeoutMs ?? 60_000;
    this.fetchImpl = fetchImpl;
  }

  async completeJson(messages: LLMMessage[]): Promise<LLMJsonResult> {
    if (!this.apiKey) {
      throw new Error("Missing Anthropic API key. Set ANTHROPIC_API_KEY or pass --api-key.");
    }

    const systemText = messages
      .filter((m) => m.role === "system")
      .map((m) => m.content)
      .join("\n\n");
    const chatMessages = messages
      .filter((m) => m.role !== "system")
      .map((m) => ({ role: m.role, content: m.content }));

    const start = Date.now();
    const res = await fetchWithTimeout(
      this.fetchImpl,
      `${this.baseUrl}/v1/messages`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": this.apiKey,
          "anthropic-version": "2023-06-01",
        },
        body: JSON.stringify({
          model: this.model,
          max_tokens: 4096,
          temperature: 0.2,
          system: systemText,
          messages: chatMessages,
        }),
      },
      this.timeoutMs,
    );

    if (!res.ok) {
      const body = await res.text().catch(() => "");
      throw new Error(`Anthropic API error (${res.status}): ${body.slice(0, 300)}`);
    }

    const json = (await res.json()) as {
      content?: Array<{ type?: string; text?: string }>;
      usage?: { input_tokens?: number; output_tokens?: number };
    };
    const rawText = (json.content ?? [])
      .filter((c) => c.type === "text" && c.text)
      .map((c) => c.text)
      .join("\n");

    return {
      rawText,
      parsed: extractJsonFromText(rawText),
      model: this.model,
      provider: this.id,
      inputTokens: json.usage?.input_tokens,
      outputTokens: json.usage?.output_tokens,
      durationMs: Date.now() - start,
    };
  }
}

export class GeminiProvider implements LLMProvider {
  readonly id = "gemini" as const;
  readonly model: string;
  private readonly apiKey: string;
  private readonly baseUrl: string;
  private readonly timeoutMs: number;
  private readonly fetchImpl: typeof fetch;

  constructor(config: LLMConfig, fetchImpl: typeof fetch = fetch) {
    this.model = config.model ?? DEFAULT_MODELS.gemini;
    this.apiKey = config.apiKey ?? process.env.GEMINI_API_KEY ?? process.env.GOOGLE_API_KEY ?? "";
    this.baseUrl = (
      config.baseUrl ??
      process.env.GEMINI_BASE_URL ??
      "https://generativelanguage.googleapis.com/v1beta"
    ).replace(/\/+$/, "");
    this.timeoutMs = config.timeoutMs ?? 60_000;
    this.fetchImpl = fetchImpl;
  }

  async completeJson(messages: LLMMessage[]): Promise<LLMJsonResult> {
    if (!this.apiKey) {
      throw new Error("Missing Gemini API key. Set GEMINI_API_KEY or pass --api-key.");
    }

    const systemText = messages
      .filter((m) => m.role === "system")
      .map((m) => m.content)
      .join("\n\n");
    const contents = messages
      .filter((m) => m.role !== "system")
      .map((m) => ({
        role: m.role === "assistant" ? "model" : "user",
        parts: [{ text: m.content }],
      }));

    const start = Date.now();
    const url = `${this.baseUrl}/models/${encodeURIComponent(this.model)}:generateContent?key=${encodeURIComponent(this.apiKey)}`;
    const res = await fetchWithTimeout(
      this.fetchImpl,
      url,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(systemText ? { systemInstruction: { parts: [{ text: systemText }] } } : {}),
          contents,
          generationConfig: {
            temperature: 0.2,
            responseMimeType: "application/json",
          },
        }),
      },
      this.timeoutMs,
    );

    if (!res.ok) {
      const body = await res.text().catch(() => "");
      throw new Error(`Gemini API error (${res.status}): ${body.slice(0, 300)}`);
    }

    const json = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number };
    };
    const rawText = json.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("\n") ?? "";

    return {
      rawText,
      parsed: extractJsonFromText(rawText),
      model: this.model,
      provider: this.id,
      inputTokens: json.usageMetadata?.promptTokenCount,
      outputTokens: json.usageMetadata?.candidatesTokenCount,
      durationMs: Date.now() - start,
    };
  }
}

export class OllamaProvider implements LLMProvider {
  readonly id = "ollama" as const;
  readonly model: string;
  private readonly baseUrl: string;
  private readonly timeoutMs: number;
  private readonly fetchImpl: typeof fetch;

  constructor(config: LLMConfig, fetchImpl: typeof fetch = fetch) {
    this.model = config.model ?? process.env.OLLAMA_MODEL ?? DEFAULT_MODELS.ollama;
    this.baseUrl = (config.baseUrl ?? process.env.OLLAMA_HOST ?? "http://127.0.0.1:11434").replace(
      /\/+$/,
      "",
    );
    this.timeoutMs = config.timeoutMs ?? 120_000;
    this.fetchImpl = fetchImpl;
  }

  async completeJson(messages: LLMMessage[]): Promise<LLMJsonResult> {
    const start = Date.now();
    const res = await fetchWithTimeout(
      this.fetchImpl,
      `${this.baseUrl}/api/chat`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: this.model,
          messages,
          stream: false,
          format: "json",
          options: { temperature: 0.2 },
        }),
      },
      this.timeoutMs,
    );

    if (!res.ok) {
      const body = await res.text().catch(() => "");
      throw new Error(`Ollama API error (${res.status}): ${body.slice(0, 300)}`);
    }

    const json = (await res.json()) as {
      message?: { content?: string };
      prompt_eval_count?: number;
      eval_count?: number;
    };
    const rawText = json.message?.content ?? "";
    return {
      rawText,
      parsed: extractJsonFromText(rawText),
      model: this.model,
      provider: this.id,
      inputTokens: json.prompt_eval_count,
      outputTokens: json.eval_count,
      durationMs: Date.now() - start,
    };
  }
}

export function createLLMProvider(
  config: LLMConfig,
  fetchImpl: typeof fetch = fetch,
): LLMProvider {
  switch (config.provider) {
    case "openai":
      return new OpenAIProvider(config, fetchImpl);
    case "anthropic":
      return new AnthropicProvider(config, fetchImpl);
    case "gemini":
      return new GeminiProvider(config, fetchImpl);
    case "ollama":
      return new OllamaProvider(config, fetchImpl);
  }
}

export function resolveLLMConfigFromEnv(explicit?: LLMConfig): LLMConfig | undefined {
  if (explicit) return explicit;
  if (process.env.OPENAI_API_KEY) {
    return {
      provider: "openai",
      apiKey: process.env.OPENAI_API_KEY,
      baseUrl: process.env.OPENAI_BASE_URL,
      model: process.env.OPENAI_MODEL,
    };
  }
  if (process.env.ANTHROPIC_API_KEY) {
    return {
      provider: "anthropic",
      apiKey: process.env.ANTHROPIC_API_KEY,
      model: process.env.ANTHROPIC_MODEL,
    };
  }
  if (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY) {
    return {
      provider: "gemini",
      apiKey: process.env.GEMINI_API_KEY ?? process.env.GOOGLE_API_KEY,
      model: process.env.GEMINI_MODEL,
    };
  }
  return undefined;
}

export async function listOllamaModels(
  baseUrl = process.env.OLLAMA_HOST ?? "http://127.0.0.1:11434",
  fetchImpl: typeof fetch = fetch,
): Promise<string[]> {
  try {
    const res = await fetchWithTimeout(
      fetchImpl,
      `${baseUrl.replace(/\/+$/, "")}/api/tags`,
      { method: "GET" },
      1_500,
    );
    if (!res.ok) return [];
    const data = (await res.json()) as { models?: Array<{ name?: string }> };
    return (data.models ?? [])
      .map((m) => m.name)
      .filter((n): n is string => Boolean(n));
  } catch {
    return [];
  }
}

export async function detectAvailableProviders(
  fetchImpl: typeof fetch = fetch,
): Promise<DetectedProviderStatus[]> {
  const ollamaModels = await listOllamaModels(undefined, fetchImpl);
  return [
    {
      provider: "openai",
      configured: Boolean(process.env.OPENAI_API_KEY),
      defaultModel: process.env.OPENAI_MODEL ?? DEFAULT_MODELS.openai,
      hint: "OPENAI_API_KEY (or any OpenAI-compatible base URL)",
    },
    {
      provider: "anthropic",
      configured: Boolean(process.env.ANTHROPIC_API_KEY),
      defaultModel: process.env.ANTHROPIC_MODEL ?? DEFAULT_MODELS.anthropic,
      hint: "ANTHROPIC_API_KEY",
    },
    {
      provider: "gemini",
      configured: Boolean(process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY),
      defaultModel: process.env.GEMINI_MODEL ?? DEFAULT_MODELS.gemini,
      hint: "GEMINI_API_KEY",
    },
    {
      provider: "ollama",
      configured: ollamaModels.length > 0,
      defaultModel: ollamaModels[0] ?? DEFAULT_MODELS.ollama,
      models: ollamaModels,
      hint: "Local Ollama (http://127.0.0.1:11434)",
    },
  ];
}
