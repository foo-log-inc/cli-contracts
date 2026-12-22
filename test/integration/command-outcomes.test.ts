import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdir, mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const execFileAsync = promisify(execFile);
const CLI = resolve(import.meta.dirname, "../../dist/cli.js");

interface Ran {
  exitCode: number;
  stdout: string;
  stderr: string;
}

async function cli(args: string[]): Promise<Ran> {
  return execFileAsync(process.execPath, [CLI, "--format", "json", ...args], { timeout: 60000 }).then(
    (r) => ({ exitCode: 0, stdout: r.stdout, stderr: r.stderr }),
    (e: { code: number; stdout: string; stderr: string }) => ({ exitCode: e.code, stdout: e.stdout, stderr: e.stderr }),
  );
}

const CONTRACT = `cli_contracts: 0.1.0
info:
  title: T
  version: 1.0.0
command_sets:
  tool:
    commands:
      get:
        summary: Get.
        arguments:
          - name: files
            index: 0
            variadic: true
            schema:
              type: string
        options:
          - name: tag
            value_name: tag
            repeatable: true
            schema:
              type: string
        exits:
          '0':
            description: OK.
          '1':
            description: Failed.
      indexed:
        summary: Indexed.
        arguments:
          - name: first
            index: 1
            schema:
              type: string
          - name: second
            index: 0
            schema:
              type: string
        exits:
          '0':
            description: OK.
      pair:
        summary: Pair.
        arguments:
          - name: first
            schema:
              type: string
          - name: second
            schema:
              type: string
        exits:
          '0':
            description: OK.
      run:
        summary: Run.
        exits:
          '0':
            description: OK.
          '1':
            description: Failed.
`;

/** CLIs a test case runs, by the command set's executable: each is `node <script>`. */
const SCRIPTS: Record<string, string> = {
  // Writes its arguments as JSON.
  "argv.mjs": "process.stdout.write(JSON.stringify(process.argv.slice(2)));\n",
  // Runs for a minute.
  "hang.mjs": "setTimeout(() => {}, 60000);\n",
  // Is ended by a signal.
  "signal.mjs": 'process.kill(process.pid, "SIGKILL");\n',
  // Ends with exit code 0, or 1, when it is asked to end (SIGTERM), and otherwise runs for a minute.
  "term0.mjs": "process.on(\"SIGTERM\", () => process.exit(0));\nsetTimeout(() => {}, 60000);\n",
  "term1.mjs": "process.on(\"SIGTERM\", () => process.exit(1));\nsetTimeout(() => {}, 60000);\n",
};

describe("commands report a failure, a name that is not found and a match as they are", () => {
  let dir: string;
  let contractFile: string;

  beforeAll(async () => {
    dir = await mkdtemp(join(tmpdir(), "cli-contracts-outcomes-"));
    contractFile = join(dir, "cli-contract.yaml");
    await writeFile(contractFile, CONTRACT, "utf-8");
    for (const [name, text] of Object.entries(SCRIPTS)) await writeFile(join(dir, name), text, "utf-8");
  });

  afterAll(async () => {
    if (dir) await rm(dir, { recursive: true, force: true });
  });

  /** Writes a config whose profile `local` runs `command` for the set `tool`, and one case; runs `test` with `args`. */
  async function runTest(name: string, command: string, testCase: string, args: string[] = []): Promise<{ ran: Ran; cases?: { id: string; status: string; violations?: { type: string; message: string }[] }[] }> {
    const cases = join(dir, `${name}-cases`);
    await mkdir(cases, { recursive: true });
    await writeFile(join(cases, "case.yaml"), `id: ${name}\ncommandSet: tool\n${testCase}`, "utf-8");
    const config = join(dir, `${name}.config.yaml`);
    await writeFile(
      config,
      `version: 0.1.0\ninput:\n  files:\n    - ${contractFile}\nexecution_profiles:\n  local:\n    command_sets:\n      tool:\n        command: ${command}\ncontract_tests:\n  profile: local\n  cases_dir: ${cases}\n  timeout_ms: 2000\n`,
      "utf-8",
    );
    const ran = await cli(["test", "-c", config, ...args]);
    return { ran, cases: ran.exitCode === 0 || ran.exitCode === 6 ? (JSON.parse(ran.stdout) as { cases: never[] }).cases : undefined };
  }

  it("test fails a case whose CLI cannot be started, even when the case expects exit code 1", async () => {
    const { ran, cases } = await runTest("missing", join(dir, "no-such-cli"), "command: run\nexpect:\n  exitCode: 1\n");

    expect(ran.exitCode).toBe(6);
    expect(cases!.map((c) => c.status)).toEqual(["failed"]);
    expect(cases![0]!.violations!.map((v) => v.type)).toEqual(["exit_code_mismatch"]);
    expect(cases![0]!.violations![0]!.message).toContain("could not be started");
  }, 30000);

  it("test fails a case whose CLI does not end within the timeout, even when the case expects exit code 1", async () => {
    const { ran, cases } = await runTest("hang", `${process.execPath} ${join(dir, "hang.mjs")}`, "command: run\nexpect:\n  exitCode: 1\n");

    expect(ran.exitCode).toBe(6);
    expect(cases![0]!.violations![0]!.message).toContain("did not end within 2000 ms");
  }, 30000);

  it("test fails a case whose CLI ends at the timeout with the exit code the case expects", async () => {
    const zero = await runTest("term0", `${process.execPath} ${join(dir, "term0.mjs")}`, "command: run\nexpect:\n  exitCode: 0\n");
    const one = await runTest("term1", `${process.execPath} ${join(dir, "term1.mjs")}`, "command: run\nexpect:\n  exitCode: 1\n");

    for (const { ran, cases } of [zero, one]) {
      expect(ran.exitCode).toBe(6);
      expect(cases![0]!.violations![0]!.message).toContain("did not end within 2000 ms");
    }
  }, 30000);

  it("test fails a case whose CLI is ended by a signal, even when the case expects exit code 1", async () => {
    const { ran, cases } = await runTest("signal", `${process.execPath} ${join(dir, "signal.mjs")}`, "command: run\nexpect:\n  exitCode: 1\n");

    expect(ran.exitCode).toBe(6);
    expect(cases![0]!.violations![0]!.message).toContain("was ended by the signal SIGKILL");
  }, 30000);

  it("test gives the arguments in the order the command declares them, whatever the order of the case's keys", async () => {
    const { ran, cases } = await runTest(
      "order",
      `${process.execPath} ${join(dir, "argv.mjs")}`,
      'command: pair\nargs:\n  second: b\n  first: a\nexpect:\n  exitCode: 0\n  stdout:\n    contains: \'["pair","a","b"]\'\n',
    );

    expect([ran.exitCode, cases!.map((c) => [c.status, c.violations])]).toEqual([0, [["passed", undefined]]]);
  }, 30000);

  it("test gives the arguments in the order of their declarations, as the program reads them, whatever their index", async () => {
    const { ran, cases } = await runTest(
      "indexed",
      `${process.execPath} ${join(dir, "argv.mjs")}`,
      'command: indexed\nargs:\n  first: a\n  second: b\nexpect:\n  exitCode: 0\n  stdout:\n    contains: \'["indexed","a","b"]\'\n',
    );

    expect([ran.exitCode, cases!.map((c) => [c.status, c.violations])]).toEqual([0, [["passed", undefined]]]);
  }, 30000);

  it("test rejects a case that gives an argument the command does not declare, as it rejects an undeclared option", async () => {
    const { ran } = await runTest("undeclared", `${process.execPath} ${join(dir, "argv.mjs")}`, "command: pair\nargs:\n  third: c\nexpect:\n  exitCode: 0\n");

    expect(ran.exitCode).toBe(1);
    expect(JSON.parse(ran.stderr).message).toContain('argument "third" is not declared for tool.pair');
  }, 30000);

  it("test gives each item of an array argument, and each value of a repeatable option with its flag", async () => {
    const { ran, cases } = await runTest(
      "arrays",
      `${process.execPath} ${join(dir, "argv.mjs")}`,
      'command: get\nargs:\n  files: [x, y]\noptions:\n  tag: [t1, t2]\nexpect:\n  exitCode: 0\n  stdout:\n    contains: \'["get","x","y","--tag","t1","--tag","t2"]\'\n',
    );

    expect([ran.exitCode, cases!.map((c) => [c.status, c.violations])]).toEqual([0, [["passed", undefined]]]);
  }, 30000);

  it("test ends with exit code 2 for a --profile that the config does not declare, and runs no case", async () => {
    const { ran } = await runTest("profile", `${process.execPath} ${join(dir, "argv.mjs")}`, "command: run\nexpect:\n  exitCode: 0\n", ["--profile", "nope"]);

    expect(ran.exitCode).toBe(2);
    expect(JSON.parse(ran.stderr)).toMatchObject({ code: "INVALID_ARGS" });
    expect(JSON.parse(ran.stderr).message).toContain('"nope"');
  }, 30000);

  it("test ends with exit code 2 for a --case that no case file declares, and runs no case", async () => {
    const { ran } = await runTest("case", `${process.execPath} ${join(dir, "argv.mjs")}`, "command: run\nexpect:\n  exitCode: 0\n", ["--case", "nope"]);

    expect(ran.exitCode).toBe(2);
    expect(JSON.parse(ran.stderr)).toMatchObject({ code: "INVALID_ARGS" });
    expect(JSON.parse(ran.stderr).message).toContain('"nope"');
  }, 30000);

  it("generate ends with exit code 2 for a generator name that the config does not declare, and generates nothing", async () => {
    const config = join(dir, "generate.config.yaml");
    await writeFile(config, `version: 0.1.0\ninput:\n  files:\n    - ${contractFile}\ngenerators:\n  typescript:\n    enabled: true\n    output: ${join(dir, "gen")}\n    templates: builtin:typescript\n`, "utf-8");

    const ran = await cli(["generate", "typescrpt", "-c", config]);

    expect(ran.exitCode).toBe(2);
    expect(JSON.parse(ran.stderr)).toMatchObject({ code: "INVALID_ARGS" });
    expect(JSON.parse(ran.stderr).message).toContain('"typescrpt"');
  }, 30000);

  it("extract ends with exit code 8 for a command ID that the contract does not declare", async () => {
    const ran = await cli(["extract", "nope", "-f", contractFile]);
    const found = await cli(["extract", "tool.get", "-f", contractFile]);

    expect(ran.exitCode).toBe(8);
    expect(JSON.parse(ran.stderr)).toMatchObject({ code: "COMMANDS_NOT_FOUND" });
    expect(JSON.parse(ran.stderr).message).toContain('"nope"');
    expect(found.exitCode).toBe(0);
    expect(Object.keys((JSON.parse(found.stdout) as { command_sets: { tool: { commands: object } } }).command_sets.tool.commands)).toEqual(["get"]);
  }, 30000);

  it("version-sync --check finds the version of the package in a contract that writes it quoted or with a comment", async () => {
    const pkg = join(dir, "package.json");
    await writeFile(pkg, JSON.stringify({ name: "t", version: "1.0.0" }), "utf-8");
    const quoted = join(dir, "quoted.yaml");
    const commented = join(dir, "commented.yaml");
    await writeFile(quoted, CONTRACT.replace("  version: 1.0.0", '  version: "1.0.0"'), "utf-8");
    await writeFile(commented, CONTRACT.replace("  version: 1.0.0", "  version: 1.0.0 # the package version"), "utf-8");

    const ran = await cli(["version-sync", "--check", "-f", quoted, "-f", commented, "--package-file", pkg]);

    expect(ran.exitCode).toBe(0);
    const result = JSON.parse(ran.stdout) as { inSync: boolean; files: { contractVersion: string; status: string }[] };
    expect([result.inSync, result.files.map((f) => [f.contractVersion, f.status])]).toEqual([true, [["1.0.0", "in-sync"], ["1.0.0", "in-sync"]]]);
  }, 30000);

  it("generate --clean keeps the files of every generator that writes under the same output", async () => {
    const out = join(dir, "same-out");
    for (const name of ["first", "second"]) {
      const templates = join(dir, `templates-${name}`);
      await mkdir(templates, { recursive: true });
      await writeFile(join(templates, "generator.yaml"), `name: ${name}\ndescription: ${name}.\nentrypoints:\n  - template: t.hbs\n    output: ${name}.txt\n`, "utf-8");
      await writeFile(join(templates, "t.hbs"), "{{info.title}}\n", "utf-8");
    }
    await mkdir(out, { recursive: true });
    await writeFile(join(out, "stale.txt"), "old\n", "utf-8");
    const config = join(dir, "clean.config.yaml");
    await writeFile(
      config,
      `version: 0.1.0\ninput:\n  files:\n    - ${contractFile}\ngenerators:\n` +
        ["first", "second"].map((name) => `  ${name}:\n    enabled: true\n    output: ${out}\n    templates: ${join(dir, `templates-${name}`)}\n`).join(""),
      "utf-8",
    );

    const ran = await cli(["generate", "--clean", "-c", config]);

    expect(ran.exitCode).toBe(0);
    expect((await readdir(out)).sort()).toEqual(["first.txt", "second.txt"]);
  }, 30000);
});
