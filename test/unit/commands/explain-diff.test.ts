import { describe, it, expect } from "vitest";
import { resolve } from "node:path";
import { runExplainDiff } from "../../../src/commands/explain-diff.js";
import { InvalidArgsError } from "../../../src/commands/invalid-args.js";

const FIXTURES = resolve(import.meta.dirname, "../../fixtures");

describe("explain-diff command", () => {
  it("returns show-prompt result with diff explanation context", async () => {
    const result = await runExplainDiff(
      resolve(FIXTURES, "valid-contract.yaml"),
      resolve(FIXTURES, "valid-contract-with-xagent.yaml"),
      { showPrompt: true },
    );

    expect(typeof result).toBe("string");
    expect(result as string).toContain("Diff Explanation Request");
  });

  it("show-prompt context includes diff summary and changes", async () => {
    const result = await runExplainDiff(
      resolve(FIXTURES, "valid-contract.yaml"),
      resolve(FIXTURES, "valid-contract-with-xagent.yaml"),
      { showPrompt: true },
    );

    expect(typeof result).toBe("string");
    expect(result as string).toContain("Diff Summary");
    expect(result as string).toContain("Has breaking changes:");
    expect(result as string).toContain("Versions");
  });

  it("show-prompt context includes diff data", async () => {
    const result = await runExplainDiff(
      resolve(FIXTURES, "valid-contract.yaml"),
      resolve(FIXTURES, "valid-contract-with-xagent.yaml"),
      { showPrompt: true },
    );

    expect(typeof result).toBe("string");
    expect(result as string).toContain("Diff Explanation Request");
    expect(result as string).toContain("Diff Summary");
    expect(result as string).toContain("Changes");
  });

  it.each([
    ["old", undefined, resolve(FIXTURES, "valid-contract.yaml")],
    ["new", resolve(FIXTURES, "valid-contract.yaml"), undefined],
  ])("throws InvalidArgsError (exit 2) when the %s file is missing", async (_which, oldPath, newPath) => {
    const error = await runExplainDiff(oldPath, newPath, { showPrompt: true }).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(InvalidArgsError);
    expect((error as InvalidArgsError).exitCode).toBe(2);
  });
});
