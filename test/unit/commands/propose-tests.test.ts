import { describe, it, expect } from "vitest";
import { resolve } from "node:path";
import { runProposeTests } from "../../../src/commands/propose-tests.js";
import { ContractValidationError } from "../../../src/commands/validated-contract.js";

const FIXTURES = resolve(import.meta.dirname, "../../fixtures");

describe("propose-tests command", () => {
  it("returns show-prompt result with test proposal context", async () => {
    const result = await runProposeTests(
      [resolve(FIXTURES, "valid-contract.yaml")],
      { showPrompt: true },
    );

    expect(typeof result).toBe("string");
    expect(result as string).toContain("Test Case Proposal Request");
  });

  it("show-prompt context includes command details", async () => {
    const result = await runProposeTests(
      [resolve(FIXTURES, "valid-contract.yaml")],
      { showPrompt: true },
    );

    expect(typeof result).toBe("string");
    expect(result as string).toContain("Test Case Proposal Request");
    expect(result as string).toContain("users.import");
    expect(result as string).toContain("Exit codes:");
  });

  it("show-prompt context includes x-agent and file contract details", async () => {
    const result = await runProposeTests(
      [resolve(FIXTURES, "valid-contract-with-xagent.yaml")],
      { showPrompt: true },
    );

    expect(typeof result).toBe("string");
    expect(result as string).toContain("safe-read");
    expect(result as string).toContain("dangerous-write");
    expect(result as string).toContain("x-agent:");
  });

  it("throws ContractValidationError (exit code 3) for invalid contract", async () => {
    const error = await runProposeTests(
      [resolve(FIXTURES, "invalid-contract.yaml")],
      { showPrompt: true },
    ).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ContractValidationError);
    expect((error as ContractValidationError).exitCode).toBe(3);
    expect((error as ContractValidationError).validation.valid).toBe(false);
  });

  it("accepts --file option override", async () => {
    const result = await runProposeTests(
      ["nonexistent.yaml"],
      {
        file: resolve(FIXTURES, "valid-contract.yaml"),
        showPrompt: true,
      },
    );

    expect(typeof result).toBe("string");
  });
});
