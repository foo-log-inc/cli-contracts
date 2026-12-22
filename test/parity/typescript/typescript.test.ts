/**
 * TypeScript の生成物の一致の試験。移行前の実装（types.ts を手書きの写像で生成していた版）の出力を記録した基準
 * （baseline.json。記録の道具は record.mts）と、現在の実装の出力を比べる。
 *
 * - 生成した全てのファイルの内容の sha256 が一致し、types.ts の全文がバイト単位で一致する。
 * - 生成が失敗する項目は、誤りの文言が一致する。
 * 項目は items.ts（入力の契約のファイルと option の組）。
 */
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { readContractSource, resolveRefs } from "../../../src/contract-source.js";
import { generateTypeScript } from "../../../src/generators/typescript.js";
import { normalizeContract } from "../../../src/normalizer.js";
import { items, observe, type Item, type Observed, type TypeScriptEntry } from "./items.js";

const REPO = resolve(import.meta.dirname, "../../..");
const baseline: Record<string, Item & { observed: Observed }> = JSON.parse(readFileSync(join(import.meta.dirname, "baseline.json"), "utf8"));
const entry: TypeScriptEntry = {
  readContractSource,
  resolveRefs: resolveRefs as TypeScriptEntry["resolveRefs"],
  normalizeContract: normalizeContract as TypeScriptEntry["normalizeContract"],
  generateTypeScript: generateTypeScript as TypeScriptEntry["generateTypeScript"],
};

describe("TypeScript の生成物の基準の構成", () => {
  it("基準の項目は、現在の項目の一覧と一致する", () => {
    expect(Object.keys(baseline)).toEqual(items(REPO).map((item) => item.id));
  });

  it("基準は、型の全種類の fixture と生成の誤りの fixture を含む", () => {
    const generated = Object.values(baseline).filter((b) => b.observed.stage === "generate");
    const types = generated.flatMap((b) => ("types" in b.observed ? [b.observed.types] : []));
    const errors = generated.flatMap((b) => ("error" in b.observed ? [b.observed.error] : []));
    // 名前に / を含む property、items という名前の property、引用が要る名前、Unicode の名前。
    for (const text of ['"a/b"?: boolean', "items?: number[]", '"my-prop"?: { x?: boolean }', '"名前"?: string', "export type Café = string;"]) {
      expect(types.some((t) => t.includes(text)), text).toBe(true);
    }
    expect(errors.length).toBeGreaterThan(0);
  });
});

describe("TypeScript の生成物と誤りの文言のバイト一致", () => {
  for (const item of items(REPO)) {
    it(item.id, async () => {
      const expected = baseline[item.id]!.observed;
      const actual = await observe(entry, REPO, item);
      if ("types" in expected && "types" in actual) {
        expect(Buffer.from(actual.types).equals(Buffer.from(expected.types)), "types.ts").toBe(true);
      }
      expect(actual).toEqual(expected);
    });
  }
});
