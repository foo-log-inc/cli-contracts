/**
 * 診断の一致の試験。
 *
 * 問い: 置き換えの前後で、同じ入力に同じ診断の多重集合が出るか。
 * 基準: b518b19 の実装の出力（baseline/・redo/）。比較は公開の入口（entry.ts）だけを通す。
 * 判定: compare.ts。差を許す項目は allowed-differences.json に、入力ごとに期待値を書く。
 */
import { readFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { parse as parseYaml } from "yaml";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  compareObserved,
  compareStructureDiagnostics,
  diffDiagnostics,
  structurePositions,
  type AllowedDifference,
  type Expected,
} from "./compare.js";
import { entry } from "./entry.js";
import { loadItems, PARITY_DIR, type Item } from "./items.js";
import { runSpec } from "./run.js";

const EXPECTED_COUNTS = { baseline: 201, negctl: 5, redo: 40 } as const;

const RULE_IDS = new Set([
  "ssot-contracts@0.21.24/docs/config.md#L42",
  "D-1", "D-2", "D-3", "D-4", "D-5", "D-6", "D-7", "D-8",
  "D-9", "D-10", "D-11", "D-12", "D-13", "D-14", "D-16",
]);

const items = loadItems();
const allowed: AllowedDifference[] = JSON.parse(
  readFileSync(join(PARITY_DIR, "allowed-differences.json"), "utf-8"),
);

let tmp: string;
beforeAll(() => {
  tmp = mkdtempSync(join(tmpdir(), "parity-"));
});
afterAll(() => {
  rmSync(tmp, { recursive: true, force: true });
});

async function observe(item: Item) {
  const { spec, options } = item.build(tmp);
  return runSpec(entry, spec, options);
}

function effectiveExpected(item: Item): Expected {
  const entries = allowed.filter((a) => a.input === item.id);
  if (entries.length > 1) throw new Error(`差を許す項目が重複している: ${item.id}`);
  return entries.length === 1 ? { ...item.expected, ...entries[0].expect } : item.expected;
}

describe("基準の項目の構成", () => {
  it("項目の数が基準と一致する（201 + negctl 5 + redo 40 = 246）", () => {
    const counts = { baseline: 0, negctl: 0, redo: 0 };
    for (const i of items) counts[i.group]++;
    expect(counts).toEqual(EXPECTED_COUNTS);
    expect(items.length).toBe(246);
    expect(new Set(items.map((i) => i.id)).size).toBe(items.length);
  });

  it("差を許す項目は、実在する項目と設計の規則の ID を参照する", () => {
    const ids = new Set(items.map((i) => i.id));
    for (const a of allowed) {
      expect(RULE_IDS.has(a.rule), `未知の規則: ${a.rule}`).toBe(true);
      expect(ids.has(a.input), `実在しない項目: ${a.input}`).toBe(true);
      expect(a.reason.length).toBeGreaterThan(0);
    }
  });

  it("redo: 部分の関数の診断が、文書の診断に含まれる（含まれない差の記録と一致する）", () => {
    for (const i of items.filter((x) => x.group === "redo")) {
      const part = i.containment?.partialDiagnostics as Expected["diagnostics"] | undefined;
      if (!part) continue;
      const { missing } = diffDiagnostics(part, i.expected.diagnostics);
      expect(missing, i.id).toEqual(i.containment?.notContained);
      expect(missing, `${i.id}: README に差として記録していない不一致`).toEqual([]);
    }
  });
});

describe("診断の一致（置き換えの前後）", () => {
  for (const item of items) {
    it(`${item.group}: ${item.id}`, async () => {
      const actual = await observe(item);
      const result = compareObserved(effectiveExpected(item), actual, {
        compareSha: item.compareSha,
      });
      expect(result.reasons, `${item.id}\n${result.reasons.join("\n")}`).toEqual([]);
    }, 60_000);
  }
});

describe("構造の失敗の値を validateContract に直接渡す（旧版の構造の失敗と同じ区分・位置）", () => {
  // 旧版が構造の失敗（Schema validation failed）とした基準の項目の文書を、構文解析を経ずに validateContract に渡す。
  const structural = items.filter((i) => i.group === "baseline" && i.expected.kind === "throw" && structurePositions(i.expected.message) !== null);

  async function observeValue(item: Item) {
    const { spec } = item.build(tmp);
    if (spec.run !== "parseString" && spec.run !== "parseFile") throw new Error(`${item.id}: 文書の入力ではない（${spec.run}）`);
    const text = spec.run === "parseString" ? spec.content : readFileSync(spec.path, "utf-8");
    const basePath = spec.run === "parseString" ? spec.basePath : dirname(spec.path);
    return runSpec(entry, { run: "validate", doc: parseYaml(text), basePath });
  }

  it("対象の項目は 9 件（parseContractString 7 件・validateFile 2 件）", () => {
    expect(structural.map((i) => i.fn).sort()).toEqual([...Array(7).fill("parseContractString"), ...Array(2).fill("validateFile")]);
  });

  for (const item of structural) {
    it(item.id, async () => {
      const result = compareStructureDiagnostics(item.expected.message, await observeValue(item), "schema-error");
      expect(result.reasons, `${item.id}\n${result.reasons.join("\n")}`).toEqual([]);
    }, 60_000);
  }

  it("負の対照: valid が true の結果・位置が祖先でも子孫でもない期待・別の rule の error は失敗する", async () => {
    const item = structural.find((i) => i.id === "validateFile__test-fixtures-structurally-invalid-contract-yaml")!;
    const actual = await observeValue(item);
    expect(compareStructureDiagnostics(item.expected.message, actual, "schema-error").ok).toBe(true);
    expect(compareStructureDiagnostics(item.expected.message, { ...actual, valid: true }, "schema-error").ok).toBe(false);
    const unrelated = item.expected.message!.replace(/^( {2})(\S+?): /m, "$1unrelated.position: ");
    expect(compareStructureDiagnostics(unrelated, actual, "schema-error").ok).toBe(false);
    expect(compareStructureDiagnostics(item.expected.message, actual, "other-rule").ok).toBe(false);
  });
});

describe("負の対照（期待値を 1 件書き換えた比較が失敗する）", () => {
  // 対照は基準そのものの期待値と比べるため、差を許す項目の無い項目を選ぶ。
  const withDiagnostics = items.find(
    (i) => i.group === "baseline" && i.expected.diagnostics.length >= 2 && !allowed.some((a) => a.input === i.id),
  )!;
  const throwing = items.find((i) => i.group === "baseline" && i.expected.kind === "throw" && i.expected.message?.includes("Schema validation failed"))!;
  const redoSha = items.find((i) => i.group === "redo" && i.compareSha && i.expected.kind === "return")!;

  it("書き換えない期待値は成功する（対照の前提）", async () => {
    const actual = await observe(withDiagnostics);
    expect(compareObserved(withDiagnostics.expected, actual).ok).toBe(true);
  });

  it("診断の path を 1 件書き換えると失敗する", async () => {
    const actual = await observe(withDiagnostics);
    const mutated: Expected = {
      ...withDiagnostics.expected,
      diagnostics: withDiagnostics.expected.diagnostics.map((d, idx) =>
        idx === 0 ? { ...d, path: `${d.path}/x` } : d,
      ),
    };
    expect(compareObserved(mutated, actual).ok).toBe(false);
  });

  it("診断の code・message・severity を書き換えると失敗する", async () => {
    const actual = await observe(withDiagnostics);
    const [first, ...rest] = withDiagnostics.expected.diagnostics;
    for (const changed of [
      { ...first, code: `${first.code}-x` },
      { ...first, message: `${first.message}.` },
      { ...first, severity: first.severity === "error" ? "warning" : "error" },
    ]) {
      expect(
        compareObserved({ ...withDiagnostics.expected, diagnostics: [changed, ...rest] }, actual).ok,
      ).toBe(false);
    }
  });

  it("診断を 1 件落とす・1 件足すと失敗する", async () => {
    const actual = await observe(withDiagnostics);
    const [first, ...rest] = withDiagnostics.expected.diagnostics;
    expect(compareObserved({ ...withDiagnostics.expected, diagnostics: rest }, actual).ok).toBe(false);
    expect(
      compareObserved({ ...withDiagnostics.expected, diagnostics: [first, first, ...rest] }, actual).ok,
    ).toBe(false);
  });

  it("診断の順序だけが異なる場合は成功する（順序は比べない）", async () => {
    const actual = await observe(withDiagnostics);
    const reversed: Expected = {
      ...withDiagnostics.expected,
      diagnostics: [...withDiagnostics.expected.diagnostics].reverse(),
    };
    expect(compareObserved(reversed, actual).ok).toBe(true);
  });

  it("例外の区分を書き換えると失敗する", async () => {
    const actual = await observe(throwing);
    expect(compareObserved(throwing.expected, actual).ok).toBe(true);
    expect(compareObserved({ ...throwing.expected, name: "OtherError" }, actual).ok).toBe(false);
  });

  it("構造の失敗の位置が祖先でも子孫でもない場合は失敗する", async () => {
    const actual = await observe(throwing);
    const mutated = {
      ...throwing.expected,
      message: throwing.expected.message!.replace(/^( {2})(\S+?): /m, "$1unrelated.position: "),
    };
    expect(compareObserved(mutated, actual).ok).toBe(false);
  });

  it("結果の種別（返り値・例外）を書き換えると失敗する", async () => {
    const actual = await observe(withDiagnostics);
    expect(compareObserved({ ...withDiagnostics.expected, kind: "throw", name: "ParseError" }, actual).ok).toBe(false);
  });

  it("内容の sha を比べる項目で、sha を書き換えると失敗する", async () => {
    const actual = await observe(redoSha);
    expect(compareObserved(redoSha.expected, actual, { compareSha: true }).ok).toBe(true);
    expect(
      compareObserved({ ...redoSha.expected, sha: "0000000000000000" }, actual, { compareSha: true }).ok,
    ).toBe(false);
  });
});
