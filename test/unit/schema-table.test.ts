import { describe, expect, it } from "vitest";
import { cliHelpers } from "../../src/render-helpers.js";
import { parseContractFile, renderCustomTemplates } from "../../src/contract-source.js";
import { normalizeContract } from "../../src/normalizer.js";

it("見出しのアンカーは UTF-16 の各単位を置換する", () => {
  expect(cliHelpers.anchor("A🎛Z")).toBe("a--z");
});

describe("Schema の表", () => {
  it("親行と子行を宣言順に並べ、名前の / と ~ をそのまま使う", () => {
    const rows = cliHelpers.schemaRows({
      type: "object", required: ["errors"],
      properties: {
        errors: { type: "array", items: { type: "object", properties: {
          path: { type: "string", description: "位置" },
          "a/~b": { type: "object", properties: { code: { type: "integer", minimum: 0, maximum: 8 } } },
        } } },
        note: { $ref: "#/$defs/Note" },
        level: { enum: ["error", "warning", false] },
        day: { type: "string", format: "date" },
      },
      oneOf: [{ type: "object", properties: { hidden: { type: "number" } } }],
    });
    expect(rows.map(r => [r.path, r.type])).toEqual([
      ["errors", "object[]"], ["errors[].path", "string"], ["errors[].a/~b", "object"],
      ["errors[].a/~b.code", "integer (min: 0, max: 8)"], ["note", "Note"],
      ["level", '"error" \\| "warning" \\| false'], ["day", "string (format: date)"],
    ]);
    expect(rows[0].required).toBe(true);
    expect(rows[1]).toMatchObject({ required: false, description: "位置" });
  });

  it("根の配列、配列の配列と参照の型名を区別する", () => {
    const rows = cliHelpers.schemaRows({ type: "array", items: { type: "object", properties: {
      matrix: { type: "array", items: { type: "array", items: { type: "integer" } } },
      refs: { type: "array", items: { $ref: "#/$defs/Item" } },
      flag: { enum: [0, 1, 2, 3, 4, 5] },
    } } });
    expect(rows.map(r => [r.path, r.type])).toEqual([
      ["[].matrix", "integer[][]"], ["[].refs", "Item[]"], ["[].flag", "enum(6 values)"],
    ]);
  });

  it("配列の型は要素の参照とオブジェクトを優先し、要素未指定なら array とする", () => {
    const rows = cliHelpers.schemaRows({ type: "object", properties: {
      list: { type: "array", format: "list" },
      refs: { type: "array", items: { $ref: "#/$defs/Entry" }, $ref: "#/$defs/List" },
      values: { type: "array", enum: [[]], items: { type: "object", properties: { x: { type: "string" } } } },
    } });
    expect(rows.map(r => [r.path, r.type])).toEqual([
      ["list", "array"], ["refs", "Entry[]"], ["values", "object[]"], ["values[].x", "string"],
    ]);
  });
});

it("独自テンプレートの出力が衝突したとき両方の binding を示す", async () => {
  const ctx = await normalizeContract(await parseContractFile("test/fixtures/templates/basic/contract.yaml"));
  const entry = { output: "file", template: "{{info.title}}", each: undefined };
  await expect(renderCustomTemplates(ctx, [entry, entry], {})).rejects.toThrow(
    "output-conflict: the bindings ssot.config.yaml#/generate/0 and ssot.config.yaml#/generate/1 write the same file 'file'",
  );
});
