import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { mkdir, mkdtemp, rm, readFile, readdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { parseContractFile, resolveRefs } from "../../src/contract-source.js";
import { normalizeContract } from "../../src/normalizer.js";
import { runGenerators } from "../../src/generators/index.js";
import type { CliContractsConfig, GeneratorConfig } from "../../src/generated/contract-types.js";
import { runGenerate } from "../../src/commands/generate.js";

const FIXTURES = resolve(import.meta.dirname, "../fixtures");

describe("generate integration", () => {
  let tmpDir: string;

  beforeEach(async () => {
    tmpDir = await mkdtemp(join(tmpdir(), "cli-contracts-gen-"));
  });

  afterEach(async () => {
    await rm(tmpDir, { recursive: true, force: true });
  });

  it("generates markdown documentation to file", async () => {
    let doc = await parseContractFile(
      resolve(FIXTURES, "valid-contract.yaml"),
    );
    doc = resolveRefs(doc);
    const ctx = await normalizeContract(doc);

    const outputPath = join(tmpDir, "cli-reference.md");
    const generators: Record<string, GeneratorConfig> = {
      markdown: {
        enabled: true,
        output: outputPath,
        templates: "builtin:markdown",
      },
    };

    const result = await runGenerators([{ file: "valid-contract.yaml", ctx }], generators);
    expect(result.generators[0].status).toBe("success");
    expect(result.generators[0].files.length).toBe(1);

    const md = await readFile(outputPath, "utf-8");
    expect(md).toContain("# Test CLI");
    expect(md).toContain("### users.import");
    expect(md).toContain("#### Exit Codes");
  });

  it("generates typescript files to directory", async () => {
    let doc = await parseContractFile(
      resolve(FIXTURES, "valid-contract.yaml"),
    );
    doc = resolveRefs(doc);
    const ctx = await normalizeContract(doc);

    const outputDir = join(tmpDir, "ts-output");
    const generators: Record<string, GeneratorConfig> = {
      typescript: {
        enabled: true,
        output: outputDir,
        templates: "builtin:typescript",
        options: { emitTypes: true, emitClient: true, emitValidators: true },
      },
    };

    const result = await runGenerators([{ file: "valid-contract.yaml", ctx }], generators);
    expect(result.generators[0].status).toBe("success");

    const files = await readdir(outputDir);
    expect(files).toContain("index.ts");
    expect(files).toContain("types.ts");
    expect(files).toContain("commands.ts");
    expect(files).toContain("schemas.ts");

    const types = await readFile(join(outputDir, "types.ts"), "utf-8");
    expect(types).toContain("export interface UserList");
    expect(types).toContain("export type UsersImportExitCode");
    expect(types).toContain("export type UsersImportExitResult");

    const commands = await readFile(join(outputDir, "commands.ts"), "utf-8");
    expect(commands).toContain("export async function");

    const schemas = await readFile(join(outputDir, "schemas.ts"), "utf-8");
    expect(schemas).toContain("export const schemas");
  });

  it("honors emitProgram: false from the generator options", async () => {
    let doc = await parseContractFile(
      resolve(FIXTURES, "valid-contract.yaml"),
    );
    doc = resolveRefs(doc);
    const ctx = await normalizeContract(doc);

    const outputDir = join(tmpDir, "ts-no-program");
    const generators: Record<string, GeneratorConfig> = {
      typescript: {
        enabled: true,
        output: outputDir,
        templates: "builtin:typescript",
        options: { emitProgram: false },
      },
    };

    const result = await runGenerators([{ file: "valid-contract.yaml", ctx }], generators);
    expect(result.generators[0].status).toBe("success");

    const files = await readdir(outputDir);
    expect(files).toContain("index.ts");
    expect(files).not.toContain("program.ts");

    const index = await readFile(join(outputDir, "index.ts"), "utf-8");
    expect(index).not.toContain("program");
  });

  it("skips disabled generators", async () => {
    let doc = await parseContractFile(
      resolve(FIXTURES, "valid-contract.yaml"),
    );
    doc = resolveRefs(doc);
    const ctx = await normalizeContract(doc);

    const generators: Record<string, GeneratorConfig> = {
      markdown: {
        enabled: false,
        output: join(tmpDir, "md-output.md"),
        templates: "builtin:markdown",
      },
    };

    const result = await runGenerators([{ file: "valid-contract.yaml", ctx }], generators);
    expect(result.generators[0].status).toBe("skipped");
  });

  it("filters generators by name", async () => {
    let doc = await parseContractFile(
      resolve(FIXTURES, "valid-contract.yaml"),
    );
    doc = resolveRefs(doc);
    const ctx = await normalizeContract(doc);

    const generators: Record<string, GeneratorConfig> = {
      markdown: {
        enabled: true,
        output: join(tmpDir, "md-output.md"),
        templates: "builtin:markdown",
      },
      typescript: {
        enabled: true,
        output: join(tmpDir, "ts-output"),
        templates: "builtin:typescript",
      },
    };

    const result = await runGenerators([{ file: "valid-contract.yaml", ctx }], generators, ["markdown"]);
    expect(result.generators.length).toBe(1);
    expect(result.generators[0].name).toBe("markdown");
  });

  it("dry-run does not write files", async () => {
    let doc = await parseContractFile(
      resolve(FIXTURES, "valid-contract.yaml"),
    );
    doc = resolveRefs(doc);
    const ctx = await normalizeContract(doc);

    const outputPath = join(tmpDir, "dry-run-output.md");
    const generators: Record<string, GeneratorConfig> = {
      markdown: {
        enabled: true,
        output: outputPath,
        templates: "builtin:markdown",
      },
    };

    const result = await runGenerators(
      [{ file: "valid-contract.yaml", ctx }],
      generators,
      undefined,
      undefined,
      true,
    );
    expect(result.generators[0].status).toBe("success");

    await expect(readFile(outputPath, "utf-8")).rejects.toThrow();
  });

  it.each([
    ["builtin:go", { package: "cli" }, ["program.go", "types.go", "commands.go", "schemas.go"]],
    ["builtin:rust", {}, ["mod.rs", "program.rs", "types.rs", "commands.rs", "schemas.rs"]],
    ["builtin:python", {}, ["__init__.py", "program.py", "types.py", "commands.py", "schemas.py"]],
    ["builtin:php", { namespace: "App\\Cli" }, ["CommandHandlers.php", "Program.php", "Types.php", "Commands.php", "Schemas.php"]],
  ])("%s generates its program, types, command wrappers and schemas", async (templates, options, expected) => {
    const ctx = await normalizeContract(resolveRefs(await parseContractFile(resolve(FIXTURES, "valid-contract.yaml"))));
    const outputDir = join(tmpDir, "out");
    const result = await runGenerators([{ file: "valid-contract.yaml", ctx }], { cli: { enabled: true, output: outputDir, templates, options } });
    expect(result.generators[0]).toMatchObject({ status: "success" });
    expect(await readdir(outputDir)).toEqual(expect.arrayContaining(expected));
  });

  it.each([
    ["builtin:go", "package"],
    ["builtin:php", "namespace"],
  ])("%s fails without options.%s", async (templates, option) => {
    const ctx = await normalizeContract(resolveRefs(await parseContractFile(resolve(FIXTURES, "valid-contract.yaml"))));
    const result = await runGenerators([{ file: "valid-contract.yaml", ctx }], { cli: { enabled: true, output: join(tmpDir, "out"), templates } });
    expect(result.generators[0]).toMatchObject({ status: "failed", error: `${templates} needs options.${option}` });
  });
});

describe("runGenerate with several contract files", () => {
  let tmpDir: string;

  beforeEach(async () => {
    tmpDir = await mkdtemp(join(tmpdir(), "cli-contracts-gen-files-"));
  });

  afterEach(async () => {
    await rm(tmpDir, { recursive: true, force: true });
  });

  const contracts = [resolve(FIXTURES, "valid-contract.yaml"), resolve(FIXTURES, "minimal-contract.yaml")];
  const configOf = (generators: Record<string, GeneratorConfig>): CliContractsConfig => ({ version: "0.1.0", generators });

  it.each(["", "entrypoints: []\n---\nentrypoints: []"])("空または複数文書のテンプレート定義を拒否する (%s)", async (text) => {
    const manifest = join(tmpDir, "generator.yaml");
    await writeFile(manifest, text);
    const sets = { enabled: true, output: join(tmpDir, "out"), templates: tmpDir };
    const result = await runGenerate([contracts[0]], { config: configOf({ sets }) });
    expect(result.generators[0]).toMatchObject({ status: "failed", files: [], error: expect.stringContaining(manifest) });
  });

  it("runs each generator on every contract file", async () => {
    // A template that writes one file per command set, named after it.
    const templates = join(tmpDir, "templates");
    await mkdir(templates);
    await writeFile(join(templates, "generator.yaml"), "name: sets\nentrypoints:\n  - template: set.txt.hbs\n    output: '{{commandSet.id}}.txt'\n    each: command_sets\n", "utf-8");
    await writeFile(join(templates, "set.txt.hbs"), "{{commandSet.id}}\n", "utf-8");
    const output = join(tmpDir, "out");

    const result = await runGenerate(contracts, { config: configOf({ sets: { enabled: true, output, templates } }) });

    expect(result).toEqual({
      generators: [
        { name: "sets", status: "success", files: [join(output, "test-cli.txt"), join(output, "test-admin.txt"), join(output, "minimal.txt")] },
      ],
    });
    expect((await readdir(output)).sort()).toEqual(["minimal.txt", "test-admin.txt", "test-cli.txt"]);
    expect(await readFile(join(output, "minimal.txt"), "utf-8")).toBe("minimal\n");
  });

  it("fails a generator, writing none of its files, when two contract files would write the same file", async () => {
    const output = join(tmpDir, "cli-reference.md");

    const result = await runGenerate(contracts, {
      config: configOf({ markdown: { enabled: true, output, templates: "builtin:markdown" } }),
    });

    expect(result).toEqual({
      generators: [
        { name: "markdown", status: "failed", files: [], error: `${contracts[0]} and ${contracts[1]} write the same file '${output}'` },
      ],
    });
    await expect(readFile(output, "utf-8")).rejects.toThrow();
  });

  it("validates every contract file before any generator runs", async () => {
    const output = join(tmpDir, "cli-reference.md");

    const result = await runGenerate([contracts[0]!, resolve(FIXTURES, "invalid-contract.yaml")], {
      config: configOf({ markdown: { enabled: true, output, templates: "builtin:markdown" } }),
    });

    expect(result).toMatchObject({ validationFailed: true, result: { valid: false } });
    await expect(readFile(output, "utf-8")).rejects.toThrow();
  });
});
