import OpenAI from "openai";
import {
  registerProvider,
  type ToolCallInput,
  type ToolCallConfig,
  type ToolCallResult,
} from "../tool-call";

async function openaiProvider<T>(
  input: ToolCallInput,
  prompt: string,
  config: ToolCallConfig,
  parser: (raw: string) => T
): Promise<ToolCallResult<T>> {
  const client = new OpenAI({
    apiKey: config.apiKey,
    baseURL: config.baseURL,
  });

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

  const response = await client.chat.completions.create({
    model: config.model,
    messages: [{ role: "user", content }],
    max_tokens: 4096,
  });

  const raw = response.choices[0]?.message?.content || "";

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

registerProvider("openai", openaiProvider);
