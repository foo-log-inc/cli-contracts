import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runContractTests } from "../../../src/commands/test.js";

const CONTRACT = `cli_contracts: 0.1.0
info:
  title: T
  version: 0.1.0
command_sets:
  tool:
    global_options:
      - name: color
        schema:
          type: boolean
          default: true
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
          - name: out-dir
            schema:
              type: string
        exits:
          '0':
            description: OK.
`;

// A second contract file: an LLM-powered command (it has `adapter`) with effects.
const ASSIST_CONTRACT = `cli_contracts: 0.1.0
info:
  title: Assist
  version: 0.1.0
command_sets:
  assist:
    commands:
      review:
        summary: Review.
        options:
          - name: adapter
            schema:
              type: string
        effects:
          network: true
        exits:
          '0':
            description: OK.
`;

describe("runContractTests", () => {
  let dir: string;

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), "cli-contracts-runner-"));
    await mkdir(join(dir, "cases"));
    await writeFile(join(dir, "cli-contract.yaml"), CONTRACT, "utf-8");
    await writeFile(join(dir, "assist-contract.yaml"), ASSIST_CONTRACT, "utf-8");
    // The CLI under test prints the argv the runner hands it.
    await writeFile(join(dir, "argv.mjs"), "process.stdout.write(JSON.stringify(process.argv.slice(2)));\n", "utf-8");
  });

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  const run = (caseId: string) => {
    const argv = { command: `${process.execPath} ${join(dir, "argv.mjs")}` };
    return runContractTests([join(dir, "cli-contract.yaml"), join(dir, "assist-contract.yaml")], {
      casesDir: join(dir, "cases"),
      caseIds: [caseId],
      executionProfiles: { local: { command_sets: { tool: argv, assist: argv } } },
    });
  };

  it.each(["---\n", "id: a\n---\nid: b"])("空または複数のテストケースをファイル名付きで拒否する (%s)", async (text) => {
    const filePath = join(dir, "cases", "invalid.yaml");
    await writeFile(filePath, text);
    await expect(run("a")).rejects.toMatchObject({ name: "ParseError", filePath });
  });

  it("spells each option as the contract declares it, false for a default-true boolean as --no-<name>", async () => {
    await writeFile(join(dir, "cases", "spelled.yaml"), `id: spelled
commandSet: tool
command: build
options:
  manifest: false
  color: false
  dry-run: true
  out-dir: d
expect:
  exitCode: 0
  stdout:
    contains: '["build","--no-manifest","--no-color","--dry-run","--out-dir","d"]'
`, "utf-8");

    const result = await run("spelled");

    expect(result.cases).toEqual([expect.objectContaining({ id: "spelled", status: "passed" })]);
  }, 30000);

  it("finds a case's command set in any of the contract files", async () => {
    await writeFile(join(dir, "cases", "second-file.yaml"), `id: second-file
commandSet: assist
command: review
options:
  adapter: mock
expect:
  exitCode: 0
  stdout:
    contains: '["review","--adapter","mock"]'
`, "utf-8");

    const result = await run("second-file");

    expect(result.cases).toEqual([expect.objectContaining({ id: "second-file", status: "passed" })]);
  }, 30000);

  it("spells the options the generated program adds to the contract's", async () => {
    await writeFile(join(dir, "cases", "show-prompt.yaml"), `id: show-prompt
commandSet: assist
command: review
options:
  show-prompt: true
  introspect: true
expect:
  exitCode: 0
  stdout:
    contains: '["review","--show-prompt","--introspect"]'
`, "utf-8");
    await writeFile(join(dir, "cases", "extract.yaml"), `id: extract
commandSet: assist
command: extract
options:
  all: true
  include-meta: false
expect:
  exitCode: 0
  stdout:
    contains: '["extract","--all","--no-include-meta"]'
`, "utf-8");

    expect((await run("show-prompt")).cases).toEqual([expect.objectContaining({ status: "passed" })]);
    expect((await run("extract")).cases).toEqual([expect.objectContaining({ status: "passed" })]);
  }, 30000);

  it("rejects a case whose option the contract does not declare", async () => {
    await writeFile(join(dir, "cases", "undeclared.yaml"), `id: undeclared
commandSet: tool
command: build
options:
  manifets: false
expect:
  exitCode: 0
`, "utf-8");

    await expect(run("undeclared")).rejects.toThrow(
      'Test case "undeclared": option "manifets" is not declared for tool.build',
    );
  });

  it("gives a case's argv to the command as it is written", async () => {
    const argv = ["build", "--no-such", "extra", "--out-dir=a", "--out-dir", "b", "-x", "", "日本語", "--", "-y"];
    await writeFile(join(dir, "cases", "argv.yaml"), JSON.stringify({ id: "argv", commandSet: "tool", command: "build", argv, expect: { exitCode: 0, stdout: { contains: JSON.stringify(argv) } } }), "utf-8");

    expect((await run("argv")).cases).toEqual([expect.objectContaining({ status: "passed" })]);
  }, 30000);

  it.each([
    ["options", { argv: ["build"], options: { manifest: true } }, "argv is not given with args or options"],
    ["args", { argv: ["build"], args: {} }, "argv is not given with args or options"],
    ["a number", { argv: ["build", 1] }, "argv is a list of strings"],
    ["a text", { argv: "build" }, "argv is a list of strings"],
  ])("rejects a case whose argv comes with %s", async (_name, fields, message) => {
    await writeFile(join(dir, "cases", "bad.yaml"), JSON.stringify({ id: "bad", commandSet: "tool", command: "build", ...fields, expect: { exitCode: 0 } }), "utf-8");

    await expect(run("bad")).rejects.toThrow(`Test case "bad": ${message}`);
  }, 30000);

  it.each([
    ["a key of the case", { descripton: "x", expect: { exitCode: 0 } }, "descripton"],
    ["a key of expect", { expect: { exitCode: 0, stdOut: { absent: true } } }, "expect.stdOut"],
    ["a key of a stream", { expect: { exitCode: 0, stderr: { contain: "x" } } }, "expect.stderr.contain"],
  ])("rejects %s that the format does not declare", async (_name, fields, key) => {
    await writeFile(join(dir, "cases", "typo.yaml"), JSON.stringify({ id: "typo", commandSet: "tool", command: "build", ...fields }), "utf-8");

    await expect(run("typo")).rejects.toThrow(`unknown key ${JSON.stringify(key)}`);
  }, 30000);
});

// A contract whose commands the CLI under test (cli.mjs) tells apart by its first argument.
const PROCESS_CONTRACT = `cli_contracts: 0.1.0
info:
  title: P
  version: 0.1.0
command_sets:
  proc:
    commands:
      fail:
        summary: Write to stderr and exit 1.
        exits:
          '1':
            description: Failed.
      serve:
        summary: The command the program runs without a command name.
        path: []
        exits:
          '0':
            description: OK.
      db.migrate:
        summary: A command whose path is not its id.
        path: [migrate-db]
        exits:
          '0':
            description: OK.
      cat:
        summary: Write what it reads from stdin.
        exits:
          '0':
            description: OK.
`;

// For `fail`, writes "boom" to stderr and exits 1; for `cat`, writes what it reads from stdin after "stdin:";
// otherwise writes its arguments as JSON to stdout.
const PROCESS_CLI = `const argv = process.argv.slice(2);
if (argv[0] === "fail") {
  process.stderr.write("boom: the input is invalid\\n");
  process.exit(1);
} else if (argv[0] === "cat") {
  let input = "";
  process.stdin.setEncoding("utf8");
  process.stdin.on("data", (chunk) => (input += chunk));
  process.stdin.on("end", () => process.stdout.write("stdin:" + input));
} else {
  process.stdout.write(JSON.stringify(argv));
}
`;

describe("runContractTests: the process a case runs", () => {
  let dir: string;

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), "cli-contracts-process-"));
    await mkdir(join(dir, "cases"));
    await writeFile(join(dir, "cli-contract.yaml"), PROCESS_CONTRACT, "utf-8");
    await writeFile(join(dir, "cli.mjs"), PROCESS_CLI, "utf-8");
  });

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  /** Writes the case `id` (its YAML after the id) and runs it. */
  const runCase = async (id: string, body: string) => {
    await writeFile(join(dir, "cases", `${id}.yaml`), `id: ${id}\ncommandSet: proc\n${body}`, "utf-8");
    const result = await runContractTests([join(dir, "cli-contract.yaml")], {
      casesDir: join(dir, "cases"),
      caseIds: [id],
      timeoutMs: 10000,
      executionProfiles: { local: { command_sets: { proc: { command: `${process.execPath} ${join(dir, "cli.mjs")}` } } } },
    });
    return result.cases[0]!;
  };

  it("fails a case whose stderr does not contain expect.stderr.contains", async () => {
    const result = await runCase("stderr-missing", `command: fail
expect:
  exitCode: 1
  stderr:
    contains: not in the output
`);

    expect(result).toMatchObject({
      status: "failed",
      violations: [
        {
          type: "stderr_format_mismatch",
          message: "stderr does not contain expected string",
          expected: "not in the output",
          actual: "boom: the input is invalid\n",
        },
      ],
    });
  }, 30000);

  it("passes a case whose stderr contains expect.stderr.contains", async () => {
    const result = await runCase("stderr-present", `command: fail
expect:
  exitCode: 1
  stderr:
    contains: the input is invalid
`);

    expect(result).toMatchObject({ status: "passed" });
  }, 30000);

  it("names the command on the command line by the contract's path, not by its id", async () => {
    const served = await runCase("path-root", `command: serve
expect:
  exitCode: 0
  stdout:
    contains: '[]'
`);
    const migrated = await runCase("path-other", `command: db.migrate
expect:
  exitCode: 0
  stdout:
    contains: '["migrate-db"]'
`);

    expect([served.status, migrated.status]).toEqual(["passed", "passed"]);
  }, 30000);

  it("rejects a case whose command the contract does not declare", async () => {
    await expect(runCase("undeclared-command", `command: nosuch
expect:
  exitCode: 0
`)).rejects.toThrow('Test case "undeclared-command": command "nosuch" is not declared for proc');
  }, 30000);

  it("writes the case's stdin to the command", async () => {
    const result = await runCase("stdin", `command: cat
stdin: |
  hello
  world
expect:
  exitCode: 0
  stdout:
    contains: "stdin:hello\\nworld\\n"
`);

    expect(result).toMatchObject({ status: "passed" });
  }, 30000);

  it("runs a case whose command ends without reading its stdin", async () => {
    const result = await runCase("stdin-unread", `command: fail
stdin: "${"x".repeat(4 * 1024 * 1024)}"
expect:
  exitCode: 1
`);

    expect(result).toMatchObject({ status: "passed" });
  }, 30000);
});
