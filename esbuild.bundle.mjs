#!/usr/bin/env node
/**
 * Single-file bundle builder for cli-contracts CLI.
 *
 * Produces dist/cli-contracts.bundle.mjs — a self-contained CLI that only
 * requires Node.js 22.5+ and (optionally) the LLM SDK packages that are kept
 * external: @anthropic-ai/claude-agent-sdk, @google/adk, @openai/agents,
 * @google/genai, agent-contracts-runtime.
 *
 * Usage:
 *   node esbuild.bundle.mjs            # normal bundle
 *   node esbuild.bundle.mjs --minify   # minified bundle
 */

import { build } from "esbuild";
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { sep } from "node:path";

const pkg = JSON.parse(readFileSync("package.json", "utf8"));
const minify = process.argv.includes("--minify");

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

const resolveRuntimeDynamicImports = {
  name: "resolve-runtime-dynamic-imports",
  setup(_build) {},
};

/**
 * Plugin: inline build-time constants.
 *
 * - src/index.ts: replaces createRequire + package.json read with a constant.
 * - src/cli.ts: strips the source shebang (banner provides it).
 * - src/generators/typescript.ts: inlines the policy-leaf.ts,
 *   program-runtime.ts and src/bc/ content so the generate command works without the
 *   source tree on disk.
 */
const inlineBuildTimeConstants = {
  name: "inline-build-time-constants",
  setup(build) {
    build.onLoad({ filter: /src[\\/]index\.ts$/ }, async (args) => {
      let contents = readFileSync(args.path, "utf8");

      contents = contents.replace(
        /import { createRequire } from "node:module";\n\nconst require = createRequire\(import\.meta\.url\);\nconst pkg = require\("\.\.\/package\.json"\) as \{ version: string \};\n\nexport const VERSION: string = pkg\.version;/,
        `export const VERSION: string = ${JSON.stringify(pkg.version)};`,
      );

      return { contents, loader: "ts" };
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
    // The files contractSources() reads (src/contract-source.ts): the Contracts, the bindings, the Schemas and the Renderer Contracts with their templates.
    const contractSources = Object.fromEntries(
      ["contracts", "schemas", "renderers"].flatMap((dir) =>
        readdirSync(dir, { recursive: true, encoding: "utf-8" })
          .map((path) => path.split(sep).join("/"))
          .filter((path) => statSync(`${dir}/${path}`).isFile())
          .sort()
          .map((path) => [`${dir}/${path}`, readFileSync(`${dir}/${path}`, "utf8")]),
      ),
    );
    build.onLoad({ filter: /src[\\/]contract-source\.ts$/ }, async (args) => {
      let contents = readFileSync(args.path, "utf8");

      const replaced = contents.replace(
        /\/\/ <contract-sources>[^\n]*\n[\s\S]*?\/\/ <\/contract-sources>/,
        // A function, so that a `$` in the files is not read as a replacement pattern.
        () => `function contractSources(): Record<string, string> {\n  return ${JSON.stringify(contractSources)};\n}`,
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

const result = await build({
  entryPoints: ["src/cli.ts"],
  bundle: true,
  format: "esm",
  platform: "node",
  target: "node22",
  outfile: "dist/cli-contracts.bundle.mjs",
  minify,
  sourcemap: true,

  external: externalSdks,

  mainFields: ["module", "main"],
  conditions: ["import", "node"],

  banner: {
    js: [
      "#!/usr/bin/env node",
      "import { createRequire as __banner_createRequire } from 'module';",
      "const require = __banner_createRequire(import.meta.url);",
      "import { fileURLToPath as __banner_fileURLToPath } from 'url';",
      "import { dirname as __banner_dirname } from 'path';",
      "const __filename = __banner_fileURLToPath(import.meta.url);",
      "const __dirname = __banner_dirname(__filename);",
    ].join("\n"),
  },

  plugins: [resolveRuntimeDynamicImports, inlineBuildTimeConstants],

  logLevel: "info",
});

if (result.errors.length > 0) {
  process.exit(1);
}

// The command of the package (bin): it starts the bundle with the compile cache of Node.js, so that V8 compiles the
// bundle once and reuses the code while the bundle is unchanged (module.enableCompileCache; the directory is that of
// NODE_COMPILE_CACHE, else one below the temporary directory of the OS; NODE_DISABLE_COMPILE_CACHE turns it off).
// The bundle is one module, which is compiled before any of its code runs, so the cache is enabled before it is imported.
writeFileSync(
  "dist/cli-contracts.mjs",
  ["#!/usr/bin/env node", 'import { enableCompileCache } from "node:module";', "enableCompileCache();", 'await import("./cli-contracts.bundle.mjs");', ""].join("\n"),
  { mode: 0o755 },
);

const stat = statSync("dist/cli-contracts.bundle.mjs");
const sizeKB = (stat.size / 1024).toFixed(1);
const sizeMB = (stat.size / 1024 / 1024).toFixed(2);
console.log(`\n✓ dist/cli-contracts.bundle.mjs  ${sizeKB} KB (${sizeMB} MB)`);
