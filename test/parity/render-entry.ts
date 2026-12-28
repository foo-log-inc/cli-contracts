/**
 * 描画の一致の試験が使う入口。試験は、この 1 か所を通して実装を呼ぶ。
 * 描画の実装が変わる場合（Renderer Contract への移行）は、この対応だけを書き換える。
 */
import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { normalizeContract } from "../../src/normalizer.js";
import { generateMarkdown } from "../../src/contract-source.js";
import { withGeneratedMark } from "../../src/generation-mark.js";
import { runGenerators } from "../../src/generators/index.js";
import { parseContractFile, resolveRefs } from "../../src/contract-source.js";

export interface MarkdownOptions {
  includeExamples?: boolean;
  includeSchemas?: boolean;
  includeExtensions?: boolean;
  includeToc?: boolean;
}

export interface TemplatesRun {
  /** 利用者のテンプレートのフォルダ（generator.yaml を持つ）。 */
  templateDir: string;
  /** 描画の入力にする契約のファイル。 */
  contractFile: string;
  /** generator の options。 */
  options: Record<string, unknown>;
  dryRun: boolean;
}

export interface TemplatesObserved {
  /** 出力の基点からの相対のパス。生成の順。 */
  files: string[];
  /** パス → 内容（dryRun では空）。 */
  contents: Record<string, string>;
}

/** 文書（解決済み）と option から markdown を描画し、生成の印の行を除いた本文を返す（基準は本文の記録）。印が無ければ失敗する。 */
export async function renderMarkdown(doc: unknown, options: MarkdownOptions | null): Promise<string> {
  const md = await generateMarkdown(await normalizeContract(doc as never), options ?? undefined);
  const mark = withGeneratedMark("reference.md", "");
  if (!md.startsWith(mark)) throw new Error("markdown の先頭に生成の印が無い");
  return md.slice(mark.length);
}

/** 利用者のテンプレートを、一時の出力先に描画し、作られたファイルの相対のパスと内容を返す。 */
export async function renderTemplates(run: TemplatesRun): Promise<TemplatesObserved> {
  let doc = await parseContractFile(run.contractFile);
  doc = resolveRefs(doc, { basePath: join(run.contractFile, "..") });
  const out = await mkdtemp(join(tmpdir(), "cli-contracts-render-"));
  const result = await runGenerators(
    [{ file: run.contractFile, ctx: await normalizeContract(doc) }],
    { basic: { enabled: true, output: out, templates: run.templateDir, options: run.options } },
    undefined,
    undefined,
    run.dryRun,
  );
  const g = result.generators[0];
  if (g.status !== "success") throw new Error(`利用者のテンプレートの描画に失敗: ${g.error}`);
  const files = g.files.map((f) => relative(out, f));
  const contents: Record<string, string> = {};
  if (!run.dryRun) {
    for (const f of files) contents[f] = await readFile(join(out, f), "utf-8");
  }
  return { files, contents };
}
