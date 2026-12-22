/**
 * 置き換えの前後の診断の一致を判定する関数（診断の一致の判定は、この 1 か所に置く）。
 *
 * 判定の規則:
 * - 返り値の入力: 診断の (code, path, message, severity) の多重集合が一致する。順序は比べない。
 *   あわせて valid・error_count・warning_count と、flag を立てた項目の内容の sha が一致する。
 * - 例外の入力: 例外の区分（クラス名）が一致する。構造の失敗は、zod の path と違反の位置が
 *   祖先か子孫の関係にあることで判定し、文言は比べない。
 * - 旧版が構造の失敗とした値を validateContract に直接渡した結果: valid が false で、error は全て構造の失敗の
 *   rule の診断であり、その位置が旧版の構造の失敗の位置と祖先か子孫の関係にある（compareStructureDiagnostics）。
 * - 差を許す項目は allowed-differences.json に、入力ごとに期待値を書く。規則で包括して許さない。
 */

export interface Diag {
  code: string;
  path: string;
  message: string;
  severity?: string;
}

export interface Expected {
  kind: "return" | "throw";
  /** 例外の区分（クラス名）。kind が throw の場合。 */
  name?: string;
  /** 例外の文言。構造の失敗の位置の抽出だけに使い、文言そのものは比べない。 */
  message?: string;
  /** 返り値の内容の sha。compareSha が true の項目だけ比べる。 */
  sha?: string;
  diagnostics: Diag[];
  valid?: boolean;
  error_count?: number;
  warning_count?: number;
  /** resolveRefs の段階の結果（kind・name・sha）。 */
  resolveRefs?: { kind: "return" | "throw"; name?: string; sha?: string };
}

export type Observed = Expected;

export interface CompareResult {
  ok: boolean;
  reasons: string[];
}

export interface AllowedDifference {
  /** 差を許す規則の ID（設計の 5 章の D-1 から D-16、または依存先の仕様の該当箇所）。 */
  rule: string;
  /** 項目の ID（baseline の id、redo の id、negctl の id）。 */
  input: string;
  /** 期待する新しい結果。baseline の期待値のうち、指定した項目を置き換える。 */
  expect: Partial<Expected>;
  reason: string;
}

const key = (d: Diag): string =>
  JSON.stringify([d.code, d.path, d.message, d.severity]);

export function diffDiagnostics(
  expected: Diag[],
  actual: Diag[],
): { missing: Diag[]; extra: Diag[] } {
  const remaining = new Map<string, Diag[]>();
  for (const d of actual) {
    const list = remaining.get(key(d)) ?? [];
    list.push(d);
    remaining.set(key(d), list);
  }
  const missing: Diag[] = [];
  for (const d of expected) {
    const list = remaining.get(key(d));
    if (list && list.length > 0) {
      list.pop();
    } else {
      missing.push(d);
    }
  }
  const extra = [...remaining.values()].flat();
  return { missing, extra };
}

/** a が b の部分の多重集合であること（redo の部分の関数の診断が、文書の診断に含まれる確認）。 */
export function isSubMultiset(part: Diag[], whole: Diag[]): boolean {
  return diffDiagnostics(part, whole).missing.length === 0;
}

/** 構造の失敗の文言から、違反の位置の一覧を取り出す。形式は "  <path>: <message>"。 */
export function structurePositions(message: string | undefined): string[] | null {
  if (!message || !message.includes("Schema validation failed:")) return null;
  const body = message.split("Schema validation failed:\n")[1] ?? "";
  const positions: string[] = [];
  for (const line of body.split("\n")) {
    const m = /^ {2}(\S+?): /.exec(line);
    if (m) positions.push(m[1]);
  }
  return positions;
}

/** "a.b.c"・"/a/b/c"・"(root)" を、"." で区切った位置に揃える。 */
function dotted(position: string): string {
  if (position === "(root)" || position === "" || position === "/") return "";
  if (position.startsWith("/")) {
    return position
      .slice(1)
      .split("/")
      .map((s) => s.replace(/~1/g, "/").replace(/~0/g, "~"))
      .join(".");
  }
  return position;
}

/** 位置が同じか、祖先か、子孫の関係にあること（D-1）。 */
export function relatedPosition(a: string, b: string): boolean {
  const x = dotted(a);
  const y = dotted(b);
  if (x === y || x === "" || y === "") return true;
  return y.startsWith(`${x}.`) || x.startsWith(`${y}.`);
}

/** 期待の構造の失敗の位置 `expected` と実際の位置 `actual` が、互いに祖先か子孫の位置を持たない理由（D-1）。 */
function positionReasons(expected: string[], actual: string[]): string[] {
  const reasons: string[] = [];
  for (const p of expected) {
    if (!actual.some((q) => relatedPosition(p, q))) {
      reasons.push(`構造の失敗の位置 ${p} に、祖先か子孫の位置が無い（実際: ${actual.join(", ")}）`);
    }
  }
  for (const q of actual) {
    if (!expected.some((p) => relatedPosition(p, q))) {
      reasons.push(`実際の構造の失敗の位置 ${q} に、対応する期待の位置が無い`);
    }
  }
  return reasons;
}

/**
 * 旧版が構造の失敗（例外の文言 `expectedMessage`）とした値を validateContract に直接渡した結果 `actual` が、同じ区分・位置であること。
 * 区分: valid が false で、error は全て構造の失敗の rule `structureRule` の診断である。位置: 診断の位置と旧版の構造の失敗の位置が、
 * 互いに祖先か子孫の関係にある（D-1）。文言は比べない。
 */
export function compareStructureDiagnostics(
  expectedMessage: string | undefined,
  actual: Pick<Observed, "diagnostics" | "valid">,
  structureRule: string,
): CompareResult {
  const expected = structurePositions(expectedMessage);
  if (!expected) return { ok: false, reasons: ["期待の例外が構造の失敗ではない"] };
  const reasons: string[] = [];
  if (actual.valid !== false) reasons.push(`valid: 期待 false、実際 ${String(actual.valid)}`);
  const errors = actual.diagnostics.filter((d) => d.severity === "error");
  for (const d of errors.filter((e) => e.code !== structureRule)) reasons.push(`構造の失敗の rule でない error: ${key(d)}`);
  reasons.push(...positionReasons(expected, errors.map((d) => d.path)));
  return { ok: reasons.length === 0, reasons };
}

export function compareObserved(
  expected: Expected,
  actual: Observed,
  options: { compareSha?: boolean } = {},
): CompareResult {
  const reasons: string[] = [];

  if (expected.kind !== actual.kind) {
    reasons.push(`kind: 期待 ${expected.kind}、実際 ${actual.kind}`);
    return { ok: false, reasons };
  }

  if (expected.kind === "throw") {
    if (expected.name !== actual.name) {
      reasons.push(`例外の区分: 期待 ${expected.name}、実際 ${actual.name}`);
    }
    const ep = structurePositions(expected.message);
    if (ep) {
      const ap = structurePositions(actual.message);
      if (!ap) {
        reasons.push("構造の失敗の位置が実際の例外から取り出せない");
      } else {
        reasons.push(...positionReasons(ep, ap));
      }
    }
    return { ok: reasons.length === 0, reasons };
  }

  const { missing, extra } = diffDiagnostics(expected.diagnostics, actual.diagnostics);
  for (const d of missing) reasons.push(`診断が不足: ${key(d)}`);
  for (const d of extra) reasons.push(`診断が余分: ${key(d)}`);
  for (const f of ["valid", "error_count", "warning_count"] as const) {
    if (expected[f] !== undefined && expected[f] !== actual[f]) {
      reasons.push(`${f}: 期待 ${String(expected[f])}、実際 ${String(actual[f])}`);
    }
  }
  if (options.compareSha && expected.sha !== actual.sha) {
    reasons.push(`内容の sha: 期待 ${expected.sha}、実際 ${actual.sha}`);
  }
  if (expected.resolveRefs) {
    const a = actual.resolveRefs;
    const e = expected.resolveRefs;
    if (!a) {
      reasons.push("resolveRefs の段階の結果が無い");
    } else {
      if (e.kind !== a.kind) reasons.push(`resolveRefs の kind: 期待 ${e.kind}、実際 ${a.kind}`);
      if (e.name !== a.name) reasons.push(`resolveRefs の例外の区分: 期待 ${e.name}、実際 ${a.name}`);
      if (options.compareSha && e.sha !== a.sha) {
        reasons.push(`resolveRefs の sha: 期待 ${e.sha}、実際 ${a.sha}`);
      }
    }
  }
  return { ok: reasons.length === 0, reasons };
}
