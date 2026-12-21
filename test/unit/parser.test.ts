import { describe, it, expect } from "vitest";
import { resolve } from "node:path";
import {
  parseContractFile,
  parseContractString,
  parseConfigString,
  ParseError,
  ResolveError,
} from "../../src/contract-source.js";

const FIXTURES = resolve(import.meta.dirname, "../fixtures");

describe("parseContractFile", () => {
  it("parses a valid contract file", async () => {
    const doc = await parseContractFile(
      resolve(FIXTURES, "valid-contract.yaml"),
    );
    expect(doc.cli_contracts).toBe("0.1.0");
    expect(doc.info.title).toBe("Test CLI");
    expect(doc.info.version).toBe("1.0.0");
    expect(doc.command_sets).toHaveProperty("test-cli");
    expect(doc.command_sets["test-cli"].commands).toHaveProperty("users.list");
    expect(doc.command_sets["test-cli"].commands).toHaveProperty("users.import");
  });

  it("parses a minimal contract file", async () => {
    const doc = await parseContractFile(
      resolve(FIXTURES, "minimal-contract.yaml"),
    );
    expect(doc.cli_contracts).toBe("0.1.0");
    expect(doc.command_sets.minimal.commands.hello.summary).toBe("Say hello.");
  });

  it("throws ResolveError for non-existent file", async () => {
    await expect(
      parseContractFile(resolve(FIXTURES, "nonexistent.yaml")),
    ).rejects.toThrow(ResolveError);
  });
});

describe("parseContractString", () => {
  it("parses valid YAML string", async () => {
    const yaml = `
cli_contracts: 0.1.0
info:
  title: Inline CLI
  version: 0.1.0
command_sets:
  inline:
    commands:
      hello:
        summary: Say hello.
        exits:
          '0':
            description: Success.
`;
    const doc = await parseContractString(yaml);
    expect(doc.cli_contracts).toBe("0.1.0");
    expect(doc.info.title).toBe("Inline CLI");
    expect(doc.command_sets.inline.commands.hello.summary).toBe("Say hello.");
  });

  it("throws on missing cliContracts field", async () => {
    const yaml = `
info:
  title: Bad
  version: 0.1.0
command_sets: {}
`;
    await expect(parseContractString(yaml)).rejects.toThrow("cli_contracts");
  });

  it("throws on missing info field", async () => {
    const yaml = `
cli_contracts: 0.1.0
command_sets: {}
`;
    await expect(parseContractString(yaml)).rejects.toThrow("info");
  });

  it("throws on missing commandSets", async () => {
    const yaml = `
cli_contracts: 0.1.0
info:
  title: X
  version: 0.1.0
`;
    await expect(parseContractString(yaml)).rejects.toThrow("command_sets");
  });

  it("throws on invalid YAML", async () => {
    await expect(parseContractString("{{{{")).rejects.toThrow(ParseError);
  });

  it("throws on non-object YAML", async () => {
    await expect(parseContractString("just a string")).rejects.toThrow(ParseError);
  });
});

describe("parseConfigString", () => {
  it("非有限数を出現順に文書全体の構造エラーとして返す", async () => {
    await expect(parseConfigString("x: .inf\ny: .nan", "test.yaml")).rejects.toThrow(
      "test.yaml: Schema validation failed:\n  (root): the number at '/x' is not finite\n  (root): the number at '/y' is not finite",
    );
  });

  it("別名の循環では JSON の診断を返す", async () => {
    await expect(parseConfigString("x: &x [*x]")).rejects.toThrow("Converting circular structure to JSON");
  });

  it("parses valid config YAML", async () => {
    const yaml = `
version: 0.1.0
input:
  files:
    - cli-contract.yaml
generators:
  markdown:
    enabled: true
    output: ./docs/cli.md
    templates: builtin:markdown
`;
    const config = await parseConfigString(yaml);
    expect(config.version).toBe("0.1.0");
    expect(config.input?.files).toEqual(["cli-contract.yaml"]);
    expect(config.generators?.markdown?.enabled).toBe(true);
  });
});
