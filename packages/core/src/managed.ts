const start = (id: string) => `<!-- sdlcopilot:start ${id} -->`;
const end = (id: string) => `<!-- sdlcopilot:end ${id} -->`;

const block = (id: string, body: string) =>
  `${start(id)}\n${body.trim()}\n${end(id)}`;

/**
 * Write generated sections into a document without touching hand-written text.
 * - No existing document: build one from `title` and all sections.
 * - Existing document: replace content between markers of known sections,
 *   and append sections that have no markers yet.
 */
export function applyManagedSections(
  existing: string | undefined,
  title: string,
  sections: Record<string, string>,
): string {
  if (existing === undefined) {
    const body = Object.entries(sections)
      .map(([id, text]) => block(id, text))
      .join("\n\n");
    return `# ${title}\n\n${body}\n`;
  }

  let result = existing;
  const missing: string[] = [];
  for (const [id, text] of Object.entries(sections)) {
    const s = result.indexOf(start(id));
    const e = result.indexOf(end(id));
    if (s !== -1 && e > s) {
      result = result.slice(0, s) + block(id, text) + result.slice(e + end(id).length);
    } else {
      missing.push(block(id, text));
    }
  }
  // Blocks we wrote earlier that are no longer generated are removed, so stale content cannot linger.
  let removed = false;
  result = result.replace(
    /\n*<!-- sdlcopilot:start ([\w-]+) -->[\s\S]*?<!-- sdlcopilot:end \1 -->\n*/g,
    (match, id: string) => {
      if (Object.hasOwn(sections, id)) return match;
      removed = true;
      return "\n\n";
    },
  );
  if (removed) result = `${result.replace(/\n{3,}/g, "\n\n").replace(/\s*$/, "")}\n`;

  if (missing.length > 0) {
    result = `${result.replace(/\s*$/, "")}\n\n${missing.join("\n\n")}\n`;
  }
  return result;
}
