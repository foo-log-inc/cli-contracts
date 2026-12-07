import { describe, it, expect } from "vitest";
import { resolve } from "node:path";
import { parseContractFile, parseContractString, validateContract } from "../../src/contract-source.js";
import type { CliContractsDocument } from "../../src/generated/contract-types.js";

const FIXTURES = resolve(import.meta.dirname, "../fixtures");

describe("effects validation", () => {
  it("validates a contract with effects without errors", async () => {
    const doc = await parseContractFile(
      resolve(FIXTURES, "valid-contract-with-effects.yaml"),
    );
    const result = await validateContract(doc);
    expect(result.valid).toBe(true);
    expect(result.error_count).toBe(0);
  });

  it("parses option-level effects correctly", async () => {
    const doc = await parseContractFile(
      resolve(FIXTURES, "valid-contract-with-effects.yaml"),
    );
    const lintCmd = doc.command_sets["effects-cli"].commands.lint;
    const fixOpt = lintCmd.options?.find((o) => o.name === "fix");
    expect(fixOpt?.effects).toBeDefined();
    expect(fixOpt?.effects?.risk_level).toBe("medium");
    expect(fixOpt?.effects?.writes).toHaveLength(1);
  });

  it("parses command-level effects correctly", async () => {
    const doc = await parseContractFile(
      resolve(FIXTURES, "valid-contract-with-effects.yaml"),
    );
    const buildCmd = doc.command_sets["effects-cli"].commands.build;
    expect(buildCmd.effects).toBeDefined();
    expect(buildCmd.effects?.risk_level).toBe("low");
    expect(buildCmd.effects?.writes).toHaveLength(1);
  });

  it("parses env sensitive attribute", async () => {
    const doc = await parseContractFile(
      resolve(FIXTURES, "valid-contract-with-effects.yaml"),
    );
    const env = doc.command_sets["effects-cli"].env!;
    expect(env.OPENAI_API_KEY.sensitive).toBe(true);
    expect(env.LOG_LEVEL.sensitive).toBeUndefined();
  });
});

describe("x-agent deprecation warnings", () => {
  it("warns when deprecated x-agent fields co-exist with effects", async () => {
    const doc = await parseContractString(`
cli_contracts: 0.1.0
info:
  title: Test
  version: 1.0.0
command_sets:
  x:
    commands:
      lint:
        summary: Lint files.
        options:
          - name: fix
            schema: { type: boolean }
            effects:
              risk_level: medium
              writes:
                - target: "source files"
                  overwrite: true
        exits:
          '0':
            description: OK.
        x-agent:
          risk_level: low
          side_effects: [file_write]
          sideEffectNote: "only when --fix"
          idempotent: true
`);
    const result = await validateContract(doc);
    const deprecationWarnings = result.warnings.filter(
      (w) => w.rule === "xagent-deprecated-field",
    );
    expect(deprecationWarnings.length).toBeGreaterThanOrEqual(2);
    const fields = deprecationWarnings.map((w) => {
      const match = w.path.match(/x-agent\/(.+)$/);
      return match?.[1];
    });
    expect(fields).toContain("risk_level");
    expect(fields).toContain("side_effects");
  });

  it("does not warn for non-derivable x-agent fields", async () => {
    const doc = await parseContractString(`
cli_contracts: 0.1.0
info:
  title: Test
  version: 1.0.0
command_sets:
  x:
    commands:
      lint:
        summary: Lint files.
        options:
          - name: fix
            schema: { type: boolean }
            effects:
              risk_level: medium
        exits:
          '0':
            description: OK.
        x-agent:
          recommended_before_use:
            - "Run without --fix first"
`);
    const result = await validateContract(doc);
    const deprecationWarnings = result.warnings.filter(
      (w) => w.rule === "xagent-deprecated-field",
    );
    expect(deprecationWarnings).toHaveLength(0);
  });

  it("warns when x-agent.idempotent is used with effects", async () => {
    const doc = await parseContractString(`
cli_contracts: 0.1.0
info:
  title: Test
  version: 1.0.0
command_sets:
  x:
    commands:
      generate:
        summary: Generate files.
        effects:
          writes:
            - target: "output files"
              idempotent: true
        exits:
          '0':
            description: OK.
        x-agent:
          idempotent: true
`);
    const result = await validateContract(doc);
    const deprecationWarnings = result.warnings.filter(
      (w) => w.rule === "xagent-deprecated-field",
    );
    expect(deprecationWarnings).toHaveLength(1);
    expect(deprecationWarnings[0].path).toContain("idempotent");
  });

  it("errors when x-agent.risk_level contradicts effects derivation", async () => {
    const doc = await parseContractString(`
cli_contracts: 0.1.0
info:
  title: Test
  version: 1.0.0
command_sets:
  x:
    commands:
      deploy:
        summary: Deploy app.
        effects:
          risk_level: high
        exits:
          '0':
            description: OK.
        x-agent:
          risk_level: low
`);
    const result = await validateContract(doc);
    const contradictions = result.errors.filter(
      (e) => e.rule === "xagent-effects-contradiction",
    );
    expect(contradictions).toHaveLength(1);
    expect(contradictions[0].message).toContain('"low"');
    expect(contradictions[0].message).toContain('"high"');
  });

  it("no contradiction error when x-agent.risk_level matches", async () => {
    const doc = await parseContractString(`
cli_contracts: 0.1.0
info:
  title: Test
  version: 1.0.0
command_sets:
  x:
    commands:
      build:
        summary: Build project.
        effects:
          risk_level: low
        exits:
          '0':
            description: OK.
        x-agent:
          risk_level: medium
`);
    const result = await validateContract(doc);
    const contradictions = result.errors.filter(
      (e) => e.rule === "xagent-effects-contradiction",
    );
    expect(contradictions).toHaveLength(0);
  });
});

/** A document whose one command (at /command_sets/s/commands/c) has the members of `command`, besides a summary and an exit. */
function documentWith(command: Record<string, unknown>): CliContractsDocument {
  return {
    cli_contracts: "1.0",
    info: { title: "t", version: "1.0.0" },
    command_sets: { s: { commands: { c: { summary: "Test", exits: { "0": { description: "OK." } }, ...command } } } },
  } as CliContractsDocument;
}

const COMMAND = "/command_sets/s/commands/c";

describe("xagent-deprecated-field", () => {
  const deprecated = [
    "risk_level",
    "side_effects",
    "sideEffectNote",
    "requires_confirmation",
    "requiresConfirmationWhen",
    "dangerousOptions",
    "safe_dry_run_option",
    "requires_network",
    "requires_secrets",
    "reads",
    "writes",
    "idempotent",
    "idempotent_note",
  ];
  const xAgent = {
    risk_level: "low",
    side_effects: ["file_write"],
    sideEffectNote: "only with --fix",
    requires_confirmation: false,
    requiresConfirmationWhen: "always",
    dangerousOptions: ["force"],
    safe_dry_run_option: "--dry-run",
    requires_network: true,
    requires_secrets: ["API_KEY"],
    reads: ["config"],
    writes: ["output"],
    idempotent: true,
    idempotent_note: "same input same output",
  };

  it("flags each of the 13 deprecated fields at its position when the command declares effects", async () => {
    const result = await validateContract(documentWith({ effects: { risk_level: "low" }, "x-agent": xAgent }));
    const diags = result.warnings.filter((d) => d.rule === "xagent-deprecated-field");
    expect(diags.map((d) => d.path).sort()).toEqual(deprecated.map((f) => `${COMMAND}/x-agent/${f}`).sort());
    expect(diags.find((d) => d.path.endsWith("/sideEffectNote"))?.message).toBe(
      "x-agent.sideEffectNote is deprecated when effects are declared; use effects.writes[].description instead",
    );
    expect(result.errors).toEqual([]);
  });

  it("flags them when only an option declares effects", async () => {
    const result = await validateContract(documentWith({ options: [{ name: "f", effects: { risk_level: "low" } }], "x-agent": xAgent }));
    expect(result.warnings.filter((d) => d.rule === "xagent-deprecated-field")).toHaveLength(13);
  });

  it("does not flag them when no effects are declared", async () => {
    const result = await validateContract(documentWith({ "x-agent": xAgent }));
    expect(result.warnings.filter((d) => d.rule === "xagent-deprecated-field")).toEqual([]);
  });

  it("does not flag the fields that are not deprecated", async () => {
    const result = await validateContract(
      documentWith({
        effects: { risk_level: "low" },
        "x-agent": { recommended_before_use: ["check first"], rollback: { supported: true }, human_review: { required: false } },
      }),
    );
    expect(result.warnings.filter((d) => d.rule === "xagent-deprecated-field")).toEqual([]);
  });
});

describe("xagent-effects-contradiction", () => {
  it("detects an x-agent risk level below the risk level of the effects of an option", async () => {
    const result = await validateContract(
      documentWith({
        options: [{ name: "force", schema: { type: "boolean" }, effects: { risk_level: "high" } }],
        "x-agent": { risk_level: "low" },
      }),
    );
    expect(result.errors.filter((d) => d.rule === "xagent-effects-contradiction")).toEqual([
      {
        path: `${COMMAND}/x-agent/risk_level`,
        message: 'x-agent.risk_level "low" contradicts effects-derived risk_level "high"',
        rule: "xagent-effects-contradiction",
        severity: "error",
      },
    ]);
  });
});

// The Schema of the document reports an x-agent that is not an object; the invariants (the check of the deprecated fields among them)
// do not run on a document that has an error of its Schema, so none of them reads the members of such a value.
describe("an x-agent that is not an object on a command with effects", () => {
  for (const [name, value] of [
    ["a string", "text"],
    ["a number", 1],
    ["an array", ["risk_level"]],
  ] as const) {
    for (const [where, effects] of [
      ["the command", { effects: { risk_level: "low" } }],
      ["an option", { options: [{ name: "f", effects: { risk_level: "low" } }] }],
    ] as const) {
      it(`reports xagent-invalid-type only, without throwing (${name}, effects on ${where})`, async () => {
        const result = await validateContract(documentWith({ ...effects, "x-agent": value }));
        expect([...result.errors, ...result.warnings]).toEqual([
          { path: `${COMMAND}/x-agent`, message: "x-agent must be an object", rule: "xagent-invalid-type", severity: "error" },
        ]);
      });
    }
  }

  it("reports xagent-invalid-type only for a parsed text, without throwing", async () => {
    const doc = await parseContractString(`
cli_contracts: "1.0"
info:
  title: T
  version: "1.0.0"
command_sets:
  s:
    commands:
      c:
        summary: Test
        effects:
          risk_level: low
        x-agent: text
        exits:
          "0":
            description: OK.
`);
    const result = await validateContract(doc);
    expect([...result.errors, ...result.warnings].map((d) => [d.rule, d.path])).toEqual([["xagent-invalid-type", `${COMMAND}/x-agent`]]);
  });
});
