import { describe, it, expect } from "vitest";
import { resolve } from "node:path";
import _Ajv from "ajv";
import { runValidate } from "../../src/commands/validate.js";
import { runDiff } from "../../src/commands/diff.js";
import { schemas } from "../../src/generated/schemas.js";

const Ajv = _Ajv.default ?? _Ajv;

const FIXTURES = resolve(import.meta.dirname, "../fixtures");

/** Validates a value against a Schema of the components of cli-contract.yaml (src/generated/schemas.ts). */
function violations(name: keyof typeof schemas, value: unknown): unknown[] {
  const ajv = new Ajv({ strict: false, allErrors: true });
  ajv.validate(schemas[name], value);
  return ajv.errors ?? [];
}

describe("the stdout of validate and diff satisfies the Schemas of the Contract", () => {
  it("ValidateResult accepts the output for a valid Contract", async () => {
    const result = await runValidate([resolve(FIXTURES, "valid-contract.yaml")]);
    expect(violations("ValidateResult", JSON.parse(JSON.stringify(result)))).toEqual([]);
  });

  it("ValidateResult accepts the output that has errors", async () => {
    const result = await runValidate([resolve(FIXTURES, "invalid-contract.yaml")]);
    expect(violations("ValidateResult", JSON.parse(JSON.stringify(result)))).toEqual([]);
    expect(result.error_count).toBeGreaterThan(0);
    expect(result.error_count).toBe(result.errors.length);
  });

  it("ValidateResult rejects the camelCase names", () => {
    expect(
      violations("ValidateResult", { valid: true, errorCount: 0, warningCount: 0, errors: [], warnings: [] }),
    ).not.toEqual([]);
  });

  it("DiffResult accepts the output with changes", async () => {
    const result = await runDiff(resolve(FIXTURES, "valid-contract.yaml"), resolve(FIXTURES, "minimal-contract.yaml"));
    expect(result.changes.length).toBeGreaterThan(0);
    expect(violations("DiffResult", JSON.parse(JSON.stringify(result)))).toEqual([]);
  });

  it("DiffResult rejects the camelCase names", () => {
    expect(violations("DiffResult", { hasBreakingChanges: false, changes: [] })).not.toEqual([]);
  });
});
