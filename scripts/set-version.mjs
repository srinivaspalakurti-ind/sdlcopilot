// Lockstep versioning: set one version across all packages and their internal deps.
// Usage: node scripts/set-version.mjs 0.1.0
import { readFileSync, writeFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const version = process.argv[2];
if (!/^\d+\.\d+\.\d+(-[\w.]+)?$/.test(version ?? "")) {
  console.error("Usage: node scripts/set-version.mjs <semver>");
  process.exit(1);
}

const pkgsDir = new URL("../packages/", import.meta.url).pathname;
const dirs = readdirSync(pkgsDir);
const names = new Set(dirs.map((d) => JSON.parse(readFileSync(join(pkgsDir, d, "package.json"), "utf8")).name));

for (const d of dirs) {
  const file = join(pkgsDir, d, "package.json");
  const pkg = JSON.parse(readFileSync(file, "utf8"));
  pkg.version = version;
  for (const field of ["dependencies", "peerDependencies", "optionalDependencies"]) {
    for (const dep of Object.keys(pkg[field] ?? {})) {
      if (names.has(dep)) pkg[field][dep] = version;
    }
  }
  writeFileSync(file, `${JSON.stringify(pkg, null, 2)}\n`);
  console.log(`${pkg.name} -> ${version}`);
}
