#!/usr/bin/env node
// 各言語の CLI で使う契約の検査と、引数解析ライブラリへの登録を生成する。
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { tsImport } from "tsx/esm/api";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const mode = process.argv[2];
if (mode !== "generate" && mode !== "check") {
  console.error("usage: node scripts/bc.mjs generate|check");
  process.exit(2);
}

const { withGeneratedMark } = await tsImport("../src/generation-mark.ts", import.meta.url);

const targets = [
  ["go-typed-native", "go/cli_contracts_runtime/cliprogram/cli_program.go", "go/cli_contracts_runtime/cliparser/cli_parser.go"],
  ["rust-typed-native", "rust/cli_contracts_runtime/src/cli_program.rs", "rust/cli_contracts_runtime/src/cli_parser.rs", "crate::parser"],
  ["python-native", "python/cli_contracts_runtime/cli_program.py", "python/cli_contracts_runtime/cli_parser.py", "cli_contracts_runtime.parser"],
  ["php-native", "php/src/CliProgram.php", "php/src/CliParser.php", "CliContracts\\Runtime\\Parser"],
];

// TypeScript は宣言を直接実行する。引数解析は各 program の Leaf に束縛する。
// map の結果を使わない登録では、戻り値の配列を割り当てない。
function directSource(source) {
  const direct = source
    .replace(/^import .* from "behavior-contracts";/m, "type Int = number;")
    .replace(/@behavior\s+/g, "");
  if (!direct.includes("export class CliParser")) return direct;
  return direct
    .replace(/^  ((short|long): string|numeric: boolean);\n/gm, "")
    .replace(/export interface Registered \{[^}]+\}/, "")
    .replaceAll(": Registered {", ": void {")
    .replace("export class Parser", "export interface Parser")
    .replace(/@leaf static (.+?) \{ throw new Error\(.+?\); \}/g, "$1;")
    .replace("export class CliParser {", "export function bindParser(Parser: Parser) {\n  return class CliParser {")
    .replace(/\): Registered\[\] \{\n    return (\w+)\.map\(/g, "): void {\n    $1.forEach(")
    .trimEnd() + ";\n}\n";
}

const bin = resolve(root, "node_modules/behavior-contracts/dist/cli.js");

/** generate では書き、check では commit 済みの内容と照合する。 */
function emit(path, text) {
  if (mode === "generate") writeFileSync(path, text);
  else if (readFileSync(path, "utf8") !== text) {
    console.error(path + " が生成結果と一致しません");
    process.exitCode = 1;
  }
}

for (const [name, behavior] of [["program", "CliProgram"], ["parser", "CliParser"]]) {
  const from = "src/behaviors/cli-" + name + ".ts";
  const source = "// Source: " + from + " (scripts/bc.mjs)\n" + directSource(readFileSync(resolve(root, from), "utf8"));
  emit(resolve(root, "src/bc/cli-" + name + ".ts"), withGeneratedMark("cli-" + name + ".ts", source));
  for (const [lang, program, parser, transport] of targets) {
    const out = name === "program" ? program : parser;
    const args = name === "parser" && transport ? ["--leaf-transport-import", transport] : [];
    const input = ["--from", from, "--behavior", behavior, "--lang", lang, ...args];
    // behavior-contracts の Rust の出力には生成の印の行が無いので、出力を受けてから頭に付ける。
    const marked = lang === "rust-typed-native";
    const result = spawnSync(process.execPath,
      [bin, ...(marked ? ["generate", ...input] : [mode, ...input, "--out", out])],
      { cwd: root, stdio: ["inherit", marked ? "pipe" : "inherit", "inherit"], encoding: "utf8", maxBuffer: 16 * 1024 * 1024 });
    if (result.status !== 0) process.exitCode = 1;
    else if (marked) emit(resolve(root, out), withGeneratedMark(out, result.stdout));
  }
}
