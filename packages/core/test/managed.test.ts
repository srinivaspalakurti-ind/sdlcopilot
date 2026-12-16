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

  it("removes managed blocks that are no longer generated, keeping everything else", () => {
    const first = applyManagedSections(undefined, "Doc", { a: "keep", b: "stale", c: "keep too" });
    const withNotes = first.replace("# Doc", "# Doc\n\nIntro by hand.");
    const out = applyManagedSections(withNotes, "Doc", { a: "keep", c: "keep too" });
    expect(out).not.toContain("stale");
    expect(out).not.toContain("sdlcopilot:start b");
    expect(out).toContain("Intro by hand.");
    expect(out).toContain("<!-- sdlcopilot:start a -->");
    expect(out).toContain("<!-- sdlcopilot:start c -->");
    expect(out).not.toMatch(/\n{3,}/);
    expect(applyManagedSections(out, "Doc", { a: "keep", c: "keep too" })).toBe(out);
  });

  it("removes a stale block at the end of the file cleanly", () => {
    const first = applyManagedSections(undefined, "Doc", { a: "keep", z: "stale" });
    const out = applyManagedSections(first, "Doc", { a: "keep" });
    expect(out.endsWith("<!-- sdlcopilot:end a -->\n")).toBe(true);
  });

  it("is idempotent", () => {
    const once = applyManagedSections(undefined, "Doc", { a: "x", b: "y" });
    expect(applyManagedSections(once, "Doc", { a: "x", b: "y" })).toBe(once);
  });
});
