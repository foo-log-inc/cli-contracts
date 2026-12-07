/**
 * 描画の一致の試験。段階 3 の起点（1c973fb）の実装の出力を、バイト単位で記録した基準と比べる。
 *
 * 基準: test/parity/render/baseline/（README.md）
 * - markdown-*: 試験が generateMarkdown に渡した入力と option の組（および試験が渡さない option の組）
 * - cli-reference: docs/cli-reference.md
 * - templates-*: 利用者のテンプレートの fixture（test/fixtures/templates/basic）
 * 実装を呼ぶ口は render-entry.ts の 1 か所である。
 */
import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { createHash } from "node:crypto";
import { renderMarkdown, renderTemplates } from "./render-entry.js";

const BASE = resolve(import.meta.dirname, "render/baseline");
const REPO = resolve(import.meta.dirname, "../..");
const ids = readdirSync(BASE).filter((f) => f.endsWith(".json")).map((f) => f.slice(0, -5)).sort();
const read = (id: string): any => JSON.parse(readFileSync(join(BASE, `${id}.json`), "utf-8"));

/** 実際の出力と期待値を、バイト列で比べる。一致しない場合は最初に異なる位置を返す。 */
export function compareBytes(actual: string, expected: Buffer): { equal: boolean; firstDiff?: number } {
  const a = Buffer.from(actual, "utf-8");
  if (a.equals(expected)) return { equal: true };
  let i = 0;
  while (i < a.length && i < expected.length && a[i] === expected[i]) i++;
  return { equal: false, firstDiff: i };
}

const items = ids.map(read);
const markdownItems = items.filter((i) => i.kind === "markdown");
const templateItems = items.filter((i) => i.kind === "templates");
const sha = (b: Buffer | string) => createHash("sha256").update(b).digest("hex").slice(0, 16);

describe("描画の基準の構成", () => {
  it("項目の数が基準と一致する（markdown 23〈試験の入力 18・追加の option の組 4・cli-reference 1〉・利用者のテンプレート 3）", () => {
    expect(markdownItems.length).toBe(23);
    expect(markdownItems.filter((i) => i.origin === "test").length).toBe(18);
    expect(markdownItems.filter((i) => i.origin === "additional").length).toBe(4);
    expect(markdownItems.filter((i) => i.id === "cli-reference").length).toBe(1);
    expect(templateItems.length).toBe(3);
    expect(new Set(ids).size).toBe(26);
  });

  it("docs/cli-reference.md の基準は、段階 3 の起点で記録した内容である", () => {
    expect(sha(readFileSync(join(BASE, "cli-reference.md")))).toBe("c663a16d222bbb50");
  });
});

describe("markdown の描画のバイト一致", () => {
  for (const item of markdownItems) {
    it(`${item.id}`, async () => {
      const expected = readFileSync(join(BASE, `${item.id}.md`));
      const r = compareBytes(await renderMarkdown(item.doc, item.options), expected);
      expect(r, `最初に異なるバイト位置: ${r.firstDiff}`).toEqual({ equal: true });
    });
  }
});

describe("利用者のテンプレートの描画のバイト一致とパスの一致", () => {
  for (const item of templateItems) {
    it(`${item.id}`, async () => {
      const observed = await renderTemplates({
        templateDir: join(REPO, item.fixture),
        contractFile: join(REPO, item.fixture, "contract.yaml"),
        options: item.options,
        dryRun: item.dryRun,
      });
      expect(observed.files).toEqual(item.files);
      if (item.dryRun) {
        expect(observed.contents).toEqual({});
        return;
      }
      for (const f of item.files) {
        const expected = readFileSync(join(BASE, item.id, "files", f));
        const r = compareBytes(observed.contents[f]!, expected);
        expect(r, `${f}: 最初に異なるバイト位置 ${r.firstDiff}`).toEqual({ equal: true });
      }
    });
  }
});

describe("負の対照（期待値を 1 バイト変えた比較が失敗する）", () => {
  it("markdown: 全ての項目で、末尾の 1 バイトを変えた期待値は一致しない", async () => {
    for (const item of markdownItems) {
      const expected = Buffer.from(readFileSync(join(BASE, `${item.id}.md`)));
      const actual = await renderMarkdown(item.doc, item.options);
      expect(compareBytes(actual, expected).equal, item.id).toBe(true);
      const mutated = Buffer.from(expected);
      mutated[mutated.length - 1] = mutated[mutated.length - 1]! ^ 0x01;
      expect(compareBytes(actual, mutated).equal, item.id).toBe(false);
    }
  });

  it("markdown: 先頭の 1 バイトと、1 バイトの追加・削除も一致しない", async () => {
    const item = markdownItems[0]!;
    const expected = Buffer.from(readFileSync(join(BASE, `${item.id}.md`)));
    const actual = await renderMarkdown(item.doc, item.options);
    const head = Buffer.from(expected);
    head[0] = head[0]! ^ 0x01;
    expect(compareBytes(actual, head)).toEqual({ equal: false, firstDiff: 0 });
    expect(compareBytes(actual, Buffer.concat([expected, Buffer.from("\n")])).equal).toBe(false);
    expect(compareBytes(actual, expected.subarray(0, expected.length - 1)).equal).toBe(false);
  });

  it("利用者のテンプレート: 内容の 1 バイトを変えた期待値は一致しない", async () => {
    const item = templateItems.find((i) => !i.dryRun)!;
    const observed = await renderTemplates({
      templateDir: join(REPO, item.fixture),
      contractFile: join(REPO, item.fixture, "contract.yaml"),
      options: item.options,
      dryRun: false,
    });
    for (const f of item.files) {
      const expected = Buffer.from(readFileSync(join(BASE, item.id, "files", f)));
      expect(compareBytes(observed.contents[f]!, expected).equal, f).toBe(true);
      const mutated = Buffer.from(expected);
      mutated[0] = mutated[0]! ^ 0x01;
      expect(compareBytes(observed.contents[f]!, mutated).equal, f).toBe(false);
    }
  });

  it("利用者のテンプレート: 出力のパスが 1 文字異なると一致しない", async () => {
    const item = templateItems[0]!;
    const observed = await renderTemplates({
      templateDir: join(REPO, item.fixture),
      contractFile: join(REPO, item.fixture, "contract.yaml"),
      options: item.options,
      dryRun: true,
    });
    expect(observed.files).toEqual(item.files);
    expect(observed.files.map((f, i) => (i === 0 ? `${f}x` : f))).not.toEqual(item.files);
  });
});
