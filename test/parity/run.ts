/**
 * 項目（入力の仕様）を、公開の入口だけを通して実行し、観測した結果を返す。
 * src を import しない。入口の実体は Entry として受け取る（entry.ts が現在の実装を渡し、
 * 基準の記録の道具が b518b19 の git archive の実装を渡す）。
 */
import { createHash } from "node:crypto";
import { dirname } from "node:path";
import type { Diag, Observed } from "./compare.js";

type Maybe<T> = T | Promise<T>;

interface RawDiag {
  rule?: string;
  code?: string;
  path: string;
  message: string;
  severity?: string;
}

interface RawValidateResult {
  valid: boolean;
  error_count: number;
  warning_count: number;
  errors: RawDiag[];
  warnings: RawDiag[];
}

export interface Entry {
  parseContractFile(path: string): Maybe<unknown>;
  parseContractString(content: string, filePath?: string): Maybe<unknown>;
  resolveContractFile(path: string): Maybe<{ document: unknown }>;
  resolveContractString(content: string, filePath?: string): Maybe<{ document: unknown }>;
  parseConfigFile(path: string): Maybe<unknown>;
  parseConfigString(content: string, filePath?: string): Maybe<unknown>;
  validateContract(
    doc: unknown,
    options?: { basePath?: string; resolveExternalRefs?: boolean },
  ): Maybe<RawValidateResult>;
  resolveRefs(doc: unknown, options?: { basePath?: string }): Maybe<unknown>;
}

/** 項目の入力の仕様。パスは絶対パスに解決済みである。 */
export type Spec =
  | { run: "parseFile"; path: string; resolveExternalRefs?: boolean; basePath?: string }
  | { run: "resolveFile"; path: string }
  | { run: "parseString"; content: string; filePath?: string; basePath: string }
  | { run: "resolveString"; content: string; filePath?: string; basePath: string }
  | { run: "parseConfigFile"; path: string }
  | { run: "parseConfigString"; content: string; filePath?: string }
  | { run: "validate"; doc: unknown; basePath?: string; resolveExternalRefs?: boolean };

export interface RunOptions {
  /** 構文解析の後に、展開（resolveRefs）の段階も実行する。basePath は参照の起点。 */
  resolveRefs?: { basePath: string };
}

const canon = (v: unknown): unknown =>
  Array.isArray(v)
    ? v.map(canon)
    : v && typeof v === "object"
      ? Object.fromEntries(
          Object.keys(v as object)
            .sort()
            .map((k) => [k, canon((v as Record<string, unknown>)[k])]),
        )
      : v;

/** 内容の sha（キーの順序に依存しない）。 */
export function contentSha(v: unknown): string {
  return createHash("sha256")
    .update(JSON.stringify(canon(v ?? null)))
    .digest("hex")
    .slice(0, 16);
}

const toDiag = (d: RawDiag): Diag => ({
  code: (d.rule ?? d.code) as string,
  path: d.path,
  message: d.message,
  severity: d.severity,
});

async function attempt<T>(
  f: () => Maybe<T>,
): Promise<{ ok: true; value: T } | { ok: false; name: string; message: string }> {
  try {
    return { ok: true, value: await f() };
  } catch (e) {
    const err = e as { name?: string; message?: string };
    return { ok: false, name: String(err?.name), message: String(err?.message) };
  }
}

async function validatePipeline(
  entry: Entry,
  doc: unknown,
  basePath: string | undefined,
  resolveExternalRefs?: boolean,
): Promise<Pick<Observed, "diagnostics" | "valid" | "error_count" | "warning_count">> {
  const r = await entry.validateContract(doc, { basePath, resolveExternalRefs });
  return {
    diagnostics: [...r.errors, ...r.warnings].map(toDiag),
    valid: r.valid,
    error_count: r.error_count,
    warning_count: r.warning_count,
  };
}

export async function runSpec(
  entry: Entry,
  spec: Spec,
  options: RunOptions = {},
): Promise<Observed> {
  let doc: unknown;

  switch (spec.run) {
    case "parseFile": {
      const r = await attempt(() => entry.parseContractFile(spec.path));
      if (!r.ok) return { kind: "throw", name: r.name, message: r.message, diagnostics: [] };
      doc = r.value;
      break;
    }
    case "resolveFile": {
      const r = await attempt(() => entry.resolveContractFile(spec.path));
      if (!r.ok) return { kind: "throw", name: r.name, message: r.message, diagnostics: [] };
      doc = r.value.document;
      break;
    }
    case "parseString": {
      const r = await attempt(() => entry.parseContractString(spec.content, spec.filePath));
      if (!r.ok) return { kind: "throw", name: r.name, message: r.message, diagnostics: [] };
      doc = r.value;
      break;
    }
    case "resolveString": {
      const r = await attempt(() => entry.resolveContractString(spec.content, spec.filePath));
      if (!r.ok) return { kind: "throw", name: r.name, message: r.message, diagnostics: [] };
      doc = r.value.document;
      break;
    }
    case "parseConfigFile": {
      const r = await attempt(() => entry.parseConfigFile(spec.path));
      if (!r.ok) return { kind: "throw", name: r.name, message: r.message, diagnostics: [] };
      return { kind: "return", sha: contentSha(r.value), diagnostics: [] };
    }
    case "parseConfigString": {
      const r = await attempt(() => entry.parseConfigString(spec.content, spec.filePath));
      if (!r.ok) return { kind: "throw", name: r.name, message: r.message, diagnostics: [] };
      return { kind: "return", sha: contentSha(r.value), diagnostics: [] };
    }
    case "validate": {
      const v = await attempt(() =>
        validatePipeline(entry, spec.doc, spec.basePath, spec.resolveExternalRefs),
      );
      if (!v.ok) return { kind: "throw", name: v.name, message: v.message, diagnostics: [] };
      return { kind: "return", sha: contentSha(spec.doc), ...v.value };
    }
  }

  const basePath =
    spec.run === "parseFile"
      ? (spec.basePath ?? dirname(spec.path))
      : spec.run === "resolveFile"
        ? dirname(spec.path)
        : spec.basePath;
  const resolveExternalRefs = spec.run === "parseFile" ? spec.resolveExternalRefs : undefined;
  const v = await attempt(() => validatePipeline(entry, doc, basePath, resolveExternalRefs));
  if (!v.ok) return { kind: "throw", name: v.name, message: v.message, diagnostics: [] };
  const observed: Observed = { kind: "return", sha: contentSha(doc), ...v.value };

  if (options.resolveRefs) {
    const rr = await attempt(() =>
      entry.resolveRefs(doc, { basePath: options.resolveRefs!.basePath }),
    );
    observed.resolveRefs = rr.ok
      ? { kind: "return", sha: contentSha(rr.value) }
      : { kind: "throw", name: rr.name };
  }
  return observed;
}
