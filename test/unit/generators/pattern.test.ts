import { describe, it, expect } from "vitest";
import { bind } from "../../../src/bc/cli-program.js";
import type { Invocation, NodeSpec } from "../../../src/bc/cli-program.js";
import { compilePattern, PatternError } from "../../../src/generators/pattern.js";

// The automaton a pattern is compiled into, run by the CliProgram behaviors,
// decides as `new RegExp(pattern, "u").test(value)` does.

const behaviors = bind({});

/** Whether the program accepts `value` for an argument whose schema has the pattern. */
function accepts(pattern: string, value: string): boolean {
  const node: NodeSpec = {
    path: "",
    name: "tool",
    options: [],
    initial: [],
    arguments: [{ name: "value", required: true, variadic: false, hasChoices: false, choices: [], patterns: [compilePattern(pattern)], mustExist: false, integer: false, number: false, minimum: "", maximum: "", exclusiveMinimum: "", exclusiveMaximum: "" }],
    children: [],
    defaultCommand: "",
    helpCommand: "",
    helpShort: "-h",
    helpLong: "--help",
    action: "command",
    commandId: "tool",
    llm: false,
    introspect: false,
    help: "",
    optionSuggestions: [],
    commandSuggestions: [],
    digitShortOption: false,
    constraints: [],
  };
  const inv = behaviors.parseInvocation!({ tree: [node], levels: [0n], version: "0.0.0", argv: ["--", value] }) as unknown as Invocation;
  return inv.kind === "run";
}

const CASES: Array<[string, string[]]> = [
  ["^projects/[a-z0-9-]{1,32}/(dev|stg|pro)/[a-z0-9-]{1,64}$", ["projects/a/dev/b", "projects/a/dev/", "projects//dev/b", "projects/a/prod/b", "xprojects/a/dev/b", "projects/a/dev/b/c", `projects/${"a".repeat(32)}/stg/b`, `projects/${"a".repeat(33)}/stg/b`]],
  ["b", ["", "b", "abc", "a"]],
  ["^$", ["", "a"]],
  ["", ["", "x"]],
  ["a|^b|c$", ["a", "xa", "b", "xb", "c", "cx", "xc"]],
  ["^(?:ab)*$", ["", "ab", "abab", "aba", "ba"]],
  ["^a{2,3}$", ["a", "aa", "aaa", "aaaa"]],
  ["^a{2,}b?$", ["a", "aa", "aaaaab", "aab", "abb"]],
  ["^a+?b*?$", ["a", "ab", "b", "aabb"]],
  ["^(a*)*$", ["", "aaa", "ab"]],
  ["^.$", ["a", "\n", "\r", " ", "😀", "ab", ""]],
  ["^[^a-c]$", ["a", "d", "😀", "\n"]],
  ["^\\d+\\.\\d{2}$", ["1.00", "12.5", "١.٠٠", "a.bc"]],
  ["^\\w+\\s\\S$", ["ab c", "ab\tc", "ab　c", "ab  c", "é c"]],
  ["^[\\D\\s]$", ["a", "1", " "]],
  ["^[\\w-]+$", ["a-b_c", "a b"]],
  ["^\\u00e9\\x41\\u{1F600}\\uD83D\\uDE00$", ["éA😀😀", "éA😀"]],
  ["^[\\u{1F600}-\\u{1F64F}]$", ["😀", "🙏", "a"]],
  ["^\\^\\$\\.\\*\\+\\?\\(\\)\\[\\]\\{\\}\\|\\/\\\\$", ["^$.*+?()[]{}|/\\"]],
  ["^[\\-\\]\\\\\\b]$", ["-", "]", "\\", "\b", "b"]],
  ["^(?<year>\\d{4})-(\\d{2})$", ["2026-12", "26-12"]],
  ["^\\cJ\\0$", ["\n\0", "\n"]],
  ["[^]", ["", "a"]],
  ["^[]$", ["", "a"]],
];

describe("compilePattern", () => {
  for (const [pattern, values] of CASES) {
    it(`matches as RegExp(${JSON.stringify(pattern)}, "u").test does`, () => {
      const regexp = new RegExp(pattern, "u");
      expect(values.map((v) => [v, accepts(pattern, v)])).toEqual(values.map((v) => [v, regexp.test(v)]));
    });
  }

  it("fails for what the generated program does not match", () => {
    for (const pattern of ["(a)\\1", "(?=a)", "(?!a)", "(?<=a)b", "(?<!a)b", "\\bword", "\\p{L}", "\\k<n>", "[\\d-z]", "\\uD800", "a{1001}", "a{3,2}", "a**", "(a", "a)", "\\q"]) {
      expect(() => compilePattern(pattern), pattern).toThrow(PatternError);
    }
  });
});
