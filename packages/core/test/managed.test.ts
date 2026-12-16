import { describe, expect, it } from "vitest";
import { applyManagedSections } from "../src/managed.js";

describe("applyManagedSections", () => {
  it("builds a new document", () => {
    const out = applyManagedSections(undefined, "Doc", { a: "hello" });
    expect(out).toContain("# Doc");
    expect(out).toContain("<!-- sdlcopilot:start a -->\nhello\n<!-- sdlcopilot:end a -->");
  });

  it("replaces only managed content and keeps hand-written text", () => {
    const first = applyManagedSections(undefined, "Doc", { a: "old" });
    const edited = `${first}\nMy own notes.\n`;
    const out = applyManagedSections(edited, "Doc", { a: "new" });
    expect(out).toContain("new");
    expect(out).not.toContain("old");
    expect(out).toContain("My own notes.");
  });

  it("appends a managed section to a file that has none, preserving content", () => {
    const out = applyManagedSections("# Mine\n\nHand written.\n", "Doc", { a: "gen" });
    expect(out.startsWith("# Mine\n\nHand written.")).toBe(true);
    expect(out).toContain("<!-- sdlcopilot:start a -->");
  });

  it("is idempotent", () => {
    const once = applyManagedSections(undefined, "Doc", { a: "x", b: "y" });
    expect(applyManagedSections(once, "Doc", { a: "x", b: "y" })).toBe(once);
  });
});
