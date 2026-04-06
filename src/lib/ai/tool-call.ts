export type ToolCallInput = {
  images?: { base64: string; mimeType: string }[];
  text?: string;
};

export type ToolCallConfig = {
  provider: "kimi" | "openai" | "anthropic";
  model: string;
  apiKey: string;
  baseURL?: string;
};

export type ToolCallResult<T> = {
  raw: string;
  parsed: T;
  usage?: { inputTokens: number; outputTokens: number };
};

type ProviderFn = <T>(
  input: ToolCallInput,
  prompt: string,
  config: ToolCallConfig,
  parser: (raw: string) => T
) => Promise<ToolCallResult<T>>;

const providers: Record<string, ProviderFn> = {};

export function registerProvider(name: string, fn: ProviderFn) {
  providers[name] = fn;
}

/**
 * Model-agnostic tool call function.
 * Takes (input, prompt, output parser) and routes to the configured provider.
 * Swap models by changing the config — no code changes needed.
 */
export async function toolCall<T>(
  input: ToolCallInput,
  prompt: string,
  config: ToolCallConfig,
  parser: (raw: string) => T
): Promise<ToolCallResult<T>> {
  const providerFn = providers[config.provider];
  if (!providerFn) {
    const available = Object.keys(providers).join(", ") || "(none registered)";
    console.error(`[toolCall] Unknown provider "${config.provider}". Registered providers: ${available}`);
    throw new Error(
      `Unknown provider: ${config.provider}. Available: ${available}`
    );
  }

  const imageCount = input.images?.length ?? 0;
  const textLen = input.text?.length ?? 0;
  console.log(`[toolCall] Calling ${config.provider}/${config.model} — ${imageCount} image(s), ${textLen} chars text, prompt: ${prompt.slice(0, 80)}...`);

  const start = Date.now();
  try {
    const result = await providerFn(input, prompt, config, parser);
    const elapsed = ((Date.now() - start) / 1000).toFixed(1);
    console.log(`[toolCall] Response received in ${elapsed}s — ${result.raw.length} chars`);
    return result;
  } catch (err) {
    const elapsed = ((Date.now() - start) / 1000).toFixed(1);
    console.error(`[toolCall] FAILED after ${elapsed}s:`, err);
    throw err;
  }
}

/**
 * Get default config from environment variables.
 */
export function getDefaultConfig(): ToolCallConfig {
  return {
    provider: (process.env.AI_PROVIDER as ToolCallConfig["provider"]) || "kimi",
    model: process.env.AI_MODEL || "accounts/fireworks/models/kimi-k2p5",
    apiKey: process.env.FIREWORKS_API_KEY || "",
    baseURL: process.env.AI_BASE_URL || "https://api.fireworks.ai/inference/v1",
  };
}
