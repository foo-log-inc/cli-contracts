import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { chmod, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { build } from "esbuild";

const execFileAsync = promisify(execFile);
const CLI = resolve(import.meta.dirname, "../../dist/cli.js");
const NODE_MODULES = resolve(import.meta.dirname, "../../node_modules");

/** 1.5 MB: more than the 1 MiB that execFile keeps by default. */
const LARGE_OUTPUT = 1_500_000;

const CONTRACT = `cli_contracts: 0.1.0
info:
  title: T
  version: 1.0.0
command_sets:
  tool:
    global_options:
      - name: force
        description: Do it without asking.
        schema:
          type: boolean
    commands:
      rm:
        summary: Remove files.
        arguments:
          - name: files
            index: 0
            variadic: true
            schema:
              type: string
        options:
          - name: message
            aliases: [m]
            value_name: text
            schema:
              type: string
          - name: tag
            value_name: tag
            repeatable: true
            schema:
              type: string
        exits:
          '0':
            description: OK.
      big:
        summary: Write a large output.
        exits:
          '0':
            description: OK.
      cat:
        summary: Read stdin to its end.
        exits:
          '0':
            description: OK.
`;

/** The program's handlers: each writes what it received (and whether the global --force is set) as one JSON line. */
const PROGRAM_MAIN = `import { createProgram } from "./gen/program.js";

const report = (command: string, params: unknown[]): void => {
  const globals = params.pop();
  const opts = params.pop();
  process.stdout.write(JSON.stringify({ command, args: params, opts, force: (globals as { force?: boolean }).force === true }) + "\\n");
};

createProgram({
  async rm(...params: unknown[]) { report("rm", params); },
  async big() { process.stdout.write("x".repeat(${LARGE_OUTPUT}) + "END"); },
  async cat() {
    let read = 0;
    for await (const chunk of process.stdin) read += (chunk as Buffer).length;
    process.stdout.write(JSON.stringify({ command: "cat", read }) + "\\n");
  },
} as never, "9.9.9").parse(process.argv);
`;

/** Calls a wrapper of commands.ts: argv is the function, the executable, and the wrapper's further parameters as JSON. */
const CALLER_MAIN = `import * as commands from "./gen/commands.js";

const [name, executable, params] = process.argv.slice(2) as [string, string, string];
const wrapper = (commands as unknown as Record<string, (...p: unknown[]) => Promise<{ exitCode: number; stdout: string; stderr: string }>>)[name]!;
const result = await wrapper(executable, ...(JSON.parse(params) as unknown[]));
process.stdout.write(JSON.stringify(result));
`;

interface WrapperResult {
  exitCode: number;
  stdout: string;
  stderr: string;
}

describe("generated TypeScript command wrappers and the test command run the CLI as the contract declares", () => {
  let dir: string;
  let program: string;
  let caller: string;
  let config: string;

  beforeAll(async () => {
    dir = await mkdtemp(join(tmpdir(), "cli-contracts-wrapper-"));
    await writeFile(join(dir, "cli-contract.yaml"), CONTRACT, "utf-8");
    const programScript = join(dir, "program.cjs");
    config = join(dir, "cli-contracts.config.yaml");
    await mkdir(join(dir, "cases"));
    await writeFile(
      config,
      [
        "version: 0.1.0",
        "input:",
        "  files:",
        `    - ${join(dir, "cli-contract.yaml")}`,
        "generators:",
        "  typescript:",
        "    enabled: true",
        `    output: ${join(dir, "gen")}`,
        "    templates: builtin:typescript",
        "execution_profiles:",
        "  local:",
        "    command_sets:",
        "      tool:",
        `        command: ${process.execPath} ${programScript}`,
        "contract_tests:",
        "  profile: local",
        `  cases_dir: ${join(dir, "cases")}`,
        "  timeout_ms: 10000",
        "",
      ].join("\n"),
      "utf-8",
    );
    const generated = await execFileAsync(process.execPath, [CLI, "generate", "-c", config]);
    expect(generated.stdout).toContain("status: success");

    await writeFile(join(dir, "program.ts"), PROGRAM_MAIN, "utf-8");
    await writeFile(join(dir, "caller.ts"), CALLER_MAIN, "utf-8");
    await build({ entryPoints: [join(dir, "program.ts")], bundle: true, platform: "node", format: "cjs", outfile: programScript, nodePaths: [NODE_MODULES], logLevel: "silent" });
    caller = join(dir, "caller.mjs");
    await build({ entryPoints: [join(dir, "caller.ts")], bundle: true, platform: "node", format: "esm", outfile: caller, logLevel: "silent" });
    program = join(dir, "program.sh");
    await writeFile(program, `#!/bin/sh\nexec ${JSON.stringify(process.execPath)} ${JSON.stringify(programScript)} "$@"\n`, "utf-8");
    await chmod(program, 0o755);
  }, 120000);

  afterAll(async () => {
    if (dir) await rm(dir, { recursive: true, force: true });
  });

  async function callWrapper(name: string, ...params: unknown[]): Promise<WrapperResult> {
    const { stdout } = await execFileAsync(process.execPath, [caller, name, program, JSON.stringify(params)], {
      timeout: 15000,
      maxBuffer: 64 * 1024 * 1024,
    });
    return JSON.parse(stdout) as WrapperResult;
  }

  /** Runs `test` on one case file, and returns the case's result. */
  async function runCase(id: string, body: string): Promise<{ exitCode: number; status: string; violations?: { message: string }[] }> {
    await writeFile(join(dir, "cases", `${id}.yaml`), `id: ${id}\ncommandSet: tool\n${body}`, "utf-8");
    const ran = await execFileAsync(process.execPath, [CLI, "--format", "json", "test", "-c", config, "--case", id], { timeout: 30000 }).then(
      (r) => ({ code: 0, stdout: r.stdout }),
      (e: { code: number; stdout: string }) => ({ code: e.code, stdout: e.stdout }),
    );
    const result = JSON.parse(ran.stdout) as { cases: { id: string; status: string; violations?: { message: string }[] }[] };
    const testCase = result.cases.find((c) => c.id === id)!;
    return { exitCode: ran.code, status: testCase.status, violations: testCase.violations };
  }

  it("an argument that begins with - reaches the handler as an argument, not as an option", async () => {
    const result = await callWrapper("toolRm", { files: ["a.txt", "--force"] });

    expect(result.exitCode).toBe(0);
    expect(JSON.parse(result.stdout)).toEqual({ command: "rm", args: [["a.txt", "--force"]], opts: {}, force: false });
  }, 30000);

  it("an option's value that begins with - reaches the handler as the option's value", async () => {
    const result = await callWrapper("toolRm", { files: ["a.txt"] }, { message: "-Vabc", tag: ["-x", "y"] });

    expect(result.exitCode).toBe(0);
    expect(JSON.parse(result.stdout)).toEqual({ command: "rm", args: [["a.txt"]], opts: { message: "-Vabc", tag: ["-x", "y"] }, force: false });
  }, 30000);

  it("values that do not begin with - reach the handler as before", async () => {
    const result = await callWrapper("toolRm", { files: ["a.txt", "b.txt"] }, { message: "hello", tag: ["t"] });

    expect(result.exitCode).toBe(0);
    expect(JSON.parse(result.stdout)).toEqual({ command: "rm", args: [["a.txt", "b.txt"]], opts: { message: "hello", tag: ["t"] }, force: false });
  }, 30000);

  it("the wrapper returns the whole of an output larger than 1 MiB, with the exit code of the CLI", async () => {
    const result = await callWrapper("toolBig");

    expect(result.exitCode).toBe(0);
    expect(result.stdout.length).toBe(LARGE_OUTPUT + 3);
    expect(result.stdout.endsWith("END")).toBe(true);
  }, 30000);

  it("the wrapper ends with a CLI that reads stdin to its end", async () => {
    const result = await callWrapper("toolCat");

    expect(result.exitCode).toBe(0);
    expect(JSON.parse(result.stdout)).toEqual({ command: "cat", read: 0 });
  }, 30000);

  it("test passes the case's option value that begins with - as the option's value", async () => {
    const result = await runCase("dash", "command: rm\nargs:\n  files: a.txt\noptions:\n  message: -Vabc\nexpect:\n  exitCode: 0\n  stdout:\n    contains: '\"message\":\"-Vabc\"'\n");

    expect([result.exitCode, result.status, result.violations]).toEqual([0, "passed", undefined]);
  }, 30000);

  it("test reads the whole of an output larger than 1 MiB", async () => {
    const result = await runCase("big", "command: big\nexpect:\n  exitCode: 0\n  stdout:\n    contains: END\n");

    expect([result.exitCode, result.status, result.violations]).toEqual([0, "passed", undefined]);
  }, 30000);

  it("test ends a case without stdin whose CLI reads stdin to its end", async () => {
    const result = await runCase("cat", "command: cat\nexpect:\n  exitCode: 0\n  stdout:\n    contains: '\"read\":0'\n");

    expect([result.exitCode, result.status, result.violations]).toEqual([0, "passed", undefined]);
  }, 30000);
});
