/**
 * TypeScript の生成物の一致の試験の基準を記録する道具。
 *
 * ROOT の実装（src。依存の node_modules を持つ）で項目を実行し、OUT/baseline.json に保存する。項目の入力のファイルは、
 * この道具を置いたリポジトリのものを使う。出力を test/parity/typescript/baseline.json に置く。
 *
 * 使い方（box の中）: ROOT=<移行前の実装の根> OUT=<出力先> npx tsx test/parity/typescript/record.mts
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { items, observe, type TypeScriptEntry } from "./items.js";

const REPO = join(dirname(fileURLToPath(import.meta.url)), "../../..");
const ROOT = process.env.ROOT!;
const OUT = process.env.OUT!;

const source = await import(`${ROOT}/src/contract-source.ts`);
const normalizer = await import(`${ROOT}/src/normalizer.ts`);
const typescript = await import(`${ROOT}/src/generators/typescript.ts`);
const entry: TypeScriptEntry = {
  readContractSource: source.readContractSource,
  resolveRefs: source.resolveRefs,
  normalizeContract: normalizer.normalizeContract,
  generateTypeScript: typescript.generateTypeScript,
};

const recorded: Record<string, unknown> = {};
for (const item of items(REPO)) recorded[item.id] = { ...item, observed: await observe(entry, REPO, item) };
mkdirSync(OUT, { recursive: true });
writeFileSync(join(OUT, "baseline.json"), JSON.stringify(recorded, null, 2) + "\n");
console.log(`${Object.keys(recorded).length} 項目を記録`);
