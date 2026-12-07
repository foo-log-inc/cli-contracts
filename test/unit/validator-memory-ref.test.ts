import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import _Ajv from "ajv";
import { parseContractFile, parseContractString, validateContract } from "../../src/contract-source.js";
import { validateMemoryRef } from "../../src/validator.js";

const Ajv = _Ajv.default ?? _Ajv;

const FIXTURES = resolve(import.meta.dirname, "../fixtures");

/** Validates a value against a definition of the document Schema (schemas/cli-contract.schema.json). */
function definitionAccepts(name: string, value: unknown): boolean {
  const schema = JSON.parse(
    readFileSync(resolve(import.meta.dirname, "../../schemas/cli-contract.schema.json"), "utf-8"),
  ) as { $defs: Record<string, unknown> };
  const ajv = new Ajv({ strict: false });
  return ajv.validate({ $ref: `#/$defs/${name}`, $defs: schema.$defs }, value) as boolean;
}

describe("memory_ref schema", () => {
  it("parses a valid contract with memory_ref", async () => {
    const doc = await parseContractFile(
      resolve(FIXTURES, "valid-contract-with-memory-ref.yaml"),
    );
    expect(doc.command_sets["test-tool"].commands.analyze.memory_ref).toEqual({
      input: true,
      output: true,
    });
  });

  it("validates MemoryRefSpec on commands", () => {
    expect(
      definitionAccepts("Command", {
        summary: "Test command",
        memory_ref: { input: true, output: true },
        exits: { "0": { description: "OK" } },
      }),
    ).toBe(true);
    expect(
      definitionAccepts("Command", {
        summary: "Test command",
        memory_ref: { input: "yes" },
        exits: { "0": { description: "OK" } },
      }),
    ).toBe(false);
  });

  it("accepts contracts without memory_ref", async () => {
    const doc = await parseContractFile(
      resolve(FIXTURES, "valid-contract.yaml"),
    );
    const result = await validateContract(doc);
    expect(result.valid).toBe(true);
    expect(result.error_count).toBe(0);
  });

  it("validates MemoryRef object shape", () => {
    expect(
      definitionAccepts("MemoryRef", {
        id: "mem://run/abc123",
        provider: "test-provider",
        compat: "v1",
        created_at: "2026-06-03T05:00:00Z",
        parent_run_id: "run-001",
      }),
    ).toBe(true);
    expect(definitionAccepts("MemoryRef", { id: "mem://run/abc123" })).toBe(false);
  });

  it("validates MemoryRefSpec independently", () => {
    expect(definitionAccepts("MemoryRefSpec", { input: true, output: false })).toBe(true);
    expect(definitionAccepts("MemoryRefSpec", { input: "yes" })).toBe(false);
  });
});

describe("validateMemoryRef", () => {
  it("validates command with memory_ref input and output", async () => {
    const doc = await parseContractFile(
      resolve(FIXTURES, "valid-contract-with-memory-ref.yaml"),
    );
    const cmd = doc.command_sets["test-tool"].commands.analyze;
    const diagnostics = validateMemoryRef(
      cmd,
      "/command_sets/test-tool/commands/analyze",
    );
    expect(diagnostics).toHaveLength(0);

    const result = await validateContract(doc);
    expect(result.valid).toBe(true);
    expect(result.error_count).toBe(0);
  });

  it("warns when memory_ref.output lacks side-effect declaration", async () => {
    const doc = await parseContractString(`
cli_contracts: 0.1.0
info:
  title: Memory Warn Test
  version: 1.0.0
command_sets:
  x:
    commands:
      run:
        summary: Run without effects.
        memory_ref:
          output: true
        exits:
          '0':
            description: OK.
`);
    const cmd = doc.command_sets.x.commands.run;
    const diagnostics = validateMemoryRef(cmd, "/command_sets/x/commands/run");
    expect(diagnostics).toHaveLength(1);
    expect(diagnostics[0].rule).toBe("memory-ref-output-no-side-effects");
    expect(diagnostics[0].severity).toBe("warning");
  });
});
