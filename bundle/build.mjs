import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, resolve } from "node:path";
import { createHash } from "node:crypto";

// 内部の遅延読込は esbuild が解決済み。残る import() は式の形を問わず
// ESM に委譲する。文字列やコメントには触れず、列と source map を保つ。
function delegateImports(source, ts) {
  const file = ts.createSourceFile("bundle.js", source, ts.ScriptTarget.Latest, false, ts.ScriptKind.JS);
  const chunks = [];
  let offset = 0;
  function visit(node) {
    if (node.kind === ts.SyntaxKind.ImportKeyword) {
      chunks.push(source.slice(offset, node.getStart(file)), "loadES");
      offset = node.end;
    }
    ts.forEachChild(node, visit);
  }
  visit(file);
  chunks.push(source.slice(offset));
  return chunks.join("");
}

const prefix = [
  "#!/usr/bin/env node",
  'import { createRequire } from "node:module";',
  'import { dirname } from "node:path";',
  'import { fileURLToPath } from "node:url";',
  "const filename = fileURLToPath(import.meta.url);",
  "await ",
].join("\n");
const open = '(async function main(require, __filename, __dirname, __cliMeta, loadES, __cliCommand) {\n"use strict";';
const close = "\nawait __cliEntry.completion;\n})";
const invoke = "(createRequire(import.meta.url), filename, dirname(filename), import.meta, (s, opts) => import(s, opts));";

/**
 * build と ts は利用側の esbuild.build と TypeScript。entry は完了までの
 * Promise を completion として export する。単独の ESM と bin で本体は一つ。
 */
export async function buildCli({ build, ts, bin, ...options }) {
  const { outfile } = options;
  if (resolve(dirname(outfile)) !== resolve(dirname(bin))) throw new Error("bin と bundle の出力先を揃えてください");
  const result = await build({
    ...options,
    bundle: true,
    write: false,
    platform: "node",
    format: "iife",
    globalName: "__cliEntry",
    define: { ...options.define, "import.meta": "__cliMeta" },
    banner: { js: prefix + open },
    footer: { js: close + invoke },
  });
  const output = result.outputFiles.find(file => file.path === resolve(outfile));
  const text = output.text;
  const end = text.lastIndexOf(close + invoke);
  if (!text.startsWith(prefix + open) || end < 0) throw new Error("bundle の起動部分が見つかりません");
  const program = delegateImports(text.slice(prefix.length, end + close.length), ts);
  const bundle = prefix + program + text.slice(end + close.length);
  const start = Buffer.byteLength(prefix);
  const range = {
    start, end: start + Buffer.byteLength(program),
    lineOffset: prefix.split("\n").length - 1, columnOffset: prefix.length - prefix.lastIndexOf("\n") - 1,
  };
  const digest = createHash("sha256").update(bundle).digest("hex");
  const source = readFileSync(new URL("./bin.mjs", import.meta.url), "utf8");
  const args = [basename(outfile), range, digest].map(value => JSON.stringify(value)).join(", ");
  mkdirSync(dirname(outfile), { recursive: true });
  for (const file of result.outputFiles) writeFileSync(file.path, file === output ? bundle : file.contents);
  writeFileSync(bin, "#!/usr/bin/env node\n" + source + "\nawait launch(" + args + ");\n", { mode: 0o755 });
  return result;
}
