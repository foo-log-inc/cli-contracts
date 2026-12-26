#!/usr/bin/env node
/**
 * Build the standalone CLI and shared ESM library entries.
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
import ts from "typescript";
import { buildCli } from "./bundle/build.mjs";
import { readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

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

/**
 * Plugin: inline build-time constants.
 *
 * - src/package-info.ts: replaces createRequire + package.json read with a constant.
 * - src/cli.ts: strips the source shebang (banner provides it).
 * - src/generators/typescript.ts: inlines the cli-argv.ts, policy-leaf.ts,
 *   program-parser.ts, program-runtime.ts and src/bc/ content so the generate command works without the
 *   source tree on disk.
 */
const inlineBuildTimeConstants = {
  name: "inline-build-time-constants",
  setup(build) {
    build.onLoad({ filter: /src[\\/]package-info\.ts$/ }, () => ({
      contents: `export const VERSION = ${JSON.stringify(pkg.version)};`,
    }));

    // 自己生成した CLI と生成器が共有する同一の Behavior を一度だけ含める。
    build.onResolve({ filter: /^\.\/bc\/cli-program\.js$/ }, args =>
      args.resolveDir.endsWith("/src/generated") ? { path: resolve("src/bc/cli-program.ts") } : undefined,
    );

    build.onLoad({ filter: /src[\\/]cli\.ts$/ }, async (args) => {
      let contents = readFileSync(args.path, "utf8");
      contents = contents.replace(/^#!.*\n/, "");
      const license = readFileSync("node_modules/commander/LICENSE", "utf8");
      return { contents: `/*! commander\n${license}*/\n${contents}`, loader: "ts" };
    });

    // The files runtimeSources() reads (src/generators/typescript.ts): the runtimes and src/bc/.
    const runtimeSources = Object.fromEntries(
      ["cli-argv.ts", "policy-leaf.ts", "program-parser.ts", "program-runtime.ts"]
        .concat(
          readdirSync("src/bc", { recursive: true, encoding: "utf-8" })
            .filter((path) => statSync(`src/bc/${path}`).isFile())
            .map((path) => `bc/${path.split(sep).join("/")}`),
        )
        .map((path) => [path, readFileSync(`src/${path}`, "utf8")]),
    );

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

const result = await buildCli({
  build, ts, bin: pkg.bin["cli-contracts"],
  entryPoints: ["src/cli.ts"],
  alias: { "ssot-contracts/check": fileURLToPath(new URL("./yaml.js", import.meta.resolve("ssot-contracts/check"))) },
  metafile: process.argv.includes("--metafile"),
  target: "node22",
  outfile: "dist/cli-contracts.bundle.mjs",
  minify,

  external: externalSdks,

  mainFields: ["module", "main"],
  conditions: ["import", "node"],

  plugins: [inlineBuildTimeConstants],

  logLevel: "info",
});

if (result.metafile) writeFileSync("dist/meta.json", JSON.stringify(result.metafile));
const stat = statSync("dist/cli-contracts.bundle.mjs");
const sizeKB = (stat.size / 1024).toFixed(1);
const sizeMB = (stat.size / 1024 / 1024).toFixed(2);
console.log(`\n✓ dist/cli-contracts.bundle.mjs  ${sizeKB} KB (${sizeMB} MB)`);

// 公開入口をまとめて生成し、入口間でクラスと関数の同一性を保つ。
rmSync("dist/chunks", { recursive: true, force: true });
await build({
  entryPoints: ["src/index.ts", "src/agent.ts", "src/policy.ts"],
  outdir: "dist",
  platform: "node",
  target: "node22",
  format: "esm",
  bundle: true,
  splitting: true,
  chunkNames: "chunks/[hash]",
  minify,
  keepNames: true,
  external: Object.keys(pkg.dependencies),
  plugins: [inlineBuildTimeConstants],
});

// 公開する CLI とライブラリに組み込んだ第三者コードのライセンスをまとめる。
const notices = ["commander", "ajv", "fast-deep-equal", "fast-uri", "json-schema-traverse"].map(
  name => name + "\n" + readFileSync(`node_modules/${name}/LICENSE`, "utf8"),
);
writeFileSync("dist/THIRD-PARTY-NOTICES.txt", notices.join("\n\n"));
