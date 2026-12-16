#!/usr/bin/env node
import { run } from "./cli.js";

run(process.argv.slice(2), {
  log: (m) => console.log(m),
  error: (m) => console.error(m),
  cwd: process.cwd(),
  env: process.env,
}).then(
  (code) => {
    process.exitCode = code;
  },
  (err: unknown) => {
    console.error(err instanceof Error ? err.message : err);
    process.exitCode = 1;
  },
);
