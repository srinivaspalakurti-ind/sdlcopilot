// Fail the release if the git tag, package versions and internal deps disagree.
// Usage: node scripts/check-release.mjs v0.1.0
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const tag = process.argv[2] ?? "";
const version = tag.replace(/^v/, "");
const pkgsDir = new URL("../packages/", import.meta.url).pathname;
const pkgs = readdirSync(pkgsDir).map((d) => JSON.parse(readFileSync(join(pkgsDir, d, "package.json"), "utf8")));
const names = new Set(pkgs.map((p) => p.name));

const errors = [];
if (!/^\d+\.\d+\.\d+(-[\w.]+)?$/.test(version)) errors.push(`Tag "${tag}" is not vX.Y.Z`);
for (const p of pkgs) {
  if (p.version !== version) errors.push(`${p.name} is ${p.version}, tag is ${version}`);
  if (!p.repository?.url) errors.push(`${p.name} has no repository.url (required for provenance)`);
  for (const [dep, range] of Object.entries(p.dependencies ?? {})) {
    if (names.has(dep) && range !== version) errors.push(`${p.name} depends on ${dep}@${range}, expected ${version}`);
  }
}
if (errors.length) {
  console.error(errors.map((e) => `- ${e}`).join("\n"));
  process.exit(1);
}
console.log(`Release ${version} OK for ${pkgs.map((p) => p.name).join(", ")}`);
