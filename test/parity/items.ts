/**
 * 基準の項目（baseline/・baseline/negctl/・redo/）を読み込み、実行の仕様と期待値に変換する。
 *
 * - baseline/*.json: b518b19 の実装の出力（241 件。うち部分の関数の 40 件は redo/ の文書の入力に置き換える）
 * - baseline/negctl/*.json: 基準の診断に現れない規則の負の対照の入力（5 件）
 * - redo/*.json: 部分の関数の項目を文書の入力に置き換えて、b518b19 の公開の入口で記録し直した基準（40 件）
 */
import { readFileSync, readdirSync, mkdirSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { largeContractYaml } from "../fixtures/large-contract.js";
import type { Expected } from "./compare.js";
import type { Spec, RunOptions } from "./run.js";

export const PARITY_DIR = dirname(fileURLToPath(import.meta.url));
const BASE = join(PARITY_DIR, "baseline");
const REPO = join(BASE, "inputs", "repo");
const TMPIN = join(BASE, "inputs", "tmp");

/** 部分の関数を呼ぶ基準の関数名。redo/ の文書の入力に置き換える。 */
export const PARTIAL_FNS = new Set([
  "validateXAgent",
  "validateMemoryRef",
  "validateXAgentDeprecation",
  "validateEffectsConsistency",
  "mergeCliContract",
  "collectRefs",
  "validateRefs",
  "resolveRefs",
]);

export interface Item {
  id: string;
  group: "baseline" | "negctl" | "redo";
  fn: string;
  expected: Expected;
  compareSha: boolean;
  /** 一時のフォルダ（tmp）を受け取り、実行の仕様を作る。 */
  build(tmp: string): { spec: Spec; options?: RunOptions };
  /** redo の項目の、部分の関数の診断が文書の診断に含まれることの記録。 */
  containment?: Record<string, any>;
  note?: string;
}

/** 基準の入力に記録した置換子 `<REPO>` を、固定した入力 baseline/inputs/repo の絶対パスに展開する。 */
function expandRepo<T extends string | null | undefined>(s: T): T {
  return (typeof s === "string" ? s.split("<REPO>").join(REPO) : s) as T;
}

const readJson =(p: string): any => JSON.parse(readFileSync(p, "utf-8"));

function expectedOf(j: any): Expected {
  const o = j.outcome;
  return {
    kind: o.kind,
    name: o.name,
    message: o.message,
    sha: o.result?.sha,
    diagnostics: j.diagnostics ?? [],
    valid: j.valid,
    error_count: j.error_count,
    warning_count: j.warning_count,
  };
}

function writeIn(tmp: string, name: string, content: string): string {
  const dir = join(tmp, createHash("sha256").update(content).digest("hex").slice(0, 8));
  mkdirSync(dir, { recursive: true });
  const p = join(dir, name);
  writeFileSync(p, content);
  return p;
}

/**
 * リポ自身の契約（cli-contract.yaml）は、node_modules の agent-contracts（devDependency）の
 * ファイルを外部の参照として読む。参照の起点は、基準の記録と同じくリポの根（試験の cwd）にする。
 * 契約の内容は baseline/inputs/repo に固定したものを使う。
 */
function refBase(file: string): string | undefined {
  return file === "cli-contract.yaml" ? join(PARITY_DIR, "..", "..") : undefined;
}

function baselineBuild(j: any): Item["build"] {
  const inp = j.input;
  switch (j.fn) {
    case "parseContractFile": {
      const sha8 = (j.id as string).slice(-8);
      const name = (inp.file as string).replace("<tmp>/", "");
      if (sha8 === "85a76926") {
        return (tmp) => ({ spec: { run: "parseFile", path: writeIn(tmp, "cli-contract.yaml", largeContractYaml(3000)) } });
      }
      if (inp.file.startsWith("<tmp>/")) {
        return () => ({ spec: { run: "parseFile", path: join(TMPIN, sha8, name) } });
      }
      return () => ({ spec: { run: "parseFile", path: join(REPO, inp.file), basePath: refBase(inp.file) } });
    }
    case "validateFile":
      return () => ({ spec: { run: "parseFile", path: join(REPO, inp.file), basePath: refBase(inp.file) } });
    case "resolveContractFile":
      return () => ({ spec: { run: "resolveFile", path: join(REPO, inp.file) } });
    case "parseContractString":
      return () => ({ spec: { run: "parseString", content: expandRepo(inp.content), filePath: expandRepo(inp.filePath) ?? undefined, basePath: REPO } });
    case "resolveContractString":
      return () => ({ spec: { run: "resolveString", content: expandRepo(inp.content), filePath: expandRepo(inp.filePath) ?? undefined, basePath: REPO } });
    case "parseConfigString":
      return () => ({ spec: { run: "parseConfigString", content: inp.content, filePath: inp.filePath ?? undefined } });
    case "parseConfigFile":
      return () => ({ spec: { run: "parseConfigFile", path: join(REPO, inp.file) } });
    case "validateContract": {
      const bp: string | undefined = inp.options?.basePath;
      const basePath = bp ? expandRepo(bp) : undefined;
      return () => ({ spec: { run: "validate", doc: inp.doc, basePath } });
    }
    case "cliSubprocessValidate":
      return (tmp) => ({
        spec: {
          run: "parseFile",
          path: writeIn(tmp, "cli-contract.yaml", inp.content),
          resolveExternalRefs: inp.flags === "--no-resolve-refs" ? false : undefined,
        },
      });
    case "cliSubprocessExtract":
      return (tmp) => {
        const content = largeContractYaml(3000);
        const sha = createHash("sha256").update(content).digest("hex").slice(0, 16);
        if (sha !== inp.contentSha) {
          throw new Error(`large-contract.ts の出力が基準の入力と異なる: ${sha} != ${inp.contentSha}`);
        }
        return { spec: { run: "parseFile", path: writeIn(tmp, "cli-contract.yaml", content) } };
      };
    default:
      throw new Error(`未対応の基準の関数: ${j.fn}（${j.id}）`);
  }
}

function resolveSpec(spec: any): Spec {
  const s = { ...spec };
  if (s.path) s.path = join(PARITY_DIR, s.path);
  if (s.basePath) s.basePath = join(PARITY_DIR, s.basePath);
  return s as Spec;
}

export function loadItems(): Item[] {
  const items: Item[] = [];

  for (const f of readdirSync(BASE).filter((n) => n.endsWith(".json")).sort()) {
    const j = readJson(join(BASE, f));
    if (PARTIAL_FNS.has(j.fn)) continue;
    items.push({
      id: j.id,
      group: "baseline",
      fn: j.fn,
      expected: expectedOf(j),
      compareSha: false,
      build: baselineBuild(j),
    });
  }

  const negDir = join(BASE, "negctl");
  for (const f of readdirSync(negDir).filter((n) => n.endsWith(".json")).sort()) {
    const j = readJson(join(negDir, f));
    items.push({
      id: `negctl__${j.id}`,
      group: "negctl",
      fn: j.fn,
      expected: expectedOf(j),
      compareSha: false,
      build: () => ({ spec: { run: "parseFile", path: join(negDir, j.input) } }),
    });
  }

  const redoDir = join(PARITY_DIR, "redo");
  for (const f of readdirSync(redoDir).filter((n) => n.endsWith(".json")).sort()) {
    const j = readJson(join(redoDir, f));
    items.push({
      id: j.id,
      group: "redo",
      fn: j.fn,
      expected: j.expected,
      compareSha: j.compareSha,
      containment: j.containment,
      note: j.note,
      build: () => ({
        spec: resolveSpec(j.spec),
        options: j.runOptions
          ? { resolveRefs: { basePath: join(PARITY_DIR, j.runOptions.resolveRefs.basePath) } }
          : undefined,
      }),
    });
  }
  return items;
}
