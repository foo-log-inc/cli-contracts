import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { parseContractFile, resolveRefs } from "../../src/contract-source.js";
import { normalizeContract } from "../../src/normalizer.js";
import { buildRuntimeSpec } from "../../src/generators/runtime-spec.js";
import { parseCommand } from "../../src/program-parser.js";
import type { ParsedCommand } from "../../src/bc/cli-parser.js";

// expected は commander 14.0.3 で同じ登録と argv を解析した結果。
const CASES: Array<{ contract: string; category: string; argv: string[]; expected: ParsedCommand }> = JSON.parse(
  readFileSync(resolve(import.meta.dirname, "program-parser-cases.json"), "utf-8"),
);

async function inputOf(contract: string) {
  const file = resolve(import.meta.dirname, "../conformance/contracts", contract);
  const doc = resolveRefs(await parseContractFile(file), { basePath: dirname(file) });
  const { nodes, global, registrations } = buildRuntimeSpec(await normalizeContract(doc), readFileSync(file, "utf-8"));
  return { ...registrations, nodes, global, positional: registrations.options.some((o) => o.shadowedAt >= 0) };
}

describe.each([...new Set(CASES.map((c) => c.contract))])("引数の解析（%s）", (contract) => {
  const input = inputOf(contract);
  it.each(CASES.filter((c) => c.contract === contract))("$category: $argv", async ({ argv, expected }) => {
    expect(parseCommand(await input, "1.2.3", argv)).toEqual(expected);
  });
});
