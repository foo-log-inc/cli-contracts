import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { mkdtemp, rm, readFile, writeFile, readdir, mkdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { parseContractFile, parseContractString } from "../../src/contract-source.js";
import { normalizeContract } from "../../src/normalizer.js";
import { generateTypeScript } from "../../src/generators/typescript.js";
import { build } from "esbuild";
import { writeGenerated } from "../helpers/write-generated.js";
import {
  LARGE_CONTRACT_COMMAND_SET,
  largeContractYaml,
} from "../fixtures/large-contract.js";

const execFileAsync = promisify(execFile);
const FIXTURES = resolve(import.meta.dirname, "../fixtures");

describe("generated code standalone compilation", () => {
  let tmpDir: string;

  beforeEach(async () => {
    tmpDir = await mkdtemp(join(tmpdir(), "cli-contracts-standalone-"));
  });

  afterEach(async () => {
    await rm(tmpDir, { recursive: true, force: true });
  });

  it("generated TypeScript has no runtime imports from cli-contracts", async () => {
    const doc = await parseContractFile(
      resolve(FIXTURES, "valid-contract-with-effects.yaml"),
    );
    const ctx = await normalizeContract(doc);
    const output = generateTypeScript(ctx);

    for (const [filename, content] of Object.entries(output)) {
      const lines = content.split("\n");
      for (const line of lines) {
        if (line.trimStart().startsWith("//")) continue;
        expect(line, `${filename} has runtime import from cli-contracts`).not.toMatch(
          /from\s+["']cli-contracts/,
        );
      }
    }
  });

  it("policy files compile without cli-contracts installed", async () => {
    const doc = await parseContractFile(
      resolve(FIXTURES, "valid-contract-with-effects.yaml"),
    );
    const ctx = await normalizeContract(doc);
    const output = generateTypeScript(ctx);

    const srcDir = join(tmpDir, "src");
    await mkdir(srcDir, { recursive: true });

    // The policy derivation is the behaviors under bc/, called through policy-leaf.ts.
    const policyFiles = Object.fromEntries(
      Object.entries(output).filter(([path]) => path === "policy.ts" || path === "policy-leaf.ts" || path.startsWith("bc/")),
    );
    expect(policyFiles, "policy.ts must be generated").toHaveProperty("policy.ts");
    writeGenerated(srcDir, policyFiles);

    const tsconfig = {
      compilerOptions: {
        target: "ES2022",
        module: "NodeNext",
        moduleResolution: "NodeNext",
        strict: true,
        noEmit: true,
        skipLibCheck: true,
      },
      include: ["src/**/*"],
    };
    await writeFile(
      join(tmpDir, "tsconfig.json"),
      JSON.stringify(tsconfig),
      "utf-8",
    );

    const tsc = resolve(
      import.meta.dirname,
      "../../node_modules/.bin/tsc",
    );

    const { stdout, stderr } = await execFileAsync(tsc, ["--noEmit"], {
      cwd: tmpDir,
      timeout: 30000,
    });

    expect(stderr).toBe("");
  });

  it("types-only output compiles with exactOptionalPropertyTypes and noUncheckedIndexedAccess", async () => {
    const doc = await parseContractFile(
      resolve(FIXTURES, "valid-contract-with-effects.yaml"),
    );
    const ctx = await normalizeContract(doc);
    const output = generateTypeScript(ctx, {
      emitTypes: true,
      emitClient: false,
      emitValidators: false,
      emitProgram: false,
    });

    const srcDir = join(tmpDir, "src");
    await mkdir(srcDir, { recursive: true });
    for (const filename of ["index.ts", "policy.ts", "policy-leaf.ts"]) {
      expect(output, `${filename} must be generated`).toHaveProperty(filename);
    }
    writeGenerated(srcDir, output);

    const tsconfig = {
      compilerOptions: {
        target: "ES2022",
        module: "NodeNext",
        moduleResolution: "NodeNext",
        strict: true,
        exactOptionalPropertyTypes: true,
        noUncheckedIndexedAccess: true,
        noEmit: true,
        skipLibCheck: true,
      },
      include: ["src/**/*"],
    };
    await writeFile(
      join(tmpDir, "tsconfig.json"),
      JSON.stringify(tsconfig),
      "utf-8",
    );

    const tsc = resolve(
      import.meta.dirname,
      "../../node_modules/.bin/tsc",
    );

    // tsc reports diagnostics on stdout; surface them when it exits non-zero.
    const { stderr } = await execFileAsync(tsc, ["--noEmit"], {
      cwd: tmpDir,
      timeout: 30000,
    }).catch((error: { stdout?: string }) => {
      throw new Error(`tsc failed:\n${error.stdout ?? ""}`);
    });

    expect(stderr).toBe("");
  });

  it("the leaf and the behaviors the policy derivation is made of are emitted alongside policy.ts", async () => {
    const doc = await parseContractFile(
      resolve(FIXTURES, "valid-contract-with-effects.yaml"),
    );
    const ctx = await normalizeContract(doc);
    const output = generateTypeScript(ctx);

    expect(output).toHaveProperty("policy.ts");
    expect(output).toHaveProperty("policy-leaf.ts");
    expect(output).toHaveProperty("bc/cli-program.ts");
    expect(output).not.toHaveProperty("policy-runtime.ts");

    const policyTs = output["policy.ts"];
    expect(policyTs).toContain(`from "./policy-leaf.js"`);
    expect(policyTs).not.toContain('from "cli-contracts');
  });

  it("contract without effects does not emit policy files", async () => {
    const doc = await parseContractFile(
      resolve(FIXTURES, "valid-contract.yaml"),
    );
    const ctx = await normalizeContract(doc);
    const output = generateTypeScript(ctx);

    expect(output).not.toHaveProperty("policy.ts");
  });

  it("generated extract delivers the whole of an output larger than one pipe buffer", async () => {
    const commandCount = 3000;
    const contractPath = join(tmpDir, "cli-contract.yaml");
    const contractYaml = largeContractYaml(commandCount);
    await writeFile(contractPath, contractYaml, "utf-8");
    const ctx = await normalizeContract(await parseContractFile(contractPath));
    const output = generateTypeScript(ctx, { contractYaml });

    const srcDir = join(tmpDir, "src");
    await mkdir(srcDir, { recursive: true });
    writeGenerated(srcDir, output);
    await writeFile(
      join(srcDir, "main.ts"),
      'import { createProgram } from "./program.js";\ncreateProgram({} as never, "1.0.0").parse();\n',
      "utf-8",
    );
    const bin = join(tmpDir, "main.cjs");
    await build({
      entryPoints: [join(srcDir, "main.ts")],
      bundle: true,
      platform: "node",
      format: "cjs",
      outfile: bin,
      nodePaths: [resolve(import.meta.dirname, "../../node_modules")],
      logLevel: "silent",
    });

    const { stdout } = await execFileAsync(
      process.execPath,
      [bin, "extract", "--all", "-F", "json"],
      { timeout: 30000, maxBuffer: 16 * 1024 * 1024 },
    );

    expect(stdout.length).toBeGreaterThan(256 * 1024);
    const doc = JSON.parse(stdout);
    expect(
      Object.keys(doc.command_sets[LARGE_CONTRACT_COMMAND_SET].commands),
    ).toHaveLength(commandCount);
  }, 60000);

  it("a missing required option is rejected before the handler runs, and ends with the exit and stderr onUsageError gives it, as the contract declares", async () => {
    const contractYaml = `cli_contracts: 0.1.0
info:
  title: T
  version: 0.1.0
command_sets:
  tool:
    commands:
      docs:
        summary: Generate docs.
        options:
          - name: entry
            aliases: [e]
            value_name: file
            required: true
            schema:
              type: string
        exits:
          '0':
            description: OK.
          '2':
            description: Invalid arguments.
            stderr:
              format: json
              schema:
                $ref: '#/components/schemas/Error'
components:
  schemas:
    Error:
      type: object
      required: [code, message]
      properties:
        code:
          type: string
        message:
          type: string
`;
    const contractPath = join(tmpDir, "cli-contract.yaml");
    await writeFile(contractPath, contractYaml, "utf-8");
    const output = generateTypeScript(await normalizeContract(await parseContractFile(contractPath)), { contractYaml });

    const srcDir = join(tmpDir, "src");
    await mkdir(srcDir, { recursive: true });
    writeGenerated(srcDir, output);
    // onUsageError implements the contract's exit 2 for invalid arguments; the handler is not reached.
    await writeFile(
      join(srcDir, "main.ts"),
      [
        'import { createProgram } from "./program.js";',
        "createProgram({",
        "  async docs(options) {",
        '    process.stdout.write("handler " + options.entry + "\\n");',
        "  },",
        '}, "1.0.0", {',
        "  onUsageError(error) {",
        '    process.stderr.write(JSON.stringify({ code: "INVALID_ARGS", message: error.message }) + "\\n");',
        "    return 2;",
        "  },",
        "}).parse();",
        "",
      ].join("\n"),
      "utf-8",
    );
    const bin = join(tmpDir, "main.cjs");
    await build({
      entryPoints: [join(srcDir, "main.ts")],
      bundle: true,
      platform: "node",
      format: "cjs",
      outfile: bin,
      nodePaths: [resolve(import.meta.dirname, "../../node_modules")],
      logLevel: "silent",
    });

    const failure = await execFileAsync(process.execPath, [bin, "docs"]).then(
      () => ({ code: 0, stdout: "", stderr: "" }),
      (err: { code: number; stdout: string; stderr: string }) => err,
    );

    expect(failure.code).toBe(2);
    expect(failure.stdout).toBe("");
    expect(JSON.parse(failure.stderr)).toEqual({ code: "INVALID_ARGS", message: "error: required option '-e, --entry <file>' not specified" });
    expect((await execFileAsync(process.execPath, [bin, "docs", "-e", "a.md"])).stdout).toBe("handler a.md\n");
  }, 60000);

  it("an onUsageError given to createProgram ends commander's argument errors with the exit and stderr it gives them", async () => {
    const contractYaml = `cli_contracts: 0.1.0
info:
  title: T
  version: 0.1.0
command_sets:
  tool:
    commands:
      docs.build:
        summary: Build docs.
        arguments:
          - name: input
            required: true
            schema:
              type: string
        options:
          - name: entry
            value_name: file
            schema:
              type: string
        exits:
          '0':
            description: OK.
          '2':
            description: Invalid arguments.
            stderr:
              format: json
`;
    const contractPath = join(tmpDir, "cli-contract.yaml");
    await writeFile(contractPath, contractYaml, "utf-8");
    const output = generateTypeScript(await normalizeContract(await parseContractFile(contractPath)), { contractYaml });
    const srcDir = join(tmpDir, "src");
    await mkdir(srcDir, { recursive: true });
    writeGenerated(srcDir, output);
    const bin = async (name: string, programOptions: string) => {
      await writeFile(
        join(srcDir, `${name}.ts`),
        [
          'import { createProgram } from "./program.js";',
          `createProgram({ async docsBuild() {} }, "1.0.0"${programOptions}).parse();`,
          "",
        ].join("\n"),
        "utf-8",
      );
      const file = join(tmpDir, `${name}.cjs`);
      await build({
        entryPoints: [join(srcDir, `${name}.ts`)],
        bundle: true,
        platform: "node",
        format: "cjs",
        outfile: file,
        nodePaths: [resolve(import.meta.dirname, "../../node_modules")],
        logLevel: "silent",
      });
      return (...args: string[]) =>
        execFileAsync(process.execPath, [file, ...args]).then(
          ({ stdout, stderr }) => ({ code: 0, stdout, stderr }),
          (err: { code: number; stdout: string; stderr: string }) => err,
        );
    };
    // The application writes the contract's exit 2 JSON and names the command.
    const withHook = await bin(
      "with-hook",
      ', { onUsageError: (error, command) => { process.stderr.write(JSON.stringify({ code: "INVALID_ARGS", command: command.name(), commander: error.code }) + "\\n"); return 2; } }',
    );
    const withoutHook = await bin("without-hook", "");

    const [unknown, noValue, noArgument, help, plain] = await Promise.all([
      withHook("docs", "build", "in.md", "--bogus"),
      withHook("docs", "build", "in.md", "--entry"),
      withHook("docs", "build"),
      withHook("docs", "build", "--help"),
      withoutHook("docs", "build", "in.md", "--bogus"),
    ]);

    expect([unknown.code, JSON.parse(unknown.stderr)]).toEqual([2, { code: "INVALID_ARGS", command: "build", commander: "commander.unknownOption" }]);
    expect([noValue.code, JSON.parse(noValue.stderr)]).toEqual([2, { code: "INVALID_ARGS", command: "build", commander: "commander.optionMissingArgument" }]);
    expect([noArgument.code, JSON.parse(noArgument.stderr)]).toEqual([2, { code: "INVALID_ARGS", command: "build", commander: "commander.missingArgument" }]);
    expect([help.code, help.stderr]).toEqual([0, ""]);
    expect(help.stdout).toContain("Usage: tool docs build");
    expect([plain.code, plain.stderr]).toEqual([1, "error: unknown option\n"]);
  }, 60000);

  it("generated extract leaves out its metadata with --no-include-meta", async () => {
    const contractYaml = await readFile(resolve(FIXTURES, "minimal-contract.yaml"), "utf-8");
    const ctx = await normalizeContract(await parseContractFile(resolve(FIXTURES, "minimal-contract.yaml")));
    const output = generateTypeScript(ctx, { contractYaml });

    const srcDir = join(tmpDir, "src");
    await mkdir(srcDir, { recursive: true });
    writeGenerated(srcDir, output);
    await writeFile(
      join(srcDir, "main.ts"),
      'import { createProgram } from "./program.js";\ncreateProgram({} as never, "1.0.0").parse();\n',
      "utf-8",
    );
    const bin = join(tmpDir, "main.cjs");
    await build({
      entryPoints: [join(srcDir, "main.ts")],
      bundle: true,
      platform: "node",
      format: "cjs",
      outfile: bin,
      nodePaths: [resolve(import.meta.dirname, "../../node_modules")],
      logLevel: "silent",
    });
    const extract = async (...flags: string[]) =>
      JSON.parse((await execFileAsync(process.execPath, [bin, "extract", "--all", "-F", "json", ...flags])).stdout);

    expect(await extract()).toHaveProperty("_meta");
    expect(await extract("--no-include-meta")).not.toHaveProperty("_meta");
  }, 60000);

  it("--introspect derives the policy from the global options given with the command", async () => {
    const contractYaml = `cli_contracts: 0.1.0
info:
  title: T
  version: 0.1.0
command_sets:
  tool:
    global_options:
      - name: force
        schema:
          type: boolean
        effects:
          risk_level: critical
          requires_confirmation: true
      - name: log-file
        schema:
          type: string
        file:
          mode: write
    commands:
      deploy:
        summary: Deploy.
        effects:
          risk_level: low
        exits:
          '0':
            description: OK.
`;
    const ctx = await normalizeContract(await parseContractString(contractYaml));
    const output = generateTypeScript(ctx, { contractYaml });

    const srcDir = join(tmpDir, "src");
    await mkdir(srcDir, { recursive: true });
    writeGenerated(srcDir, output);
    await writeFile(
      join(srcDir, "main.ts"),
      'import { createProgram } from "./program.js";\ncreateProgram({ async deploy() {} }, "1.0.0").parse();\n',
      "utf-8",
    );
    const bin = join(tmpDir, "main.cjs");
    await build({
      entryPoints: [join(srcDir, "main.ts")],
      bundle: true,
      platform: "node",
      format: "cjs",
      outfile: bin,
      nodePaths: [resolve(import.meta.dirname, "../../node_modules")],
      logLevel: "silent",
    });
    const introspect = async (...args: string[]) =>
      JSON.parse((await execFileAsync(process.execPath, [bin, ...args, "--introspect"])).stdout);

    const forced = await introspect("--force", "--log-file", "out.log", "deploy");
    expect(forced.active_options).toEqual(["force", "log-file"]);
    expect(forced.policy.risk_level).toBe("critical");
    expect(forced.policy.requires_confirmation).toBe(true);
    expect(forced.policy.side_effects).toEqual(["file_write"]);
    expect(forced.policy.writes).toEqual([
      { kind: "option-file", option: "log-file", path: "out.log", mode: "write", source: "option:log-file" },
    ]);

    const plain = await introspect("deploy");
    expect(plain.active_options).toEqual([]);
    expect(plain.policy.risk_level).toBe("low");
    expect(plain.policy.requires_confirmation).toBe(false);
  }, 60000);
});
