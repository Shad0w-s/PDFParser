import OpenAI from "openai";
import {
  registerProvider,
  type ToolCallInput,
  type ToolCallConfig,
  type ToolCallResult,
} from "../tool-call";

// Singleton client cache — reuse across all requests to avoid repeated SSL handshakes
const clientCache = new Map<string, OpenAI>();

function getClient(config: ToolCallConfig): OpenAI {
  const key = `${config.apiKey}:${config.baseURL}`;
  if (!clientCache.has(key)) {
    clientCache.set(
      key,
      new OpenAI({
        apiKey: config.apiKey,
        baseURL: config.baseURL || "https://api.fireworks.ai/inference/v1",
      })
    );
    console.log(`[kimi-provider] Created new OpenAI client for ${config.baseURL}`);
  }
  return clientCache.get(key)!;
}

async function kimiProvider<T>(
  input: ToolCallInput,
  prompt: string,
  config: ToolCallConfig,
  parser: (raw: string) => T
): Promise<ToolCallResult<T>> {
  const client = getClient(config);

  const content: OpenAI.ChatCompletionContentPart[] = [];

  if (input.images) {
    for (const img of input.images) {
      content.push({
        type: "image_url",
        image_url: {
          url: `data:${img.mimeType};base64,${img.base64}`,
        },
      });
    }
  }

  content.push({ type: "text", text: prompt });
  if (input.text) {
    content.push({ type: "text", text: input.text });
  }

  let response;
  try {
    response = await client.chat.completions.create({
      model: config.model,
      messages: [{ role: "user", content }],
      max_tokens: 4096,
    });
  } catch (err) {
    if (err instanceof OpenAI.APIError) {
      console.error(`[kimi-provider] API error: ${err.status} ${err.message} (code: ${err.code})`);
    }
    throw err;
  }

  const raw = response.choices[0]?.message?.content || "";
  const finishReason = response.choices[0]?.finish_reason;

  if (raw.length === 0) {
    console.warn(`[kimi-provider] Empty response — finish_reason: ${finishReason}`);
    console.warn(`[kimi-provider] choices[0]:`, JSON.stringify(response.choices[0]));
  }

  return {
    raw,
    parsed: parser(raw),
    usage: response.usage
      ? {
          inputTokens: response.usage.prompt_tokens,
          outputTokens: response.usage.completion_tokens,
        }
      : undefined,
  };
}

registerProvider("kimi", kimiProvider);
