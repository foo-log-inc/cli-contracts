/**
 * 部分の関数を呼ぶ基準の項目（40 件）を、文書の入力に置き換えて記録し直す道具。
 *
 * 旧版（b518b19 の git archive）の公開の入口で文書を実行し、その出力を redo/<id>.json に保存する。
 *
 * 使い方（box の中。OLD_ROOT は git archive b518b19 を展開した場所で、node_modules を持つ）:
 *   OLD_ROOT=<展開先> OUT=<出力先> cd <展開先> && tsx <この worktree>/test/parity/redo/record.mts
 *
 * 出力先の JSON を test/parity/redo/ に置く。merge の 5 件の YAML は inputs/ に同時に出力する。
 */
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { runSpec, contentSha, type Entry, type Spec } from "../run.js";
import { diffDiagnostics, type Diag, type Expected } from "../compare.js";

const PARITY = join(dirname(fileURLToPath(import.meta.url)), "..");
const OLD = process.env.OLD_ROOT!;
const OUT = process.env.OUT!;
const REPO_REL = "baseline/inputs/repo";

process.chdir(OLD);
const P = await import(`${OLD}/src/parser.ts`);
const R = await import(`${OLD}/src/resolver/resolve.ts`);
const V = await import(`${OLD}/src/validator.ts`);
const RR = await import(`${OLD}/src/ref-resolver.ts`);
const entry: Entry = {
  parseContractFile: P.parseContractFile,
  parseContractString: P.parseContractString,
  resolveContractFile: R.resolveContractFile,
  resolveContractString: R.resolveContractString,
  parseConfigFile: P.parseConfigFile,
  parseConfigString: P.parseConfigString,
  validateContract: V.validateContract,
  resolveRefs: RR.resolveRefs,
};

type Json = Record<string, any>;
const baselineDir = join(PARITY, "baseline");
const baseline = new Map<string, Json>();
for (const f of readdirSync(baselineDir).filter((n) => n.endsWith(".json"))) {
  const j = JSON.parse(readFileSync(join(baselineDir, f), "utf-8"));
  baseline.set(j.id, j);
}
const PARTIAL_FNS = [
  "validateXAgent",
  "validateMemoryRef",
  "validateXAgentDeprecation",
  "validateEffectsConsistency",
  "mergeCliContract",
  "collectRefs",
  "validateRefs",
  "resolveRefs",
];

const toDiag = (d: any): Diag => ({
  code: d.rule,
  path: d.path,
  message: d.message,
  severity: d.severity,
});
const doc = (setId: string, cmdId: string, cmd: unknown) => ({
  cli_contracts: "0.1.0",
  info: { title: "T", version: "0.1.0" },
  command_sets: { [setId]: { commands: { [cmdId]: cmd } } },
});
const baseCmd = { summary: "C.", exits: { "0": { description: "OK." } } };
const remap = (diags: Diag[], from: string, to: string): Diag[] =>
  diags.map((d) => ({
    ...d,
    path: d.path === from || d.path.startsWith(`${from}/`) ? to + d.path.slice(from.length) : d.path,
  }));
const toExpected = (o: any): Expected => ({
  kind: o.kind,
  name: o.name,
  message: o.message,
  sha: o.sha,
  diagnostics: o.diagnostics,
  valid: o.valid,
  error_count: o.error_count,
  warning_count: o.warning_count,
  ...(o.resolveRefs ? { resolveRefs: o.resolveRefs } : {}),
});
const strip = <T extends object>(o: T): T =>
  JSON.parse(JSON.stringify(o)) as T; // undefined のキーを除く

mkdirSync(OUT, { recursive: true });
let count = 0;
const written: string[] = [];

function resolveSpecPaths(spec: any): Spec {
  const s = { ...spec };
  if (s.path) s.path = s.path.startsWith("redo/") ? join(OUT, s.path.slice("redo/".length)) : join(PARITY, s.path);
  if (s.basePath) s.basePath = join(PARITY, s.basePath);
  return s as Spec;
}

async function record(item: {
  id: string;
  of: string;
  fn: string;
  spec: any;
  runOptions?: { resolveRefs?: { basePath: string } };
  compareSha?: boolean;
  partial: { diagnostics?: Diag[]; pathMap?: { from: string; to: string }; result?: unknown };
  note: string;
}) {
  const runOptions = item.runOptions
    ? { resolveRefs: { basePath: join(PARITY, item.runOptions.resolveRefs!.basePath) } }
    : undefined;
  const observed = await runSpec(entry, resolveSpecPaths(item.spec), runOptions);
  // 文言に絶対パスが入る場合を除くため、例外の文言は区分の判定に使う文言だけを残す
  const expected = toExpected(observed);
  if (expected.message) expected.message = expected.message.split(OUT).join("<REDO>").split(OLD).join("<OLD>").split(PARITY).join("<PARITY>");

  const containment: Json = {};
  if (item.partial.diagnostics) {
    const { missing } = diffDiagnostics(item.partial.diagnostics, expected.diagnostics);
    containment.partialDiagnostics = item.partial.diagnostics;
    containment.notContained = missing;
  }
  if ("result" in item.partial && item.fn === "mergeCliContract") {
    const subset = (a: any, b: any): boolean =>
      a && typeof a === "object" && !Array.isArray(a)
        ? b && typeof b === "object" && Object.keys(a).every((k) => subset(a[k], b[k]))
        : JSON.stringify(a) === JSON.stringify(b);
    containment.mergeResultIsSubsetOfDocument =
      observed.kind === "return" ? subset(item.partial.result, (await readResolved(item.spec))) : false;
  }
  if (item.fn === "resolveRefs") {
    const b = baseline.get(item.of)!;
    containment.partialOutcome = b.outcome.kind === "throw" ? { kind: "throw", name: b.outcome.name } : { kind: "return", sha: b.outcome.result.sha };
    const rr = expected.resolveRefs;
    containment.sameAsPartial = !!rr && rr.kind === containment.partialOutcome.kind && (rr.kind === "throw" ? rr.name === containment.partialOutcome.name : rr.sha === containment.partialOutcome.sha);
  }
  const out = strip({
    id: item.id,
    of: item.of,
    fn: item.fn,
    group: "redo",
    note: item.note,
    spec: item.spec,
    ...(item.runOptions ? { runOptions: item.runOptions } : {}),
    compareSha: item.compareSha ?? false,
    pathMap: item.partial.pathMap,
    containment,
    expected,
  });
  writeFileSync(join(OUT, `${item.id}.json`), JSON.stringify(out, null, 2) + "\n");
  written.push(item.id);
  count++;
}

async function readResolved(spec: any): Promise<unknown> {
  return (await entry.resolveContractFile((resolveSpecPaths(spec) as { path: string }).path)).document;
}

// ── 1. 部分の検証関数 11 件（文書の command の位置へ置く） ──
const CMD_BASE = "/command_sets/s/commands/c";
for (const [id, b] of baseline) {
  if (!["validateXAgent", "validateMemoryRef", "validateXAgentDeprecation", "validateEffectsConsistency"].includes(b.fn)) continue;
  const args = b.input.args as any[];
  const fn: string = b.fn;
  let cmd: any;
  let basePath: string;
  if (fn === "validateXAgent") {
    cmd = { ...baseCmd, "x-agent": args[0] };
    basePath = args[1];
  } else if (fn === "validateXAgentDeprecation") {
    cmd = { ...baseCmd, effects: { description: "Declares effects." }, "x-agent": args[0] };
    basePath = args[1];
  } else if (fn === "validateMemoryRef") {
    cmd = args[0];
    basePath = args[1];
  } else {
    cmd = args[0];
    basePath = args[2];
  }
  const m = /^\/command_sets\/([^/]+)\/commands\/([^/]+)$/.exec(basePath);
  const [setId, cmdId, to] = m ? [m[1], m[2], basePath] : ["s", "c", CMD_BASE];
  await record({
    id,
    of: id,
    fn,
    spec: { run: "validate", doc: doc(setId, cmdId, cmd), basePath: REPO_REL },
    partial: { diagnostics: remap(b.diagnostics, basePath, to), pathMap: { from: basePath, to } },
    note:
      fn === "validateXAgentDeprecation"
        ? "x-agent を command の x-agent に置き、旧版が非推奨の診断を出す条件（effects の宣言）として command に effects を加えた"
        : "部分の値を command の位置に置いた",
  });
}

// ── 2. merge 5 件（親と子のファイルを extends でつなぐ） ──
const wrapSet = (set: unknown) => ({ cli_contracts: "0.1.0", info: { title: "A", version: "1" }, command_sets: set });
const hello = { summary: "Hello.", exits: { "0": { description: "OK." } } };
const mergeCases: Record<string, { parent?: any; child: any }> = {
  "3988d46b": {
    parent: wrapSet({ cli: { commands: { hello }, global_options: [{ name: "help" }] } }),
    child: { extends: "parent.yaml", command_sets: { cli: { global_options: { $replace: [{ name: "verbose" }] } } } },
  },
  "50fe8be7": {
    child: wrapSet({ cli: { commands: { hello }, global_options: { $append: [{ name: "verbose" }] } } }),
  },
  "62820937": {
    parent: wrapSet({ cli: { commands: { hello } } }),
    child: { extends: "parent.yaml", cli_contracts: "0.2.0", info: { title: "B" } },
  },
  "6489e43b": {
    parent: wrapSet({ cli: { commands: { hello }, global_options: [{ name: "help" }] } }),
    child: { extends: "parent.yaml", command_sets: { cli: { global_options: { $append: [{ name: "verbose" }] } } } },
  },
  d8267d07: {
    parent: wrapSet({ cli: { commands: { hello: { summary: "Hello", exits: { "0": { description: "OK." } } } } } }),
    child: {
      extends: "parent.yaml",
      command_sets: {
        cli: { commands: { hello: { summary: "Hello custom" }, bye: { summary: "Bye", exits: { "0": { description: "OK." } } } } },
      },
    },
  },
};
for (const [sha8, c] of Object.entries(mergeCases)) {
  const id = `mergeCliContract__${sha8}`;
  const dir = `redo/inputs/merge-${sha8}`;
  mkdirSync(join(OUT, "inputs", `merge-${sha8}`), { recursive: true });
  if (c.parent) writeFileSync(join(OUT, "inputs", `merge-${sha8}`, "parent.yaml"), JSON.stringify(c.parent, null, 2) + "\n");
  writeFileSync(join(OUT, "inputs", `merge-${sha8}`, "child.yaml"), JSON.stringify(c.child, null, 2) + "\n");
  const b = baseline.get(id)!;
  // 記録の実行は PARITY の下の redo/inputs を読むため、同じ中身を PARITY にも一時的に置かず、OUT を読む
  await record({
    id,
    of: id,
    fn: "mergeCliContract",
    spec: { run: "resolveFile", path: `${dir}/child.yaml` },
    compareSha: true,
    partial: { result: b.outcome.kind === "return" ? b.outcome.result : undefined },
    note:
      sha8 === "50fe8be7"
        ? "演算子を extends 無しで使う入力。ファイルの経路では merge が呼ばれず、構造の検査が先に失敗する（旧版の実測を記録した）"
        : "親と子の 2 ファイルを extends でつないだ",
  });
}

// ── 3. collectRefs・validateRefs 3 件 ──
const jsonText = (d: unknown) => JSON.stringify(d, null, 2) + "\n";
for (const [id, b] of baseline) {
  if (b.fn === "validateRefs") {
    const d = b.input.args[0];
    const unresolved: string[] = b.outcome.result.unresolvedRefs;
    await record({
      id,
      of: id,
      fn: "validateRefs",
      spec: { run: "parseString", content: jsonText(d), basePath: REPO_REL },
      partial: {
        diagnostics: unresolved.map((r) => ({ code: "unresolved-ref", path: r, message: `Unresolved $ref "${r}"`, severity: "error" })),
      },
      note: "文書を文字列で渡し、未解決の参照は unresolved-ref の診断として観測する",
    });
  } else if (b.fn === "collectRefs") {
    const d = { ...b.input.args[0] };
    delete d.components;
    const refs: string[] = b.outcome.result;
    await record({
      id,
      of: id,
      fn: "collectRefs",
      spec: { run: "parseString", content: jsonText(d), basePath: REPO_REL },
      partial: {
        diagnostics: refs.map((r) => ({ code: "unresolved-ref", path: r, message: `Unresolved $ref "${r}"`, severity: "error" })),
      },
      note: "全ての参照を観測するため、参照先の components を除いた文書にした（全ての参照が未解決の診断として現れる）",
    });
  }
}

// ── 4. resolveRefs 21 件 ──
for (const [id, b] of baseline) {
  if (b.fn !== "resolveRefs") continue;
  const d = b.input.args[0];
  const bp: string = b.input.args[1]?.basePath ?? "";
  const rel = bp.endsWith("/test/fixtures") ? `${REPO_REL}/test/fixtures` : REPO_REL;
  await record({
    id,
    of: id,
    fn: "resolveRefs",
    spec: { run: "parseString", content: jsonText(d), basePath: rel },
    runOptions: { resolveRefs: { basePath: rel } },
    compareSha: true,
    partial: {},
    note: "文書を文字列で渡し、構文解析の診断と、展開（resolveRefs）の結果の sha を観測する。基準の一時のフォルダは、外部の参照を持たない固定のフォルダに置き換えた",
  });
}

console.log(JSON.stringify({ recorded: count, ids: written.length }));
