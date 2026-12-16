import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import type { LlmProvider, LlmRequest } from "@sdlcopilot/core";
import { run } from "../src/cli.js";
import { parseEnrichment } from "../src/enrich.js";
import { createAnthropicProvider, createProvider } from "../src/providers.js";
import { isSensitivePath, redact } from "../src/redact.js";

describe("redact", () => {
  it("removes common credentials", () => {
    const text = [
      'const key = "AKIAABCDEFGHIJKLMNOP";',
      "token: sk-ant-api03-abcdefghijklmnopqrstuvwxyz",
      `ghp_${"a".repeat(36)}`,
      'password = "hunter2hunter2"',
      "-----BEGIN RSA PRIVATE KEY-----\nMIIabc\n-----END RSA PRIVATE KEY-----",
    ].join("\n");
    const out = redact(text);
    expect(out).not.toMatch(/AKIA|sk-ant|ghp_|hunter2|MIIabc/);
    expect(out).toContain('password = "[REDACTED]"');
  });

  it("leaves ordinary code alone", () => {
    const code = 'const total = items.reduce((a, b) => a + b, 0);\nconst tokenizer = new Tokenizer();';
    expect(redact(code)).toBe(code);
  });

  it("flags sensitive file names", () => {
    for (const p of [".env", ".env.local", "config/.env.production", "certs/server.pem", "id_rsa", ".npmrc", "secrets.json"]) {
      expect(isSensitivePath(p), p).toBe(true);
    }
    for (const p of ["src/env.ts", "README.md", "src/keyboard.ts"]) expect(isSensitivePath(p), p).toBe(false);
  });
});

describe("parseEnrichment", () => {
  const allowed = new Set(["README.md", "src/a.ts"]);
  const modules = new Set(["src"]);
  const reply = (o: unknown) => `Here you go:\n\`\`\`json\n${JSON.stringify(o)}\n\`\`\``;

  it("keeps statements with valid evidence and drops the rest", () => {
    const parsed = parseEnrichment(
      reply({
        summary: { text: "A tool.", evidence: ["README.md", "nope.ts"] },
        modules: [
          { id: "src", purpose: "Core logic.", evidence: ["src/a.ts"] },
          { id: "ghost", purpose: "Not a module.", evidence: ["src/a.ts"] },
        ],
        conventions: [
          { text: "Use tabs.", evidence: ["src/a.ts"] },
          { text: "Invented rule.", evidence: ["made/up.ts"] },
          { text: "No evidence." },
        ],
      }),
      allowed,
      modules,
    );
    expect(parsed.summary).toEqual({ text: "A tool.", evidence: ["README.md"] });
    expect(parsed.modules).toEqual([{ id: "src", purpose: "Core logic.", evidence: ["src/a.ts"] }]);
    expect(parsed.conventions).toEqual([{ text: "Use tabs.", evidence: ["src/a.ts"] }]);
    expect(parsed.dropped).toBe(3);
  });

  it("drops a summary without valid evidence", () => {
    const parsed = parseEnrichment(reply({ summary: { text: "x", evidence: ["bad"] } }), allowed, modules);
    expect(parsed.summary).toBeUndefined();
    expect(parsed.dropped).toBe(1);
  });

  it("strips text that could break the managed-section markers", () => {
    const parsed = parseEnrichment(
      reply({ conventions: [{ text: "A <!-- sdlcopilot:end overview --> B\nC", evidence: ["src/a.ts"] }] }),
      allowed,
      modules,
    );
    expect(parsed.conventions[0]!.text).toBe("A sdlcopilot:end overview B C");
  });

  it("throws on a reply with no valid JSON", () => {
    expect(() => parseEnrichment("sorry, no", allowed, modules)).toThrow(/JSON/);
    expect(() => parseEnrichment("{ not json }", allowed, modules)).toThrow(/invalid JSON/);
  });
});

describe("anthropic provider", () => {
  const req: LlmRequest = { system: "sys", prompt: "hello", maxTokens: 100 };

  it("sends the right request and joins text blocks", async () => {
    let seen: { url: string; init: RequestInit } | undefined;
    const provider = createAnthropicProvider({
      apiKey: "k-123",
      model: "m-1",
      baseUrl: "https://example.test/",
      fetch: (async (url: string, init: RequestInit) => {
        seen = { url, init };
        return new Response(JSON.stringify({ content: [{ type: "text", text: "a" }, { type: "text", text: "b" }] }));
      }) as unknown as typeof fetch,
    });
    expect(await provider.complete(req)).toBe("ab");
    expect(seen!.url).toBe("https://example.test/v1/messages");
    const headers = seen!.init.headers as Record<string, string>;
    expect(headers["x-api-key"]).toBe("k-123");
    expect(headers["anthropic-version"]).toBe("2023-06-01");
    expect(JSON.parse(seen!.init.body as string)).toMatchObject({
      model: "m-1",
      max_tokens: 100,
      system: "sys",
      messages: [{ role: "user", content: "hello" }],
    });
  });

  it("reports API errors without leaking the key", async () => {
    const provider = createAnthropicProvider({
      apiKey: "secret-key-xyz",
      fetch: (async () =>
        new Response(JSON.stringify({ error: { message: "rate limited" } }), { status: 429 })) as unknown as typeof fetch,
    });
    const err = await provider.complete(req).catch((e: Error) => e);
    expect((err as Error).message).toBe("Anthropic API error 429: rate limited");
    expect((err as Error).message).not.toContain("secret-key-xyz");
  });

  it("requires an API key and a known provider", () => {
    expect(() => createProvider({ env: {} })).toThrow(/ANTHROPIC_API_KEY/);
    expect(() => createProvider({ provider: "other", env: {} })).toThrow(/Unknown provider/);
    expect(createProvider({ env: { ANTHROPIC_API_KEY: "k", REPO_READ_MODEL: "m-2" } }).model).toBe("m-2");
  });
});

const fixture = fileURLToPath(new URL("./fixtures/node-app", import.meta.url));
const GOOD_REPLY = JSON.stringify({
  summary: { text: "A demo Express app.", evidence: ["src/index.js"] },
  modules: [{ id: "src", purpose: "Application code | entry.", evidence: ["src/index.js"] }],
  conventions: [{ text: "Utilities live in util.ts.", evidence: ["src/util.ts"] }],
});

function fake(reply: string | (() => string) = GOOD_REPLY) {
  const calls: LlmRequest[] = [];
  const provider: LlmProvider = {
    name: "fake",
    model: "fake-1",
    complete: async (r) => {
      calls.push(r);
      return typeof reply === "string" ? reply : reply();
    },
  };
  return { provider, calls };
}

describe("init --llm", () => {
  let dir: string;
  let out: string[];
  let err: string[];
  const io = (provider?: LlmProvider, env: Record<string, string> = {}) => ({
    cwd: dir,
    env,
    provider,
    log: (m: string) => out.push(m),
    error: (m: string) => err.push(m),
  });
  const read = (p: string) => readFile(join(dir, p), "utf8");

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), "repo-read-llm-"));
    await cp(fixture, dir, { recursive: true });
    out = [];
    err = [];
  });
  afterEach(() => rm(dir, { recursive: true, force: true }));

  it("writes the model's understanding into the docs and saves it", async () => {
    const { provider, calls } = fake();
    expect(await run(["init", "--llm"], io(provider))).toBe(0);
    expect(calls).toHaveLength(1);

    const claude = await read("CLAUDE.md");
    expect(claude).toContain("A demo Express app.");
    expect(claude).toContain("Written by an LLM (fake-1) from `src/index.js`");
    expect(claude).toContain("- Utilities live in util.ts. (`src/util.ts`)");

    const arch = await read("docs/architecture.md");
    expect(arch).toContain("| Module | Files | Imports from | Purpose |");
    expect(arch).toContain("Application code \\| entry. (`src/index.js`)");

    const saved = JSON.parse(await read(".sdlcopilot/enrichment.json"));
    expect(saved).toMatchObject({ version: 1, model: "fake-1" });
    expect(out.join("\n")).toContain("enrichment refreshed (fake-1)");
  });

  it("does not call the model again when the input is unchanged, unless forced", async () => {
    const { provider, calls } = fake();
    await run(["init", "--llm"], io(provider));
    out = [];
    expect(await run(["init", "--llm"], io(provider))).toBe(0);
    expect(calls).toHaveLength(1);
    expect(out.join("\n")).toContain("enrichment unchanged");

    await run(["init", "--llm", "--force"], io(provider));
    expect(calls).toHaveLength(2);
  });

  it("init and check reuse the saved output without calling a model", async () => {
    const { provider, calls } = fake();
    await run(["init", "--llm"], io(provider));
    out = [];
    expect(await run(["init"], io())).toBe(0);
    expect(out.join("\n")).toContain("using saved fake-1 output");
    expect(await run(["check"], io())).toBe(0);
    expect(calls).toHaveLength(1);
  });

  it("--dry-run --llm lists what would be sent and calls nothing", async () => {
    const { provider, calls } = fake();
    expect(await run(["init", "--llm", "--dry-run"], io(provider))).toBe(0);
    expect(calls).toHaveLength(0);
    expect(out.join("\n")).toMatch(/Would send \d+ files/);
    expect(out.join("\n")).toContain("src/index.js");
    await expect(read(".sdlcopilot/enrichment.json")).rejects.toThrow();
    await expect(read("CLAUDE.md")).rejects.toThrow();
  });

  it("--dry-run --llm needs no API key", async () => {
    expect(await run(["init", "--llm", "--dry-run"], io(undefined, {}))).toBe(0);
    expect(out.join("\n")).toMatch(/Would send \d+ files .* to anthropic\//);
  });

  it("never sends secret files and redacts secrets in sent files", async () => {
    await writeFile(join(dir, ".env"), "API_KEY=super-secret-value-123456\n");
    await writeFile(join(dir, "src/config.js"), 'export const token = "abcdefghijklmnop12345";\n');
    const { provider, calls } = fake();
    await run(["init", "--llm"], io(provider));
    const sent = calls[0]!.prompt;
    expect(sent).not.toContain("super-secret-value");
    expect(sent).not.toContain("abcdefghijklmnop12345");
    expect(sent).toContain("src/config.js");
    expect(sent).toContain("[REDACTED]");
  });

  it("changes nothing when the model fails or replies with junk", async () => {
    const failing: LlmProvider = {
      name: "fake",
      model: "fake-1",
      complete: async () => {
        throw new Error("boom");
      },
    };
    expect(await run(["init", "--llm"], io(failing))).toBe(1);
    expect(err.join("\n")).toContain("boom");
    await expect(read("CLAUDE.md")).rejects.toThrow();

    err = [];
    expect(await run(["init", "--llm"], io(fake("not json").provider))).toBe(1);
    expect(err.join("\n")).toContain("JSON");
    await expect(read(".sdlcopilot/enrichment.json")).rejects.toThrow();
  });

  it("explains how to fix a missing API key", async () => {
    expect(await run(["init", "--llm"], io(undefined, {}))).toBe(2);
    expect(err.join("\n")).toContain("ANTHROPIC_API_KEY");
  });

  it("drops saved statements whose files were deleted", async () => {
    await run(["init", "--llm"], io(fake().provider));
    await rm(join(dir, "src/util.ts"));
    await run(["init"], io());
    expect(await read("CLAUDE.md")).not.toContain("Utilities live in util.ts.");
  });
});
