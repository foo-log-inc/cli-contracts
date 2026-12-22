/**
 * TypeScript の生成物の一致の試験の項目。基準の記録（record.mts）と試験（typescript.test.ts）が同じ項目を同じ手順で実行する。
 *
 * 項目は、入力の契約のファイルと generateTypeScript の option の組の組み合わせである。入力は generate コマンドと同じ手順
 * （readContractSource → resolveRefs → normalizeContract）で読み、検査（validateContract）は通さない（生成の誤りの文言を比べるため）。
 * 観測するのは、生成した各ファイルの内容の sha256 と types.ts の全文、または生成の誤りの文言である。
 */
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";

/** 実装の入口。記録の道具は移行前の実装を、試験は現在の実装を渡す。 */
export interface TypeScriptEntry {
  readContractSource(path: string): { document: unknown; yaml?: string };
  resolveRefs(doc: unknown, options: { basePath: string }): unknown;
  normalizeContract(doc: unknown): Promise<unknown>;
  generateTypeScript(ctx: unknown, options: Record<string, unknown>): Record<string, string> | Promise<Record<string, string>>;
}

export interface Item {
  id: string;
  /** リポジトリの根からの相対のパス。 */
  file: string;
  options: "default" | "types-only";
  /**
   * resolved: generate コマンドと同じく resolveRefs で `$ref` を展開する。kept: 展開せずに正規化する（Programmatic API に
   * `$ref` を残した文書を渡す場合。参照名の識別子の誤りはこの経路で生じる）。
   */
  refs: "resolved" | "kept";
  /** `$ref` の相対のパスの起点（リポジトリの根からの相対のパス）。入力のファイルのフォルダ、写しの入力では元のファイルのフォルダ。 */
  base: string;
}

export type Observed =
  | { stage: "load"; error: string }
  | { stage: "generate"; error: string }
  | { stage: "generate"; files: Record<string, string>; types: string };

const COPY = "test/parity/typescript/inputs/cli-contract.yaml";

const OPTION_SETS = {
  default: (yaml: string | undefined) => ({ contractYaml: yaml }),
  "types-only": () => ({ emitClient: false, emitValidators: false, emitProgram: false }),
} as const;

/**
 * 項目の一覧。入力のファイルは名前の順、option の組は default・types-only の順。`$ref` を残す経路（kept）は、型の全種類と
 * 生成の誤りの fixture（test/fixtures/typescript-types*）に加える。
 */
export function items(root: string): Item[] {
  const files = [
    // リポジトリ自身の契約は版ごとに変わるため、移行の時点（0.37.18）の写しを入力にする。参照の起点は元のファイルと同じ根である。
    COPY,
    ...yamlFiles(root, "test/fixtures"),
    ...yamlFiles(root, "test/fixtures/typescript-types-errors"),
    ...yamlFiles(root, "test/conformance/contracts"),
  ];
  return files.flatMap((file) =>
    (file.startsWith("test/fixtures/typescript-types") ? (["resolved", "kept"] as const) : (["resolved"] as const)).flatMap((refs) =>
      (["default", "types-only"] as const).map((options) => ({
        id: `${file.replaceAll("/", "__")}--${options}${refs === "kept" ? "--refs-kept" : ""}`,
        file,
        options,
        refs,
        base: file === COPY ? "." : dirname(file),
      })),
    ),
  );
}

function yamlFiles(root: string, dir: string): string[] {
  return readdirSync(join(root, dir))
    .filter((name) => name.endsWith(".yaml"))
    .sort()
    .map((name) => relative(root, join(root, dir, name)));
}

const sha = (text: string): string => createHash("sha256").update(text).digest("hex");
/** 誤りの文言。実行した場所に依らない値にするため、根のパスを `<root>` に置き換える。 */
const message = (error: unknown, root: string): string =>
  (error instanceof Error ? `${error.name}: ${error.message}` : String(error)).replaceAll(root, "<root>");

/** 項目を実行し、観測した結果を返す。 */
export async function observe(entry: TypeScriptEntry, root: string, item: Item): Promise<Observed> {
  const path = join(root, item.file);
  let ctx: unknown;
  let yaml: string | undefined;
  try {
    const source = entry.readContractSource(path);
    yaml = source.yaml ?? readFileSync(path, "utf8");
    const doc = item.refs === "resolved" ? entry.resolveRefs(source.document, { basePath: join(root, item.base) }) : source.document;
    ctx = await entry.normalizeContract(doc);
  } catch (error) {
    return { stage: "load", error: message(error, root) };
  }
  try {
    const output = await entry.generateTypeScript(ctx, OPTION_SETS[item.options](yaml));
    const files = Object.fromEntries(Object.keys(output).sort().map((name) => [name, sha(output[name]!)]));
    return { stage: "generate", files, types: output["types.ts"]! };
  } catch (error) {
    return { stage: "generate", error: message(error, root) };
  }
}
