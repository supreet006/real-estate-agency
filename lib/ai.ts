export interface AiMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface AiOptions {
  messages: AiMessage[];
  temperature?: number;
  maxTokens?: number;
  timeoutMs?: number;
}

interface AiProvider {
  name: "openrouter" | "openai";
  url: string;
  key: string;
  model: string;
  extraHeaders?: Record<string, string>;
}

/**
 * Picks the AI provider from the environment.
 * OPENROUTER_API_KEY wins when both keys are set.
 */
function getProvider(): AiProvider | null {
  const openRouterKey = (process.env.OPENROUTER_API_KEY || "").trim();
  if (openRouterKey) {
    const appUrl = (process.env.APP_URL || process.env.NEXT_PUBLIC_APP_URL || "").trim();
    const extraHeaders: Record<string, string> = { "X-Title": "PropElite" };
    if (appUrl) extraHeaders["HTTP-Referer"] = appUrl;
    return {
      name: "openrouter",
      url: "https://openrouter.ai/api/v1/chat/completions",
      key: openRouterKey,
      model: (process.env.OPENROUTER_MODEL || "").trim() || "openai/gpt-4o-mini",
      extraHeaders,
    };
  }
  const openAiKey = (process.env.OPENAI_API_KEY || "").trim();
  if (openAiKey) {
    return {
      name: "openai",
      url: "https://api.openai.com/v1/chat/completions",
      key: openAiKey,
      model: (process.env.OPENAI_MODEL || "").trim() || "gpt-4o-mini",
    };
  }
  return null;
}

/** True when an AI key is set, so the app can ask a model for help. */
export function aiConfigured(): boolean {
  return getProvider() !== null;
}

/**
 * Calls the configured chat model and returns the reply text.
 * Returns null on any error, so callers fall back to their own answer.
 */
export async function chatCompletion(options: AiOptions): Promise<string | null> {
  const provider = getProvider();
  if (!provider) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? 9000);
  try {
    const res = await fetch(provider.url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${provider.key}`,
        ...(provider.extraHeaders || {}),
      },
      body: JSON.stringify({
        model: provider.model,
        temperature: options.temperature ?? 0.3,
        max_tokens: options.maxTokens ?? 180,
        messages: options.messages,
      }),
      signal: controller.signal,
    });
    if (!res.ok) {
      const detail = (await res.text().catch(() => "")).replace(/\s+/g, " ").slice(0, 300);
      console.error(`[ai] ${provider.name} returned ${res.status}. ${detail}`);
      return null;
    }
    const data = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
    const text = data.choices?.[0]?.message?.content?.trim();
    return text || null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
