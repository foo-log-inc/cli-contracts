#!/usr/bin/env node
/**
 * Bundle builder for cli-contracts CLI.
 *
 * Produces a self-contained CLI that only requires Node.js 22.5+ and (optionally)
 * the LLM SDK packages that are kept external: @anthropic-ai/claude-agent-sdk,
 * @google/adk, @openai/agents, @google/genai, agent-contracts-runtime.
 *
 *   dist/bundle/main.mjs and its chunks   the CLI (src/cli.ts), split at the modules that a command
 *                                         loads when it runs (`import()`), so a run loads only the
 *                                         chunks of the command it runs
 *   dist/cli-contracts.bundle.mjs         the command (package.json bin, src/launcher.ts): turns on the
 *                                         compile cache of Node.js, then loads dist/bundle/main.mjs
 *
 * Usage:
 *   node esbuild.bundle.mjs            # normal bundle
 *   node esbuild.bundle.mjs --minify   # minified bundle
 */

import { build } from "esbuild";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { sep } from "node:path";

const pkg = JSON.parse(readFileSync("package.json", "utf8"));
// The documents of contracts/, schemas/ and renderers/ that the bundle holds as parsed values (src/contract-source.ts).
const { documents } = await import("./src/generated/behaviors/documents.js");
const minify = process.argv.includes("--minify");

const OUT_DIR = "dist/bundle";
const LAUNCHER = "dist/cli-contracts.bundle.mjs";

const externalSdks = [
  "@anthropic-ai/claude-agent-sdk",
  "@anthropic-ai/sdk",
  "@google/adk",
  "@openai/agents",
  "@google/genai",
  // Loaded by `await import()` in src/auditor/auditor.ts only when an audit command runs;
  // it brings in zod, which the bundle must not contain.
  "agent-contracts-runtime",
];

/**
 * Plugin: inline build-time constants.
 *
 * - src/package-info.ts: replaces the read of package.json with its values, as the chunks
 *   are not next to package.json.
 * - src/cli.ts: strips the source shebang (the launcher is the command).
 * - src/generators/typescript.ts: inlines the policy-leaf.ts,
 *   program-runtime.ts and src/bc/ content so the generate command works without the
 *   source tree on disk.
 * - src/contract-source.ts: inlines the templates of the Renderer Contracts.
 */
const inlineBuildTimeConstants = {
  name: "inline-build-time-constants",
  setup(build) {
    build.onLoad({ filter: /src[\\/]package-info\.ts$/ }, async (args) => {
      const contents = readFileSync(args.path, "utf8");
      const values = { version: pkg.version, dependencies: { "behavior-contracts": pkg.dependencies["behavior-contracts"] } };
      const replaced = contents.replace(
        /\/\/ <package-json>[^\n]*\n[\s\S]*?\/\/ <\/package-json>/,
        () => `const pkg: { version: string; dependencies: Record<string, string> } = ${JSON.stringify(values)};`,
      );
      if (replaced === contents) throw new Error("esbuild.bundle.mjs: package-json in package-info.ts was not found");
      return { contents: replaced, loader: "ts" };
    });

    build.onLoad({ filter: /src[\\/]cli\.ts$/ }, async (args) => {
      let contents = readFileSync(args.path, "utf8");
      contents = contents.replace(/^#!.*\n/, "");
      return { contents, loader: "ts" };
    });

    // The files runtimeSources() reads (src/generators/typescript.ts): the runtimes and src/bc/.
    const runtimeSources = Object.fromEntries(
      ["policy-leaf.ts", "program-runtime.ts"]
        .concat(
          readdirSync("src/bc", { recursive: true, encoding: "utf-8" })
            .filter((path) => statSync(`src/bc/${path}`).isFile())
            .map((path) => `bc/${path.split(sep).join("/")}`),
        )
        .map((path) => [path, readFileSync(`src/${path}`, "utf8")]),
    );
    // The files resourceTexts() reads (src/contract-source.ts): the files of contracts/, schemas/ and renderers/ that the documents
    // that `npm run behaviors:generate` parsed do not hold (the templates of the Renderer Contracts).
    const resourceTexts = Object.fromEntries(
      ["contracts", "schemas", "renderers"].flatMap((dir) =>
        readdirSync(dir, { recursive: true, encoding: "utf-8" })
          .map((path) => path.split(sep).join("/"))
          .filter((path) => statSync(`${dir}/${path}`).isFile() && !Object.hasOwn(documents, `${dir}/${path}`))
          .sort()
          .map((path) => [`${dir}/${path}`, readFileSync(`${dir}/${path}`, "utf8")]),
      ),
    );
    build.onLoad({ filter: /src[\\/]contract-source\.ts$/ }, async (args) => {
      let contents = readFileSync(args.path, "utf8");

      const replaced = contents.replace(
        /\/\/ <contract-sources>[^\n]*\n[\s\S]*?\/\/ <\/contract-sources>/,
        // A function, so that a `$` in the files is not read as a replacement pattern.
        () => `function resourceTexts(): Record<string, string> {\n  return ${JSON.stringify(resourceTexts)};\n}`,
      );
      if (replaced === contents) throw new Error("esbuild.bundle.mjs: contract-sources in contract-source.ts was not found");
      contents = replaced;

      return { contents, loader: "ts" };
    });

    build.onLoad({ filter: /generators[\\/]typescript\.ts$/ }, async (args) => {
      let contents = readFileSync(args.path, "utf8");

      const replaced = contents.replace(
        /\/\/ <runtime-sources>[^\n]*\n[\s\S]*?\/\/ <\/runtime-sources>/,
        // A function, so that a `$` in the files is not read as a replacement pattern.
        () => `function runtimeSources(): Record<string, string> {\n  return ${JSON.stringify(runtimeSources)};\n}`,
      );
      if (replaced === contents) throw new Error("esbuild.bundle.mjs: runtime-sources in typescript.ts was not found");
      contents = replaced;

      return { contents, loader: "ts" };
    });
  },
};

const common = {
  bundle: true,
  format: "esm",
  platform: "node",
  target: "node22",
  minify,
  logLevel: "info",
};

const cli = await build({
  ...common,
  entryPoints: { main: "src/cli.ts" },
  outdir: OUT_DIR,
  splitting: true,
  outExtension: { ".js": ".mjs" },
  chunkNames: "chunk-[hash]",
  sourcemap: true,
  metafile: true,

  external: externalSdks,

  mainFields: ["module", "main"],
  conditions: ["import", "node"],

  // Each file of the CLI is a module of its own; its CommonJS dependencies call require and read __filename and __dirname.
  banner: {
    js: [
      "import { createRequire as __banner_createRequire } from 'module';",
      "const require = __banner_createRequire(import.meta.url);",
      "import { fileURLToPath as __banner_fileURLToPath } from 'url';",
      "import { dirname as __banner_dirname } from 'path';",
      "const __filename = __banner_fileURLToPath(import.meta.url);",
      "const __dirname = __banner_dirname(__filename);",
    ].join("\n"),
  },

  plugins: [inlineBuildTimeConstants],
});

const launcher = await build({
  ...common,
  entryPoints: ["src/launcher.ts"],
  outfile: LAUNCHER,
  banner: { js: "#!/usr/bin/env node" },
});

if (cli.errors.length > 0 || launcher.errors.length > 0) {
  process.exit(1);
}

// The files this build wrote (a file of an earlier build that is left in dist/bundle/ is not counted; `npm run clean` removes it).
const files = Object.keys(cli.metafile.outputs).filter((path) => path.endsWith(".mjs"));
const size = files.reduce((total, path) => total + statSync(path).size, 0);
console.log(`\n✓ ${LAUNCHER}  ${(statSync(LAUNCHER).size / 1024).toFixed(1)} KB`);
console.log(`✓ ${OUT_DIR}/  ${files.length} files, ${(size / 1024).toFixed(1)} KB (${(size / 1024 / 1024).toFixed(2)} MB)`);
