import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import _Ajv from "ajv";
import { parseContractFile, parseContractString, validateContract } from "../../src/contract-source.js";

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

describe("memory_ref.output without a declaration of side effects (validateContract)", () => {
  const RULE = "memory-ref-output-no-side-effects";
  /** The rules of the warnings of a document whose one command has memory_ref.output and the members `command`. */
  const warningRules = async (command: Record<string, unknown>): Promise<string[]> => {
    const doc = await parseContractString(
      JSON.stringify({
        cli_contracts: "0.1.0",
        info: { title: "Memory", version: "1.0.0" },
        command_sets: { x: { commands: { run: { summary: "Run.", memory_ref: { output: true }, exits: { "0": { description: "OK." } }, ...command } } } },
      }),
    );
    return (await validateContract(doc)).warnings.map((w) => w.rule);
  };

  it("reports nothing for a command with memory_ref input and output and effects", async () => {
    const doc = await parseContractFile(resolve(FIXTURES, "valid-contract-with-memory-ref.yaml"));
    const result = await validateContract(doc);
    expect(result.valid).toBe(true);
    expect(result.error_count).toBe(0);
    expect(result.warnings.filter((w) => w.rule === RULE)).toEqual([]);
  });

  it("warns at memory_ref when memory_ref.output lacks a side-effect declaration", async () => {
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
    const result = await validateContract(doc);
    expect(result.valid).toBe(true);
    expect(result.warnings).toEqual([
      {
        path: "/command_sets/x/commands/run/memory_ref",
        message:
          "memory_ref.output is true but no side-effect declaration found; declare effects or x-agent side_effects for external memory store writes",
        rule: RULE,
        severity: "warning",
      },
    ]);
  });

  it("takes reads, writes, a network effect, a risk level or a description of the effects as a declaration", async () => {
    for (const effects of [
      { reads: [{ target: "a" }] },
      { writes: ["slot"] },
      { network: true },
      { network: {} },
      { risk_level: "low" },
      { description: "Writes the store." },
    ]) {
      // A list of slot names without artifact_slots is warned by slot-reference-without-artifact-slots, which is not the rule here.
      expect((await warningRules({ effects })).filter((w) => w === RULE), JSON.stringify(effects)).toEqual([]);
    }
  });

  it("takes side_effects or writes of the x-agent as a declaration", async () => {
    expect(await warningRules({ "x-agent": { side_effects: ["store"], idempotent: true } })).toEqual([]);
    expect((await warningRules({ "x-agent": { writes: ["store"] } })).filter((w) => w === RULE)).toEqual([]);
  });

  it("does not take empty lists, a network effect false or an empty description as a declaration", async () => {
    expect(await warningRules({ effects: { reads: [], writes: [], network: false, description: "" } })).toEqual([RULE]);
    expect(await warningRules({ "x-agent": { side_effects: [], writes: [] } })).toEqual([RULE]);
  });

  it("reports nothing when memory_ref.output is false", async () => {
    expect(await warningRules({ memory_ref: { output: false } })).toEqual([]);
  });
});
