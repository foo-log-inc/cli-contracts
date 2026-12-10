#!/usr/bin/env node
// Builds the runtime a generated TypeScript program's behaviors import
// (src/bc/bc-runtime/), from the published `behavior-contracts/runtime`:
//
//   runtime.js   the runtime and everything it imports, bundled by esbuild into one file
//   *.d.ts       the runtime's type declarations, copied as they are published
//
// A generated program then imports only Node.js and the files next to it:
// behavior-contracts is a development dependency, not one of the program's.
//
//   node scripts/build-bc-runtime.mjs           writes src/bc/bc-runtime/
//   node scripts/build-bc-runtime.mjs --check   exits 1 when src/bc/bc-runtime/ differs from a fresh build
//   node scripts/build-bc-runtime.mjs --dist    copies runtime.js and the declarations to where the compiled behaviors in dist/ import it from,
//                                               and the Behaviors and the documents of contracts/ that `ssot-contracts compile-behaviors`
//                                               generated (src/generated/behaviors/) to dist/generated/behaviors/ (npm run build)
//
// The files are not edited; a different behavior-contracts version is taken by
// changing the dependency and building again.
import { build } from "esbuild";
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const check = process.argv.includes("--check");
const distMode = process.argv.includes("--dist");
const bcDist = resolve(root, "node_modules/behavior-contracts/dist");
const outDir = resolve(root, "src/bc/bc-runtime");

// `tsc` emits what it compiles; the bundled runtime and its declarations are
// not compiled, so they are copied to where the compiled behaviors (dist/bc, and
// dist/generated/bc for the program cli-contracts generates for itself) import
// it from; the published declarations then resolve under a consumer's strict check.
// The Behaviors and the documents of contracts/ (src/generated/behaviors/, JavaScript that src/contract-source.ts
// imports) are not compiled either, so they are copied to the same place below dist/.
if (distMode) {
  for (const dir of ["dist/bc/bc-runtime", "dist/generated/bc/bc-runtime"]) {
    mkdirSync(resolve(root, dir), { recursive: true });
    for (const file of readdirSync(outDir)) copyFileSync(resolve(outDir, file), resolve(root, dir, file));
  }
  const behaviors = resolve(root, "src/generated/behaviors");
  mkdirSync(resolve(root, "dist/generated/behaviors"), { recursive: true });
  for (const file of readdirSync(behaviors)) copyFileSync(resolve(behaviors, file), resolve(root, "dist/generated/behaviors", file));
  process.exit(0);
}

/** The declaration files `runtime.d.ts` imports, directly or not. */
function declarationClosure() {
  const names = ["runtime"];
  for (let i = 0; i < names.length; i++) {
    const text = readFileSync(resolve(bcDist, `${names[i]}.d.ts`), "utf-8");
    for (const [, name] of text.matchAll(/from "\.\/([^"/]+)\.js"/g)) {
      if (!names.includes(name)) names.push(name);
    }
  }
  return names.sort();
}

const bundle = await build({
  entryPoints: [resolve(bcDist, "runtime.js")],
  absWorkingDir: root,
  bundle: true,
  format: "esm",
  platform: "node",
  target: "node20",
  write: false,
  logLevel: "warning",
});

const files = new Map([["runtime.js", bundle.outputFiles[0].text]]);
for (const name of declarationClosure()) {
  files.set(`${name}.d.ts`, readFileSync(resolve(bcDist, `${name}.d.ts`), "utf-8"));
}

if (check) {
  const stale = existsSync(outDir) ? readdirSync(outDir).filter((file) => !files.has(file)) : [];
  const differing = [...files].filter(([file, text]) => !existsSync(resolve(outDir, file)) || readFileSync(resolve(outDir, file), "utf-8") !== text);
  for (const file of stale) console.error(`src/bc/bc-runtime/${file}: not part of the build`);
  for (const [file] of differing) console.error(`src/bc/bc-runtime/${file}: differs from the build`);
  if (stale.length > 0 || differing.length > 0) process.exit(1);
  console.log(`src/bc/bc-runtime: up to date (${files.size} files)`);
} else {
  mkdirSync(outDir, { recursive: true });
  for (const [file, text] of files) writeFileSync(resolve(outDir, file), text);
  console.log(`src/bc/bc-runtime: ${files.size} files written`);
}
