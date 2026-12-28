import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { parseContractFile, resolveRefs } from "../../src/contract-source.js";
import { normalizeContract } from "../../src/normalizer.js";
import { withCollectedOptions } from "../../src/program-options.js";
import { buildRuntimeSpec } from "../../src/generators/runtime-spec.js";
import { parseCommand } from "../../src/program-parser.js";
import type { ParsedCommand } from "../../src/bc/cli-parser.js";

// expected は commander 14.0.3 で同じ登録と argv を解析した結果（文は、打った語を除いて候補を残す）。
const CASES: Array<{ contract: string; category: string; argv: string[]; expected: ParsedCommand }> = JSON.parse(
  readFileSync(resolve(import.meta.dirname, "program-parser-cases.json"), "utf-8"),
);

async function inputOf(contract: string) {
  const file = resolve(import.meta.dirname, "../conformance/contracts", contract);
  const doc = resolveRefs(await parseContractFile(file), { basePath: dirname(file) });
  const { nodes, global, registrations } = buildRuntimeSpec(withCollectedOptions(await normalizeContract(doc)), readFileSync(file, "utf-8"));
  return { ...registrations, nodes, global, positional: registrations.options.some((o) => o.shadowedAt >= 0) };
}

describe.each([...new Set(CASES.map((c) => c.contract))])("引数の解析（%s）", (contract) => {
  const input = inputOf(contract);
  it.each(CASES.filter((c) => c.contract === contract))("$category: $argv", async ({ argv, expected }) => {
    expect(parseCommand(await input, "1.2.3", argv)).toEqual(expected);
  });
});

// value_name が ... で終わる option。commander は、同じ登録と argv に対する公開版 0.37.21（commander 14.0.3）の結果。
// values は handler に渡る option と位置引数、error は code。expected は公開版と異なる場合だけ書く。
type Outcome = { opts: Record<string, string[] | string>; args?: string[] } | { error: string };
const VARIADIC: Array<{ argv: string; commander: Outcome; expected?: Outcome }> = [
  { argv: "build --map a b", commander: { opts: { map: ["a", "b"] } } },
  // 位置引数を宣言するコマンドは、後ろの位置引数を option の値にしない。
  { argv: "load --map a file", commander: { error: "commander.missingArgument" }, expected: { opts: { map: ["a"] }, args: ["file"] } },
  { argv: "build --map=a b", commander: { error: "commander.excessArguments" } },
  { argv: "build --map a b --tag t", commander: { opts: { map: ["a", "b"], tag: "t" } } },
  { argv: "build -m a -1 -", commander: { opts: { map: ["a", "-1", "-"] } } },
  { argv: "build --stills a b", commander: { opts: { stills: ["a", "b"] } } },
  { argv: "build --stills=a --stills b", commander: { opts: { stills: ["a", "b"] } } },
  { argv: "review --check a b", commander: { opts: { check: ["a", "b"] } } },
  { argv: "review --check a reset", commander: { opts: { check: ["a", "reset"] } } },
];

describe("value_name が ... で終わる option", () => {
  const input = inputOf("../../fixtures/variadic-contract.yaml");
  it.each(VARIADIC)("$argv", async ({ argv, commander, expected = commander }) => {
    const parsed = parseCommand(await input, "1.2.3", argv.split(" "));
    const given = parsed.args.map((a) => a.value);
    expect(parsed.kind === "action"
      ? { opts: Object.fromEntries(parsed.opts.map((e) => [e.key, e.kind === "strings" ? e.strings : e.text])), ...(given.length > 0 && { args: given }) }
      : { error: parsed.errorCode }).toEqual(expected);
  });
});
