import type { LlmProvider, LlmRequest } from "@sdlcopilot/core";

export const DEFAULT_MODEL = "claude-sonnet-4-6";

export interface AnthropicOptions {
  apiKey: string;
  model?: string;
  baseUrl?: string;
  /** Injectable for tests. */
  fetch?: typeof fetch;
}

/** Anthropic Messages API over plain `fetch`, so the package has no SDK dependency. */
export function createAnthropicProvider(opts: AnthropicOptions): LlmProvider {
  const model = opts.model ?? DEFAULT_MODEL;
  const baseUrl = (opts.baseUrl ?? "https://api.anthropic.com").replace(/\/$/, "");
  const doFetch = opts.fetch ?? fetch;
  return {
    name: "anthropic",
    model,
    async complete(req: LlmRequest): Promise<string> {
      const res = await doFetch(`${baseUrl}/v1/messages`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-api-key": opts.apiKey,
          "anthropic-version": "2023-06-01",
        },
        body: JSON.stringify({
          model,
          max_tokens: req.maxTokens,
          system: req.system,
          messages: [{ role: "user", content: req.prompt }],
        }),
        signal: AbortSignal.timeout(120_000),
      });
      const text = await res.text();
      if (!res.ok) {
        let detail = text;
        try {
          detail = (JSON.parse(text) as { error?: { message?: string } }).error?.message ?? text;
        } catch {
          /* keep raw text */
        }
        throw new Error(`Anthropic API error ${res.status}: ${detail.slice(0, 300)}`);
      }
      const body = JSON.parse(text) as { content?: Array<{ type: string; text?: string }> };
      const out = (body.content ?? []).filter((b) => b.type === "text").map((b) => b.text ?? "").join("");
      if (!out) throw new Error("Anthropic API returned no text.");
      return out;
    },
  };
}

export interface ProviderConfig {
  provider?: string;
  model?: string;
  env: Record<string, string | undefined>;
}

export function createProvider(cfg: ProviderConfig): LlmProvider {
  const name = cfg.provider ?? "anthropic";
  if (name !== "anthropic") throw new Error(`Unknown provider "${name}". Supported: anthropic.`);
  const apiKey = cfg.env["ANTHROPIC_API_KEY"];
  if (!apiKey) throw new Error("Set ANTHROPIC_API_KEY to use --llm.");
  return createAnthropicProvider({
    apiKey,
    model: cfg.model ?? cfg.env["REPO_READ_MODEL"],
    baseUrl: cfg.env["ANTHROPIC_BASE_URL"],
  });
}
