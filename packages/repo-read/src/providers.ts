import type { LlmProvider, LlmRequest } from "@sdlcopilot/core";

export const DEFAULT_MODEL = "claude-sonnet-4-6";

export interface AnthropicOptions {
  /** Sent as `x-api-key`. */
  apiKey?: string;
  /** Sent as `Authorization: Bearer`. For gateways that issue tokens instead of API keys. */
  authToken?: string;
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
  if (!opts.apiKey && !opts.authToken) throw new Error("An API key or auth token is required.");
  const auth: Record<string, string> = opts.apiKey
    ? { "x-api-key": opts.apiKey }
    : { authorization: `Bearer ${opts.authToken}` };
  return {
    name: "anthropic",
    model,
    async complete(req: LlmRequest): Promise<string> {
      const res = await doFetch(`${baseUrl}/v1/messages`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          ...auth,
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
  const authToken = cfg.env["ANTHROPIC_AUTH_TOKEN"];
  if (!apiKey && !authToken) throw new Error("Set ANTHROPIC_API_KEY (or ANTHROPIC_AUTH_TOKEN for a gateway) to use --llm.");
  return createAnthropicProvider({
    apiKey,
    authToken,
    // Gateways often expose their own model names, so honour ANTHROPIC_MODEL as Claude Code does.
    model: cfg.model ?? cfg.env["REPO_READ_MODEL"] ?? cfg.env["ANTHROPIC_MODEL"],
    baseUrl: cfg.env["ANTHROPIC_BASE_URL"],
  });
}
