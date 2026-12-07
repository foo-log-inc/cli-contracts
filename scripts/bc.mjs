#!/usr/bin/env node
// Generates, or checks, the modules `bc` (behavior-contracts) emits for the
// behaviors declared in src/behaviors/cli-program.ts, one per language runtime.
//
//   node scripts/bc.mjs generate   writes the modules
//   node scripts/bc.mjs check      exits 1 when a committed module differs from a fresh generation
//
// Only the `bc generate` and `bc check` commands write or compare a module; the
// output is committed as it is.
import { spawnSync } from "node:child_process";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const mode = process.argv[2];
if (mode !== "generate" && mode !== "check") {
  console.error("usage: node scripts/bc.mjs generate|check");
  process.exit(2);
}

const FROM = "src/behaviors/cli-program.ts";
const BEHAVIOR = "CliProgram";

// The language each module is generated for, and where the language's runtime
// (or, for TypeScript, the generator that copies it next to a program) keeps it.
export const TARGETS = [
  {
    lang: "typescript-typed",
    out: "src/bc/cli-program.ts",
    // The runtime the module imports sits next to it (scripts/build-bc-runtime.mjs).
    args: ["--runtime-import", "./bc-runtime/runtime.js"],
  },
  { lang: "go-typed-native", out: "go/cli_contracts_runtime/cliprogram/cli_program.go", args: [] },
  { lang: "rust-typed-native", out: "rust/cli_contracts_runtime/src/cli_program.rs", args: [] },
  { lang: "python-native", out: "python/cli_contracts_runtime/cli_program.py", args: [] },
  { lang: "php-native", out: "php/src/CliProgram.php", args: [] },
];

// The `bc` command of the installed behavior-contracts (its package.json bin).
const bin = resolve(root, "node_modules/behavior-contracts/dist/cli.js");

let failed = false;
for (const { lang, out, args } of TARGETS) {
  const result = spawnSync(
    process.execPath,
    [bin, mode, "--from", FROM, "--behavior", BEHAVIOR, "--lang", lang, "--out", out, ...args],
    { cwd: root, stdio: "inherit" },
  );
  if (result.status !== 0) failed = true;
}
process.exit(failed ? 1 : 0);
