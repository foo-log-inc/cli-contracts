import { describe, it, expect } from "vitest";
import { contractDiagnostics, contractViolations, parseContractString, knownKeys, structureFailure, validateXAgent } from "../../src/contract-source.js";

const document = (command: Record<string, unknown> = {}) => ({
  cli_contracts: "0.1.0",
  info: { title: "T", version: "1.0.0" },
  command_sets: {
    tool: {
      commands: {
        run: { summary: "Run.", exits: { "0": { description: "OK." } }, ...command },
      },
    },
  },
});

describe("contractViolations", () => {
  it("accepts a document, a configuration and an x-agent that satisfy their Schemas", async () => {
    expect(await contractViolations("foo.log.contracts.cli.document", document())).toEqual([]);
    expect(await contractViolations("foo.log.contracts.cli.config", { version: "0.1.0" })).toEqual([]);
    expect(await contractViolations("foo.log.contracts.cli.document", document({ "x-agent": { risk_level: "low" } }))).toEqual([]);
  });

  it("reports a violation of the Schema at the position of the value", async () => {
    const violations = await contractViolations("foo.log.contracts.cli.document", { ...document(), info: { title: "", version: "1.0.0" } });
    expect(violations.map((v) => v.path)).toEqual(["/info/title"]);
  });

  it("reports the violation of a configuration", async () => {
    const violations = await contractViolations("foo.log.contracts.cli.config", { version: "0.1.0", input: { files: [] } });
    expect(violations.map((v) => v.path)).toEqual(["/input/files"]);
  });

  it("gives a violation the code and the severity that the Schema declares for it", async () => {
    const violations = await contractViolations("foo.log.contracts.cli.document", document({ "x-agent": { risk_level: "extreme" } }));
    expect(violations.map(({ path, code, severity }) => ({ path, code, severity }))).toEqual([
      { path: "/command_sets/tool/commands/run/x-agent/risk_level", code: "xagent-schema-error", severity: "error" },
    ]);
    const unknown = await contractViolations("foo.log.contracts.cli.document", document({ descriptio: "a" }));
    expect(unknown.map(({ path, code, severity }) => ({ path, code, severity }))).toEqual([
      { path: "/command_sets/tool/commands/run/descriptio", code: "unknown-key", severity: "warning" },
    ]);
  });

  it("reports a violation of an invariant with its code and severity, at the position of the item", async () => {
    const violations = await contractViolations("foo.log.contracts.cli.document", document({ arguments: [{ name: "a" }, { name: "a" }] }));
    expect(violations).toEqual([
      { path: "/command_sets/tool/commands/run/arguments/1", message: 'Duplicate argument name "a"', code: "duplicate-argument-name", severity: "error" },
    ]);
  });

  it("does not run the invariants on a value that has a violation of the Schema with the severity error", async () => {
    const violations = await contractViolations("foo.log.contracts.cli.document", document({ arguments: [{ name: "a" }, { name: "a" }], "x-agent": "text" }));
    expect(violations.map((v) => v.code)).toEqual(["xagent-invalid-type"]);
  });

  it("reports a value that is not an object at the root", async () => {
    for (const value of [null, "text", 1, []]) {
      expect((await contractViolations("foo.log.contracts.cli.document", value)).map((v) => v.path)).toEqual([""]);
    }
  });

  it("reports a number that is not finite, which a JSON document cannot hold", async () => {
    const violations = await contractViolations("foo.log.contracts.cli.document", document({ "x-meta": Number.POSITIVE_INFINITY }));
    expect(violations).toHaveLength(1);
    expect(violations[0]?.message).toMatch(/not finite/);
  });

  it("does not take the ID of the Instance for a violation of the structure", async () => {
    // The identity of a configuration is `version`, which the Schema allows to be empty.
    expect(await contractViolations("foo.log.contracts.cli.config", { version: "" })).toEqual([]);
  });

  it("fails for a Contract that has no binding", async () => {
    await expect(contractViolations("cli.unknown", {})).rejects.toThrow(/no binding/);
  });
});

describe("structureFailure", () => {
  it("is undefined for a value whose violations all have a code, which are diagnostics of the value", async () => {
    const value = document({ descriptio: "a", "x-agent": "text" });
    expect((await contractViolations("foo.log.contracts.cli.document", value)).map((v) => v.code)).toEqual(["xagent-invalid-type", "unknown-key"]);
    expect(await structureFailure("foo.log.contracts.cli.document", value)).toBeUndefined();
    expect(await structureFailure("foo.log.contracts.cli.document", { ...value, info: { title: "", version: "1.0.0" } })).toBe(
      "Schema validation failed:\n  /info/title: String is too short (0 < 1).",
    );
  });

  it("is undefined for a value that satisfies the Contract, and lists the violations otherwise", async () => {
    expect(await structureFailure("foo.log.contracts.cli.config", { version: "0.1.0" })).toBeUndefined();
    expect(await structureFailure("foo.log.contracts.cli.config", {})).toBe(
      'Schema validation failed:\n  (root): Instance does not have required property "version".',
    );
    expect(await structureFailure("foo.log.contracts.cli.config", { version: 1 })).toBe(
      "Schema validation failed:\n  /version: Instance type \"number\" is invalid. Expected \"string\".",
    );
  });
});

describe("contractDiagnostics", () => {
  it("reports the violations that have a code as diagnostics of the rule the code names", async () => {
    const value = document({
      descriptio: "a",
      streams: { stdout: { format: "jsonl", framing: { type: "ndjson" }, schema: {} } },
    });
    expect(await contractDiagnostics("foo.log.contracts.cli.document", { ...value, info: { title: "", version: "1.0.0" } })).toEqual([
      {
        path: "/command_sets/tool/commands/run/streams/stdout",
        message: 'Stream "stdout" has both "framing" and "schema"; use "item_schema" with framing',
        rule: "stream-schema-conflict",
        severity: "warning",
      },
      {
        path: "/command_sets/tool/commands/run/descriptio",
        message: 'Unknown key "descriptio" is not a recognized field and will be ignored. Did you mean "description"?',
        rule: "unknown-key",
        severity: "warning",
      },
    ]);
  });
});

describe("validateXAgent", () => {
  it("reports the violations of the Schema of an x-agent below the x-agent of the command at the base path", async () => {
    expect(await validateXAgent({ risk_level: "low" }, "/c")).toEqual([]);
    expect((await validateXAgent({ risk_level: "extreme" }, "/c")).map((v) => [v.path, v.rule])).toEqual([["/c/x-agent/risk_level", "xagent-schema-error"]]);
    expect((await validateXAgent({ dsl_task: "a", dsl_workflow: "b" }, "/c")).map((v) => [v.path, v.rule])).toEqual([["/c/x-agent", "xagent-schema-error"]]);
    expect(await validateXAgent("text", "/c")).toEqual([{ path: "/c/x-agent", message: "x-agent must be an object", rule: "xagent-invalid-type", severity: "error" }]);
  });

  it("reports the invariants of an x-agent that satisfies its Schema", async () => {
    expect(await validateXAgent({ risk_level: "high", side_effects: ["write"] }, "/c")).toEqual([
      { path: "/c/x-agent", message: 'risk_level is "high" but requires_confirmation is not true', rule: "xagent-high-risk-no-confirmation", severity: "warning" },
      { path: "/c/x-agent", message: "Command has side_effects but idempotent is not declared", rule: "xagent-side-effects-no-idempotent", severity: "warning" },
    ]);
  });
});

describe("knownKeys", () => {
  it("returns the property names of a definition of the Schema", () => {
    const keys = knownKeys("Option");
    expect(keys.has("name")).toBe(true);
    expect(keys.has("descriptio")).toBe(false);
  });

  it("fails for a definition that does not exist", () => {
    expect(() => knownKeys("NoSuchDefinition")).toThrow(/no definition/);
  });
});

it("文書に追加されるメンバーの衝突は選択された binding の位置で報告する", async () => {
  const input = JSON.stringify(document({ $name: "conflict" }));
  await expect(parseContractString(input)).rejects.toThrow(
    "member-conflict: the object at '/command_sets/tool/commands/run' already has the member '$name' that the binding #/instances/1 adds",
  );
});
