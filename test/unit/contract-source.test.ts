import { describe, it, expect } from "vitest";
import { knownKeys, structureFailure, structureViolations, xagentViolations } from "../../src/contract-source.js";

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

describe("structureViolations", () => {
  it("accepts a document, a configuration and an x-agent that satisfy their Schemas", async () => {
    expect(await structureViolations("cli.document", document())).toEqual([]);
    expect(await structureViolations("cli.config", { version: "0.1.0" })).toEqual([]);
    expect(await structureViolations("cli.xagent", document({ "x-agent": { risk_level: "low" } }))).toEqual([]);
  });

  it("reports a violation of the Schema at the position of the value", async () => {
    const violations = await structureViolations("cli.document", { ...document(), info: { title: "", version: "1.0.0" } });
    expect(violations.map((v) => v.path)).toEqual(["/info/title"]);
  });

  it("reports the violation of a configuration", async () => {
    const violations = await structureViolations("cli.config", { version: "0.1.0", input: { files: [] } });
    expect(violations.map((v) => v.path)).toEqual(["/input/files"]);
  });

  it("checks only the x-agent of the commands by the Contract of x-agent", async () => {
    const violations = await structureViolations("cli.xagent", document({ "x-agent": { risk_level: "extreme" } }));
    expect(violations.map((v) => v.path)).toEqual(["/command_sets/tool/commands/run/x-agent/risk_level"]);
    // The Contract of the document does not declare x-agent: the same document satisfies it.
    expect(await structureViolations("cli.document", document({ "x-agent": { risk_level: "extreme" } }))).toEqual([]);
  });

  it("reports a value that is not an object at the root", async () => {
    for (const value of [null, "text", 1, []]) {
      expect((await structureViolations("cli.document", value)).map((v) => v.path)).toEqual([""]);
    }
  });

  it("reports a number that is not finite, which a JSON document cannot hold", async () => {
    const violations = await structureViolations("cli.document", document({ "x-meta": Number.POSITIVE_INFINITY }));
    expect(violations).toHaveLength(1);
    expect(violations[0]?.message).toMatch(/not finite/);
  });

  it("does not take the ID of the Instance for a violation of the structure", async () => {
    // The identity of a configuration is `version`, which the Schema allows to be empty.
    expect(await structureViolations("cli.config", { version: "" })).toEqual([]);
  });

  it("fails for a Contract that has no binding", async () => {
    await expect(structureViolations("cli.unknown", {})).rejects.toThrow(/no binding/);
  });
});

describe("structureFailure", () => {
  it("is undefined for a value that satisfies the Contract, and lists the violations otherwise", async () => {
    expect(await structureFailure("cli.config", { version: "0.1.0" })).toBeUndefined();
    expect(await structureFailure("cli.config", {})).toBe(
      'Schema validation failed:\n  (root): Instance does not have required property "version".',
    );
    expect(await structureFailure("cli.config", { version: 1 })).toBe(
      "Schema validation failed:\n  /version: Instance type \"number\" is invalid. Expected \"string\".",
    );
  });
});

describe("xagentViolations", () => {
  it("reports the violations of an x-agent at paths relative to the x-agent", async () => {
    expect(await xagentViolations({ risk_level: "low" })).toEqual([]);
    expect((await xagentViolations({ risk_level: "extreme" })).map((v) => v.path)).toEqual(["/risk_level"]);
    expect((await xagentViolations({ dsl_task: "a", dsl_workflow: "b" })).map((v) => v.path)).toEqual([""]);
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
