import { describe, it, expect } from "vitest";
import { join, resolve } from "node:path";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";
import { parseContractFile, parseContractString, resolveRefs } from "../../../src/contract-source.js";
import { normalizeContract } from "../../../src/normalizer.js";
import { generateTypeScript } from "../../../src/generators/typescript.js";

const FIXTURES = resolve(import.meta.dirname, "../../fixtures");

describe("generateTypeScript", () => {
  it("generates all output files", async () => {
    const doc = await parseContractFile(
      resolve(FIXTURES, "valid-contract.yaml"),
    );
    const ctx = await normalizeContract(doc);
    const output = await generateTypeScript(ctx);

    expect(output).toHaveProperty("index.ts");
    expect(output).toHaveProperty("types.ts");
    expect(output).toHaveProperty("commands.ts");
    expect(output).toHaveProperty("schemas.ts");
  });

  it("index.ts re-exports all modules", async () => {
    const doc = await parseContractFile(
      resolve(FIXTURES, "valid-contract.yaml"),
    );
    const ctx = await normalizeContract(doc);
    const output = await generateTypeScript(ctx);

    expect(output["index.ts"]).toContain('export * from "./types.js"');
    expect(output["index.ts"]).toContain('export * from "./commands.js"');
    expect(output["index.ts"]).toContain('export * from "./schemas.js"');
  });

  it("generates argument interfaces", async () => {
    const doc = await parseContractString(`
cli_contracts: 0.1.0
info:
  title: T
  version: 0.1.0
command_sets:
  foo:
    commands:
      users.import:
        summary: Import users.
        arguments:
          - name: input
            required: true
            schema:
              type: string
          - name: extra
            required: false
            schema:
              type: string
        exits:
          '0':
            description: OK.
`);
    const ctx = await normalizeContract(doc);
    const output = await generateTypeScript(ctx);

    expect(output["types.ts"]).toContain("export interface UsersImportArgs");
    expect(output["types.ts"]).toContain("input: string");
    expect(output["types.ts"]).toContain("extra?: string");
  });

  it("generates option interfaces", async () => {
    const doc = await parseContractString(`
cli_contracts: 0.1.0
info:
  title: T
  version: 0.1.0
command_sets:
  foo:
    commands:
      users.list:
        summary: List users.
        options:
          - name: format
            schema:
              type: string
              enum: [json, csv]
          - name: limit
            schema:
              type: integer
              default: 100
        exits:
          '0':
            description: OK.
`);
    const ctx = await normalizeContract(doc);
    const output = await generateTypeScript(ctx);

    expect(output["types.ts"]).toContain("export interface UsersListOptions");
    expect(output["types.ts"]).toContain('format?: "json" | "csv"');
    expect(output["types.ts"]).toContain("limit?: number");
  });

  it("generates exit code union types", async () => {
    const doc = await parseContractString(`
cli_contracts: 0.1.0
info:
  title: T
  version: 0.1.0
command_sets:
  foo:
    commands:
      users.import:
        summary: Import.
        exits:
          '0':
            description: OK.
          '2':
            description: Error.
          '10':
            description: Partial.
`);
    const ctx = await normalizeContract(doc);
    const output = await generateTypeScript(ctx);

    expect(output["types.ts"]).toContain("export type UsersImportExitCode = 0 | 2 | 10;");
  });

  it("generates discriminated union result types", async () => {
    const doc = await parseContractString(`
cli_contracts: 0.1.0
info:
  title: T
  version: 0.1.0
command_sets:
  foo:
    commands:
      users.import:
        summary: Import.
        exits:
          '0':
            description: OK.
            stdout:
              format: json
              schema:
                $ref: '#/components/schemas/Result'
          '2':
            description: Error.
            stderr:
              format: json
              schema:
                $ref: '#/components/schemas/Error'
components:
  schemas:
    Result:
      type: object
    Error:
      type: object
`);
    const ctx = await normalizeContract(doc);
    const output = await generateTypeScript(ctx);

    expect(output["types.ts"]).toContain("export type UsersImportExitResult =");
    expect(output["types.ts"]).toContain("exitCode: 0; stdout: Result");
    expect(output["types.ts"]).toContain("exitCode: 2; stderr: Error");
  });

  it("generates component schema types", async () => {
    const doc = await parseContractFile(
      resolve(FIXTURES, "valid-contract.yaml"),
    );
    const ctx = await normalizeContract(doc);
    const output = await generateTypeScript(ctx);

    expect(output["types.ts"]).toContain("export interface UserList");
    expect(output["types.ts"]).toContain("export interface ImportResult");
    expect(output["types.ts"]).toContain("export interface Error");
    expect(output["types.ts"]).toContain("export interface Tenant");
  });

  it("generates command execution functions", async () => {
    const doc = await parseContractString(`
cli_contracts: 0.1.0
info:
  title: T
  version: 0.1.0
command_sets:
  foo:
    commands:
      users.list:
        summary: List users.
        options:
          - name: limit
            schema:
              type: integer
        exits:
          '0':
            description: OK.
`);
    const ctx = await normalizeContract(doc);
    const output = await generateTypeScript(ctx);

    expect(output["commands.ts"]).toContain("export async function fooUsersList");
    expect(output["commands.ts"]).toContain('["users","list"]');
    expect(output["commands.ts"]).toContain("--limit");
  });

  it("the client passes false for a boolean whose default is true as --no-<name>", async () => {
    const doc = await parseContractString(`
cli_contracts: 0.1.0
info:
  title: T
  version: 0.1.0
command_sets:
  foo:
    commands:
      build:
        summary: Build.
        options:
          - name: manifest
            schema:
              type: boolean
              default: true
          - name: dry-run
            schema:
              type: boolean
              default: false
        exits:
          '0':
            description: OK.
`);
    const output = await generateTypeScript(await normalizeContract(doc));
    const dir = await mkdtemp(join(tmpdir(), "cli-contracts-client-"));
    try {
      await writeFile(join(dir, "commands.ts"), output["commands.ts"], "utf-8");
      await writeFile(join(dir, "cli-argv.ts"), output["cli-argv.ts"]!, "utf-8");
      const bundle = join(dir, "commands.mjs");
      await build({
        entryPoints: [join(dir, "commands.ts")],
        outfile: bundle,
        bundle: true,
        format: "esm",
        platform: "node",
        logLevel: "silent",
      });
      const { fooBuild } = await import(pathToFileURL(bundle).href);
      // echo prints the argv the client hands to the executable
      const argv = async (options: Record<string, boolean>) =>
        ((await fooBuild("echo", options)) as { stdout: string }).stdout.trim();

      const [off, on, untouched] = await Promise.all([
        argv({ manifest: false }),
        argv({ manifest: true, dryRun: true }),
        argv({ dryRun: false }),
      ]);

      expect(off).toBe("build --no-manifest");
      expect(on).toBe("build --manifest --dry-run");
      expect(untouched).toBe("build");
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  }, 30000);

  it("generates schema constants", async () => {
    const doc = await parseContractFile(
      resolve(FIXTURES, "valid-contract.yaml"),
    );
    const ctx = await normalizeContract(doc);
    const output = await generateTypeScript(ctx);

    expect(output["schemas.ts"]).toContain("export const schemas =");
    expect(output["schemas.ts"]).toContain("UserList:");
    expect(output["schemas.ts"]).toContain("usersListExitCodes");
    expect(output["schemas.ts"]).toContain("usersImportExitCodes");
  });

  it("generates auto-generated header in all files", async () => {
    const doc = await parseContractString(`
cli_contracts: 0.1.0
info:
  title: T
  version: 0.1.0
command_sets:
  x:
    commands:
      hello:
        summary: Hello.
        exits:
          '0':
            description: OK.
`);
    const ctx = await normalizeContract(doc);
    const output = await generateTypeScript(ctx);

    // The runtimes and the arguments of the command wrappers are copies of src/*-runtime.ts and src/cli-argv.ts, marked as copies. The files
    // under bc/ are what `bc generate` emitted and the runtime it imports.
    for (const [file, content] of Object.entries(output)) {
      if (file.startsWith("bc/")) continue;
      expect(content).toContain(file.endsWith("-runtime.ts") || file === "cli-argv.ts" ? "Copied by cli-contracts generate" : "Auto-generated by cli-contracts");
    }
    expect(Object.keys(output)).toEqual(expect.arrayContaining(["bc/cli-program.ts", "bc/bc-runtime/runtime.js"]));
  });

  it("handles variadic arguments", async () => {
    const doc = await parseContractString(`
cli_contracts: 0.1.0
info:
  title: T
  version: 0.1.0
command_sets:
  foo:
    commands:
      concat:
        summary: Concat files.
        arguments:
          - name: files
            required: true
            variadic: true
            schema:
              type: string
        exits:
          '0':
            description: OK.
`);
    const ctx = await normalizeContract(doc);
    const output = await generateTypeScript(ctx);

    expect(output["types.ts"]).toContain("files: string[]");
  });

  it("respects emitTypes=false option", async () => {
    const doc = await parseContractString(`
cli_contracts: 0.1.0
info:
  title: T
  version: 0.1.0
command_sets:
  x:
    commands:
      hello:
        summary: Hello.
        exits:
          '0':
            description: OK.
`);
    const ctx = await normalizeContract(doc);
    const output = await generateTypeScript(ctx, { emitTypes: false });

    expect(output["types.ts"]).toContain("types generation disabled");
  });

  it("generates interface extends for allOf with $ref + object", async () => {
    const doc = await parseContractString(`
cli_contracts: 0.1.0
info:
  title: T
  version: 0.1.0
command_sets:
  foo:
    commands:
      run:
        summary: Run.
        exits:
          '0':
            description: OK.
            stdout:
              format: json
              schema:
                $ref: '#/components/schemas/ExtendedResult'
components:
  schemas:
    BaseResult:
      type: object
      required: [summary]
      properties:
        summary:
          type: string
        details:
          type: string
    ExtendedResult:
      allOf:
        - $ref: '#/components/schemas/BaseResult'
        - type: object
          required: [changedFiles]
          properties:
            changedFiles:
              type: array
              items:
                type: string
            notes:
              type: string
`);
    const ctx = await normalizeContract(doc);
    const output = await generateTypeScript(ctx);
    const types = output["types.ts"];

    expect(types).toContain("export interface ExtendedResult extends BaseResult {");
    expect(types).toContain("changedFiles: string[];");
    expect(types).toContain("notes?: string;");
  });

  it("generates type alias for allOf with only $refs", async () => {
    const doc = await parseContractString(`
cli_contracts: 0.1.0
info:
  title: T
  version: 0.1.0
command_sets:
  foo:
    commands:
      run:
        summary: Run.
        exits:
          '0':
            description: OK.
components:
  schemas:
    A:
      type: object
      required: [x]
      properties:
        x:
          type: string
    B:
      type: object
      required: [y]
      properties:
        y:
          type: number
    Combined:
      allOf:
        - $ref: '#/components/schemas/A'
        - $ref: '#/components/schemas/B'
`);
    const ctx = await normalizeContract(doc);
    const output = await generateTypeScript(ctx);

    expect(output["types.ts"]).toContain("export type Combined = A & B;");
  });

  it("generates a Record of the additionalProperties schema, and unknown values without one", async () => {
    const doc = await parseContractString(`
cli_contracts: 0.1.0
info:
  title: T
  version: 0.1.0
command_sets:
  foo:
    commands:
      run:
        summary: Run.
        exits:
          '0':
            description: OK.
components:
  schemas:
    Holder:
      type: object
      required: [typed, nested, free, open]
      properties:
        typed:
          type: object
          additionalProperties:
            type: string
        nested:
          type: object
          additionalProperties:
            type: object
            required: [n]
            properties:
              n:
                type: integer
        free:
          type: object
        open:
          type: object
          additionalProperties: true
`);
    const output = await generateTypeScript(await normalizeContract(doc));

    expect(output["types.ts"]).toContain("typed: Record<string, string>;");
    expect(output["types.ts"]).toContain("nested: Record<string, { n: number }>;");
    expect(output["types.ts"]).toContain("free: Record<string, unknown>;");
    expect(output["types.ts"]).toContain("open: Record<string, unknown>;");
  });

  it("generates intersection type for inline allOf in jsonSchemaToTs", async () => {
    const doc = await parseContractString(`
cli_contracts: 0.1.0
info:
  title: T
  version: 0.1.0
command_sets:
  foo:
    commands:
      run:
        summary: Run.
        exits:
          '0':
            description: OK.
            stdout:
              format: json
              schema:
                type: object
                required: [data]
                properties:
                  data:
                    allOf:
                      - $ref: '#/components/schemas/Base'
                      - type: object
                        properties:
                          extra:
                            type: string
components:
  schemas:
    Base:
      type: object
      required: [id]
      properties:
        id:
          type: string
`);
    const ctx = await normalizeContract(doc);
    const output = await generateTypeScript(ctx);

    expect(output["types.ts"]).toContain("Base & { extra?: string }");
  });

  it("contract.ts embeds the contract with the same YAML semantics as the contract parser", async () => {
    const base = await readFile(resolve(FIXTURES, "valid-contract.yaml"), "utf-8");
    const contractYaml =
      base +
      [
        "",
        "x-meta:",
        "  released: 2024-01-01",
        "  label: 日本語のラベル",
        "  empty: ~",
        "  defaults: &defaults { retries: 1 }",
        "  merged:",
        '    "<<": *defaults',
        "",
      ].join("\n");
    const doc = await parseContractString(contractYaml, "inline.yaml");
    const output = await generateTypeScript(await normalizeContract(doc), { contractYaml });

    const literal = /export const CONTRACT_JSON_STR: string = (".*");/.exec(output["contract.ts"]);
    expect(literal).not.toBeNull();
    const embedded = JSON.parse(JSON.parse(literal![1]));

    expect(embedded.info).toEqual(doc.info);
    expect(embedded["x-meta"]).toEqual({
      released: "2024-01-01",
      label: "日本語のラベル",
      empty: null,
      defaults: { retries: 1 },
      merged: { "<<": { retries: 1 } },
    });
    await expect(parseContractString(contractYaml.replace('"<<"', "<<"), "inline.yaml")).rejects.toMatchObject({
      name: "ParseError",
      cause: { errors: [{ code: "yaml-error" }] },
    });
  });

  it("fails the generation for a contract name that cannot be a TypeScript identifier", async () => {
    const contract = async (schemaName: string, commandId: string) =>
      await normalizeContract(
        await parseContractString(`
cli_contracts: 0.1.0
info:
  title: T
  version: 0.1.0
command_sets:
  tool:
    commands:
      ${JSON.stringify(commandId)}:
        summary: S.
        exits:
          '0':
            description: OK.
components:
  schemas:
    ${JSON.stringify(schemaName)}:
      type: string
`),
      );

    const badSchemaName = await contract("Bad Name", "run");
    const badCommandId = await contract("Good", "run now");
    const goodNames = await contract("Good", "db.run-now_x");
    await expect(generateTypeScript(badSchemaName)).rejects.toThrow(
      /"Bad Name" is not a TypeScript identifier/,
    );
    await expect(generateTypeScript(badCommandId)).rejects.toThrow(
      /"run now" is not a TypeScript identifier/,
    );
    // Letters, digits and the separators . _ - keep generating.
    await expect(generateTypeScript(goodNames)).resolves.toBeDefined();
  });
});

describe("generateTypeScript types and command wrappers", async () => {
  const ctx = await normalizeContract(
    await parseContractString(`
cli_contracts: 0.1.0
info:
  title: T
  version: 0.1.0
command_sets:
  tool:
    commands:
      lint:
        summary: Lint.
        options:
          - name: rule
            repeatable: true
            schema:
              type: string
              enum: [strict, loose]
        exits:
          '0':
            description: OK.
            stdout:
              format: json
              schema:
                type: array
                items:
                  enum: [ok, warn]
`),
  );
  const output = await generateTypeScript(ctx);

  it("types a repeatable option as an array of its values and gives each value with the flag", () => {
    expect(output["types.ts"]).toContain('rule?: ("strict" | "loose")[];');
    expect(output["commands.ts"]).toContain(
      'if (options.rule !== undefined) for (const v of options.rule) optionArgv.push(...optionArgs("--rule", String(v)));',
    );
  });

  it("parenthesizes an array's element type of several members", () => {
    expect(output["types.ts"]).toContain('stdout: ("ok" | "warn")[]');
  });
});

describe("the command wrappers' working directory and standard streams (#179)", () => {
  const CONTRACT = `
cli_contracts: 0.1.0
info:
  title: T
  version: 0.1.0
command_sets:
  micro-contracts:
    commands:
      generate:
        summary: Generate.
        options:
          - name: config
            value_name: path
            schema:
              type: string
        exits:
          '0':
            description: OK.
`;

  /** Bundles the generated commands.ts in a temporary folder with a CLI that writes its working directory and arguments and exits 3; runs `body` and removes the folder. */
  async function withClient(body: (dir: string, bundle: string, cli: string) => Promise<void>): Promise<void> {
    const output = await generateTypeScript(await normalizeContract(await parseContractString(CONTRACT)));
    const dir = await mkdtemp(join(tmpdir(), "cli-contracts-client-exec-"));
    try {
      await writeFile(join(dir, "commands.ts"), output["commands.ts"]!, "utf-8");
      await writeFile(join(dir, "cli-argv.ts"), output["cli-argv.ts"]!, "utf-8");
      const bundle = join(dir, "commands.mjs");
      await build({ entryPoints: [join(dir, "commands.ts")], outfile: bundle, bundle: true, format: "esm", platform: "node", logLevel: "silent" });
      const cli = join(dir, "cli.sh");
      await writeFile(cli, '#!/bin/sh\necho "cwd=$(pwd)"\necho "args=$*"\necho "to stderr" >&2\nexit 3\n', { encoding: "utf-8", mode: 0o755 });
      await body(dir, bundle, cli);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  }

  it("runs the CLI in the working directory given, and returns what it writes with its exit code (stdio pipe)", async () => {
    await withClient(async (dir, bundle, cli) => {
      const { microContractsGenerate } = await import(pathToFileURL(bundle).href);
      const work = await mkdtemp(join(dir, "work-"));
      const piped = await microContractsGenerate(cli, { config: "micro-contracts.config.yaml" }, { cwd: work });
      const defaulted = await microContractsGenerate(cli, { config: "c.yaml" });

      expect(piped).toEqual({ exitCode: 3, stdout: `cwd=${work}\nargs=generate --config micro-contracts.config.yaml\n`, stderr: "to stderr\n" });
      expect(defaulted).toEqual({ exitCode: 3, stdout: `cwd=${process.cwd()}\nargs=generate --config c.yaml\n`, stderr: "to stderr\n" });
    });
  }, 30000);

  it("with stdio inherit, the CLI writes to this process's stdout and stderr in the working directory given, and only the exit code is returned", async () => {
    await withClient(async (dir, bundle, cli) => {
      const work = await mkdtemp(join(dir, "work-"));
      const parent = join(dir, "parent.mjs");
      await writeFile(
        parent,
        [
          `import { microContractsGenerate } from ${JSON.stringify(pathToFileURL(bundle).href)};`,
          `const result = await microContractsGenerate(${JSON.stringify(cli)}, { config: "micro-contracts.config.yaml" }, { cwd: ${JSON.stringify(work)}, stdio: "inherit" });`,
          'process.stdout.write("RESULT " + JSON.stringify(result) + "\\n");',
          "",
        ].join("\n"),
        "utf-8",
      );
      const { execFile } = await import("node:child_process");
      const { stdout, stderr } = await new Promise<{ stdout: string; stderr: string }>((resolvePromise, reject) =>
        execFile(process.execPath, [parent], (error, out, err) => (error ? reject(error) : resolvePromise({ stdout: out, stderr: err }))),
      );

      expect(stdout).toBe(`cwd=${work}\nargs=generate --config micro-contracts.config.yaml\nRESULT {"exitCode":3}\n`);
      expect(stderr).toBe("to stderr\n");
    });
  }, 30000);

  it("gives the exit code 1 when the CLI cannot be started, with stdio inherit as with pipe (as the other languages' runtimes do)", async () => {
    await withClient(async (dir, bundle) => {
      const { microContractsGenerate } = await import(pathToFileURL(bundle).href);
      expect(await microContractsGenerate(join(dir, "missing-cli"), {}, { stdio: "inherit" })).toEqual({ exitCode: 1 });
      expect(await microContractsGenerate(join(dir, "missing-cli"), {})).toEqual({ exitCode: 1, stdout: "", stderr: "" });
    });
  }, 30000);
});
