/**
 * The references of a document through the entry (src/contract-source.ts): the check of the `$ref` and of the slot references
 * (the Relations of the Contracts foo.log.contracts.cli.document, foo.log.contracts.cli.document-local and foo.log.contracts.cli.command), the expansion of the `$ref` (resolveRefs),
 * the relative paths of a value read in a directory, and the order of the commands that duplicate-command-path
 * compares (the Instances of foo.log.contracts.cli.command, in the order of the document).
 */
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { parse as parseYaml } from "yaml";
import {
  parseContractFile,
  parseContractString,
  RefResolutionError,
  resolveRefs,
  validateContract,
} from "../../src/contract-source.js";
import type { CliContractsDocument } from "../../src/generated/contract-types.js";

const FIXTURES = resolve(import.meta.dirname, "../fixtures");
const REPO = resolve(import.meta.dirname, "../..");

/** A document with one command whose exits 0 and 2 write the schemas `stdout` and `stderr` (each a `$ref` or a value). */
function documentWith(stdout: unknown, stderr: unknown, components?: Record<string, unknown>): string {
  return JSON.stringify({
    cli_contracts: "0.1.0",
    info: { title: "Refs", version: "0.1.0" },
    command_sets: {
      x: {
        commands: {
          hello: {
            summary: "Hello.",
            exits: {
              "0": { description: "OK.", stdout: { format: "json", schema: stdout } },
              "2": { description: "Error.", stderr: { format: "json", schema: stderr } },
            },
          },
        },
      },
    },
    ...(components === undefined ? {} : { components }),
  });
}

const STDOUT_REF = "/command_sets/x/commands/hello/exits/0/stdout/schema/$ref";
const STDERR_REF = "/command_sets/x/commands/hello/exits/2/stderr/schema/$ref";

const unresolved = (ref: string, path: string) => ({ path, message: `Unresolved $ref "${ref}"`, rule: "unresolved-ref", severity: "error" });

describe("the $ref of a document (validateContract)", () => {
  it("reports each $ref whose target in the document has no value, at the $ref", async () => {
    const doc = await parseContractString(documentWith({ $ref: "#/components/schemas/Result" }, { $ref: "#/components/schemas/Error" }));
    const result = await validateContract(doc);
    expect(result.errors).toEqual([unresolved("#/components/schemas/Result", STDOUT_REF), unresolved("#/components/schemas/Error", STDERR_REF)]);
  });

  it("reports nothing when every target has a value", async () => {
    const doc = await parseContractString(
      documentWith({ $ref: "#/components/schemas/Result" }, { $ref: "#/components/schemas/Error" }, { schemas: { Result: { type: "object" }, Error: { type: "object" } } }),
    );
    expect((await validateContract(doc)).errors).toEqual([]);
  });

  it("reads a relative path of a value from the directory basePath, which holds no file of the value", async () => {
    // The value of test/fixtures/contract-with-external-ref.yaml, which refers to ./external-components.yaml#/schemas/AuditResult.
    const value = parseYaml(readFileSync(resolve(FIXTURES, "contract-with-external-ref.yaml"), "utf-8")) as CliContractsDocument;
    const ref = "./external-components.yaml#/schemas/AuditResult";
    const at = "/command_sets/audit/commands/run/exits/0/stdout/schema/$ref";

    expect((await validateContract(value, { basePath: FIXTURES })).errors).toEqual([]);
    // The same value read in a directory without the file.
    expect((await validateContract(value, { basePath: resolve(FIXTURES, "templates") })).errors).toEqual([unresolved(ref, at)]);
  });

  it("reads the files of node_modules that the contract of the repository refers to, from the directory basePath", async () => {
    const value = parseYaml(readFileSync(resolve(REPO, "cli-contract.yaml"), "utf-8")) as CliContractsDocument;
    const external = JSON.stringify(value).match(/node_modules\/agent-contracts\/dsl_base\/components\.yaml#/g) ?? [];
    expect(external).toHaveLength(14);

    expect((await validateContract(value, { basePath: REPO })).errors).toEqual([]);
    const elsewhere = (await validateContract(value, { basePath: FIXTURES })).errors;
    expect(elsewhere).toHaveLength(14);
    expect(elsewhere.every((e) => e.rule === "unresolved-ref" && e.message.includes("node_modules/agent-contracts/dsl_base/components.yaml#"))).toBe(true);
  });

  it("checks only the $ref in the document with resolveExternalRefs false", async () => {
    const doc = await parseContractString(documentWith({ $ref: "./missing.yaml#/X" }, { $ref: "#/components/schemas/Missing" }));
    expect((await validateContract(doc)).errors).toEqual([unresolved("./missing.yaml#/X", STDOUT_REF), unresolved("#/components/schemas/Missing", STDERR_REF)]);
    expect((await validateContract(doc, { resolveExternalRefs: false })).errors).toEqual([unresolved("#/components/schemas/Missing", STDERR_REF)]);
  });

  it("reads a relative path of a contract file from the directory of the file", async () => {
    const doc = await parseContractFile(resolve(FIXTURES, "contract-with-external-ref.yaml"));
    expect((await validateContract(doc, { basePath: FIXTURES })).errors).toEqual([]);
  });
});

describe("the slot references of the effects of a command (validateContract)", () => {
  const document = (effects: unknown, slots?: Record<string, unknown>) =>
    parseContractString(
      JSON.stringify({
        cli_contracts: "0.1.0",
        info: { title: "Slots", version: "0.1.0" },
        ...(slots === undefined ? {} : { artifact_slots: slots }),
        command_sets: { t: { commands: { a: { summary: "A.", effects, exits: { "0": { description: "OK." } } } } } },
      }),
    );
  const undefinedSlot = (slot: string, path: string) => ({ path, message: `Slot reference "${slot}" not found in artifact_slots`, rule: "undefined-slot-reference", severity: "error" });

  it("reports each slot name of reads and writes that artifact_slots does not declare, at its element", async () => {
    const doc = await document({ reads: ["in", "gone"], writes: ["missing", "out"] }, { in: { direction: "read" }, out: { direction: "write" } });
    const result = await validateContract(doc);
    expect(result.errors).toEqual([
      undefinedSlot("gone", "/command_sets/t/commands/a/effects/reads/1"),
      undefinedSlot("missing", "/command_sets/t/commands/a/effects/writes/0"),
    ]);
  });

  it("does not take the targets of reads and writes written as objects as slot names", async () => {
    const doc = await document({ reads: [{ target: "gone" }] }, { in: { direction: "read" } });
    expect((await validateContract(doc)).errors).toEqual([]);
  });

  it("warns that a document without artifact_slots uses slot names, and reports no slot as missing", async () => {
    const doc = await document({ reads: ["in"] });
    const result = await validateContract(doc);
    expect(result.errors).toEqual([]);
    expect(result.warnings.map((w) => w.rule)).toEqual(["slot-reference-without-artifact-slots"]);
  });

  it("warns at the effects for slot names in writes, and not for reads and writes written as objects or empty", async () => {
    const warnings = async (effects: unknown) => (await validateContract(await document(effects))).warnings;
    expect(await warnings({ reads: [], writes: ["out"] })).toEqual([
      {
        path: "/command_sets/t/commands/a/effects",
        message: "Effects use slot references but artifact_slots is not declared on the document",
        rule: "slot-reference-without-artifact-slots",
        severity: "warning",
      },
    ]);
    expect(await warnings({ reads: [{ target: "in" }], writes: [] })).toEqual([]);
  });
});

describe("resolveRefs", () => {
  it("replaces a $ref in the document by its target", async () => {
    const doc = await parseContractString(documentWith({ $ref: "#/components/schemas/Result" }, { type: "object" }, { schemas: { Result: { type: "object", required: ["status"] } } }));
    const resolved = resolveRefs(doc);
    expect(resolved.command_sets.x.commands.hello.exits["0"].stdout?.schema).toEqual({ type: "object", required: ["status"] });
  });

  it("reads a relative path from the directory basePath", async () => {
    const doc = await parseContractFile(resolve(FIXTURES, "contract-with-external-ref.yaml"));
    const external = parseYaml(readFileSync(resolve(FIXTURES, "external-components.yaml"), "utf-8")) as { schemas: { AuditResult: unknown } };
    const resolved = resolveRefs(doc, { basePath: FIXTURES });
    expect(resolved.command_sets.audit.commands.run.exits["0"].stdout?.schema).toEqual(external.schemas.AuditResult);
    expect(() => resolveRefs(doc, { basePath: resolve(FIXTURES, "templates") })).toThrow(RefResolutionError);
  });

  it("throws RefResolutionError on a cyclic $ref and on a $ref whose target has no value", async () => {
    const cyclic = await parseContractString(
      documentWith({ $ref: "#/components/schemas/A" }, { type: "object" }, { schemas: { A: { $ref: "#/components/schemas/B" }, B: { $ref: "#/components/schemas/A" } } }),
    );
    expect(() => resolveRefs(cyclic)).toThrow(RefResolutionError);
    const missing = await parseContractString(documentWith({ $ref: "#/components/schemas/Missing" }, { type: "object" }));
    expect(() => resolveRefs(missing)).toThrow(RefResolutionError);
  });
});

describe("the order of the commands of duplicate-command-path", () => {
  // The name order (code point order) of the two commands is w, x.y.z; each test writes them in one of the two orders.
  const document = (order: string[]) => {
    const commands: Record<string, unknown> = {
      "x.y.z": { summary: "A.", exits: { "0": { description: "OK." } } },
      w: { summary: "B.", path: ["x", "y", "z"], exits: { "0": { description: "OK." } } },
    };
    return parseContractString(
      JSON.stringify({
        cli_contracts: "0.1.0",
        info: { title: "Order", version: "0.1.0" },
        command_sets: { s: { commands: Object.fromEntries(order.map((name) => [name, commands[name]])) } },
      }),
    );
  };
  const duplicate = (reported: string, first: string) => ({
    path: `/command_sets/s/commands/${reported}`,
    message: `Duplicate command path "x y z" (conflicts with "${first}")`,
    rule: "duplicate-command-path",
    severity: "error",
  });

  it("reports the command that the document writes later (the name order differs from the order of the document)", async () => {
    expect((await validateContract(await document(["x.y.z", "w"]))).errors).toEqual([duplicate("w", "x.y.z")]);
  });

  it("reports the command that the document writes later (the name order is the order of the document)", async () => {
    expect((await validateContract(await document(["w", "x.y.z"]))).errors).toEqual([duplicate("x.y.z", "w")]);
  });
});
