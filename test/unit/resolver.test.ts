/**
 * The composition of a contract document with the documents its `extends` names, through the entry (src/contract-source.ts):
 * resolveContractFile and parseContractFile for a file, parseContractString for a text. The composition is ssot-contracts
 * `resolveInstance` with the `compose` of the binding of foo.log.contracts.cli.document (contracts/bindings.yaml).
 */
import { describe, it, expect } from "vitest";
import { resolve } from "node:path";
import {
  ParseError,
  parseContractFile,
  parseContractString,
  resolveContractFile,
  ResolveError,
  validateContract,
} from "../../src/contract-source.js";
import { runDiff } from "../../src/commands/diff.js";

const FIXTURES = resolve(import.meta.dirname, "../fixtures");
const BASE = resolve(FIXTURES, "base-contract.yaml");

/** A text that extends the base fixture (by its absolute path) with `body` (YAML of the members besides `extends`). */
const overBase = (body: string): string => `extends: ${BASE}\n${body}`;

/** The message of the error a promise rejects with. */
async function rejection(promise: Promise<unknown>): Promise<Error> {
  try {
    await promise;
  } catch (error) {
    return error as Error;
  }
  throw new Error("the promise was fulfilled");
}

describe("the merge of a document over the documents its extends names", () => {
  it("deep merges the commands of a command set and drops extends", async () => {
    const doc = await parseContractString(
      overBase(`
command_sets:
  base-cli:
    commands:
      hello:
        summary: Hello custom.
      bye:
        summary: Bye.
        exits:
          '0':
            description: OK.
`),
    );
    const commands = doc.command_sets["base-cli"].commands;
    expect(Object.keys(commands)).toEqual(["hello", "goodbye", "bye"]);
    expect(commands.hello).toEqual({ summary: "Hello custom.", exits: { "0": { description: "Success." } } });
    expect(doc).not.toHaveProperty("extends");
  });

  it("replaces the scalars of the document and keeps the other members of info", async () => {
    const doc = await parseContractString(overBase("cli_contracts: 0.2.0\ninfo:\n  title: B\n"));
    expect(doc.cli_contracts).toBe("0.2.0");
    expect(doc.info).toEqual({ title: "B", version: "1.0.0", description: "Base contract for extends tests." });
  });

  it("appends to an array with $append and replaces it with $replace", async () => {
    const appended = await resolveContractFile(resolve(FIXTURES, "overlay-append-contract.yaml"));
    expect(appended.document.command_sets["base-cli"].global_options).toEqual([
      { name: "verbose", aliases: ["v"], description: "Enable verbose output." },
    ]);
    const replaced = await parseContractString(
      overBase("command_sets:\n  base-cli:\n    global_options:\n      $replace:\n        - name: quiet\n"),
    );
    expect(replaced.command_sets["base-cli"].global_options).toEqual([{ name: "quiet" }]);
  });

  it("rejects a merge operator in a document without extends (operator-without-extends)", async () => {
    const error = await rejection(
      parseContractString(`
cli_contracts: 0.1.0
info: { title: A, version: '1' }
command_sets:
  cli:
    commands:
      hello: { summary: Hello., exits: { '0': { description: OK. } } }
    global_options:
      $append: [{ name: verbose }]
`),
    );
    expect(error).toBeInstanceOf(ParseError);
    expect(error.message).toMatch(/operator-without-extends/);
  });

  it("rejects two merge operators in one object (operator-conflict)", async () => {
    const error = await rejection(
      parseContractString(overBase("command_sets:\n  base-cli:\n    global_options:\n      $append: [{ name: a }]\n      $replace: [{ name: b }]\n")),
    );
    expect(error).toBeInstanceOf(ParseError);
    expect(error.message).toMatch(/operator-conflict/);
  });

  it("rejects an extends that is neither a file name nor an array of file names (extends-format)", async () => {
    const error = await rejection(parseContractString("extends: 5\ncli_contracts: 0.1.0\n"));
    expect(error).toBeInstanceOf(ParseError);
    expect(error.message).toMatch(/extends-format/);
  });
});

describe("resolveContractFile", () => {
  it("merges overlay onto base contract", async () => {
    const result = await resolveContractFile(resolve(FIXTURES, "overlay-contract.yaml"));
    expect(result.document.info.title).toBe("Overlay CLI");
    expect(result.document.info.description).toBe("Base contract for extends tests.");
    expect(result.document.command_sets["base-cli"].commands.hello.summary).toBe("Say hello (customized).");
    expect(result.document.command_sets["base-cli"].commands).toHaveProperty("goodbye");
    expect(result.document.command_sets["base-cli"].commands).toHaveProperty("greet");
    expect(result.sourcePath).toBe(resolve(FIXTURES, "overlay-contract.yaml"));
    expect(result.basePaths).toEqual([BASE]);
  });

  it("supports chained extends, the ancestors first in basePaths", async () => {
    const result = await resolveContractFile(resolve(FIXTURES, "chain-overlay-contract.yaml"));
    const cmds = result.document.command_sets["chain-cli"].commands;
    expect(Object.keys(cmds)).toEqual(["root", "mid", "top"]);
    expect(result.document.info.title).toBe("Chain Overlay");
    expect(result.basePaths).toEqual([
      resolve(FIXTURES, "chain-base-contract.yaml"),
      resolve(FIXTURES, "chain-mid-contract.yaml"),
    ]);
  });

  it("gives no basePaths for a document without extends", async () => {
    const result = await resolveContractFile(BASE);
    expect(result.basePaths).toEqual([]);
    expect(result.document.info.title).toBe("Base CLI");
  });

  it("detects circular extends (extends-cycle)", async () => {
    const error = await rejection(resolveContractFile(resolve(FIXTURES, "circular-a-contract.yaml")));
    expect(error).toBeInstanceOf(ResolveError);
    expect(error.message).toMatch(/extends-cycle: circular extends: .*circular-a-contract\.yaml -> .*circular-b-contract\.yaml -> .*circular-a-contract\.yaml/);
  });

  it("reports a missing file and a missing base as ResolveError", async () => {
    const missing = await rejection(resolveContractFile(resolve(FIXTURES, "nonexistent.yaml")));
    expect(missing).toBeInstanceOf(ResolveError);
    expect(missing.message).toMatch(/instance-file-missing/);
  });

  it("reports a document that is not a mapping as a failure of the Schema at the root", async () => {
    const error = await rejection(parseContractString("just a string"));
    expect(error).toBeInstanceOf(ParseError);
    expect(error.message).toMatch(/^<string>: Schema validation failed:\n {2}\(root\): an Instance must be a YAML mapping/);
  });

  it("reports a structural failure of the composed document", async () => {
    const error = await rejection(parseContractString(overBase("info:\n  version: 2\n")));
    expect(error).toBeInstanceOf(ParseError);
    expect(error.message).toMatch(/Schema validation failed:\n {2}\/info\/version: /);
  });
});

describe("parseContractFile with extends", () => {
  it("returns resolved document", async () => {
    const doc = await parseContractFile(resolve(FIXTURES, "overlay-contract.yaml"));
    expect(doc.command_sets["base-cli"].commands).toHaveProperty("greet");
    expect(doc.command_sets["base-cli"].commands).toHaveProperty("goodbye");
  });

  it("validates resolved contract", async () => {
    const doc = await parseContractFile(resolve(FIXTURES, "overlay-contract.yaml"));
    const result = await validateContract(doc, { basePath: FIXTURES });
    expect(result.valid).toBe(true);
  });
});

describe("parseContractString with extends", () => {
  it("composes the text like a file: an absolute path names the base on the disk", async () => {
    const doc = await parseContractString(
      overBase(`
cli_contracts: 0.1.0
info:
  title: Inline Overlay
  version: 3.0.0
command_sets:
  base-cli:
    commands:
      extra:
        summary: Extra command.
        exits:
          '0':
            description: Success.
`),
      BASE,
    );
    expect(doc.info.title).toBe("Inline Overlay");
    expect(Object.keys(doc.command_sets["base-cli"].commands)).toEqual(["hello", "goodbye", "extra"]);
  });

  const overlay = (base: string): string => `extends: ${base}
cli_contracts: 0.1.0
info:
  title: Inline Overlay
  version: 3.0.0
command_sets:
  base-cli:
    commands:
      extra:
        summary: Extra command.
        exits:
          '0':
            description: Success.
`;

  it("reads a relative path from the directory of filePath, like a file of that directory", async () => {
    const doc = await parseContractString(overlay("base-contract.yaml"), resolve(FIXTURES, "inline-overlay.yaml"));
    expect(doc.info.title).toBe("Inline Overlay");
    expect(Object.keys(doc.command_sets["base-cli"].commands)).toEqual(["hello", "goodbye", "extra"]);
  });

  it("reads the file filePath itself from the disk when the text extends it", async () => {
    const doc = await parseContractString(overlay("base-contract.yaml"), BASE);
    expect(Object.keys(doc.command_sets["base-cli"].commands)).toEqual(["hello", "goodbye", "extra"]);
  });

  it("reports a relative path that the directory of filePath does not hold (extends-unresolved)", async () => {
    const error = await rejection(parseContractString(overlay("missing.yaml"), BASE));
    expect(error).toBeInstanceOf(ParseError);
    expect(error.message).toMatch(/^.*base-contract\.yaml: extends-unresolved: the reference "missing\.yaml" names no file/);
    // Without filePath, the directory is the working directory, which does not hold base-contract.yaml.
    await expect(parseContractString(overlay("base-contract.yaml"))).rejects.toThrow(/^<string>: extends-unresolved: /);
  });
});

describe("runDiff with extends", () => {
  it("diffs resolved contracts", async () => {
    const result = await runDiff(BASE, resolve(FIXTURES, "overlay-contract.yaml"));
    expect(result.changes.length).toBeGreaterThan(0);
    const added = result.changes.find((c) => c.path.includes("/greet") && c.type === "added");
    expect(added).toBeDefined();
  });
});
