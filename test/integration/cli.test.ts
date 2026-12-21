import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdir, mkdtemp, rm, readFile, writeFile, access } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { parseYaml } from "ssot-contracts/yaml";
import {
  LARGE_CONTRACT_COMMAND_SET,
  largeContractYaml,
} from "../fixtures/large-contract.js";

const execFileAsync = promisify(execFile);
const CLI = resolve(import.meta.dirname, "../../dist/cli.js");
const FIXTURES = resolve(import.meta.dirname, "../fixtures");

async function runCli(
  args: string[],
  { format = "json" }: { format?: "json" | "yaml" } = {},
): Promise<{ exitCode: number; stdout: string; stderr: string }> {
  const fullArgs = format ? ["--format", format, ...args] : args;
  try {
    const result = await execFileAsync("node", [CLI, ...fullArgs], {
      timeout: 15000,
    });
    return { exitCode: 0, stdout: result.stdout, stderr: result.stderr };
  } catch (err: unknown) {
    const e = err as { code?: number; stdout?: string; stderr?: string };
    return {
      exitCode: typeof e.code === "number" ? e.code : 1,
      stdout: e.stdout ?? "",
      stderr: e.stderr ?? "",
    };
  }
}

describe("CLI integration", () => {
  // ── version ────────────────────────────────────────────
  it("prints version with --version", async () => {
    const { stdout } = await runCli(["--version"]);
    expect(stdout.trim()).toMatch(/^\d+\.\d+\.\d+$/);
  });

  // ── init ───────────────────────────────────────────────
  describe("init", () => {
    let tmpDir: string;

    beforeEach(async () => {
      tmpDir = await mkdtemp(join(tmpdir(), "cli-contracts-test-"));
    });

    afterEach(async () => {
      await rm(tmpDir, { recursive: true, force: true });
    });

    it("creates a contract file", async () => {
      const { exitCode, stdout } = await runCli([
        "init",
        "--name",
        "foo",
        "--output",
        tmpDir,
      ]);
      expect(exitCode).toBe(0);
      const result = JSON.parse(stdout);
      expect(result.contractFile).toContain("cli-contract.yaml");

      const contractPath = join(tmpDir, "cli-contract.yaml");
      await access(contractPath);
      const content = await readFile(contractPath, "utf-8");
      expect(content).toContain("cli_contracts");
      expect(content).toContain("foo");
    });

    it("creates contract + config with --with-config", async () => {
      const { exitCode, stdout } = await runCli([
        "init",
        "--name",
        "bar",
        "--output",
        tmpDir,
        "--with-config",
      ]);
      expect(exitCode).toBe(0);
      const result = JSON.parse(stdout);
      expect(result.configFile).toContain("cli-contracts.config.yaml");

      await access(join(tmpDir, "cli-contracts.config.yaml"));
    });

    it("creates multiple command sets with --multi-command-set", async () => {
      const { exitCode, stdout } = await runCli([
        "init",
        "--name",
        "multi",
        "--multi-command-set",
        "--output",
        tmpDir,
      ]);
      expect(exitCode).toBe(0);

      const content = await readFile(
        join(tmpDir, "cli-contract.yaml"),
        "utf-8",
      );
      expect(content).toContain("multi");
      expect(content).toContain("multi-admin");
    });

    it("exits 4 when file already exists", async () => {
      await runCli(["init", "--output", tmpDir]);
      const { exitCode, stderr } = await runCli([
        "init",
        "--output",
        tmpDir,
      ]);
      expect(exitCode).toBe(4);
      const error = JSON.parse(stderr);
      expect(error.code).toBe("FILE_EXISTS");
    });
  });

  // ── validate ───────────────────────────────────────────
  describe("validate", () => {
    it("validates a valid contract (exit 0)", async () => {
      const { exitCode, stdout } = await runCli([
        "validate",
        "-f",
        resolve(FIXTURES, "valid-contract.yaml"),
      ]);
      expect(exitCode).toBe(0);
      const result = JSON.parse(stdout);
      expect(result.valid).toBe(true);
      expect(result.error_count).toBe(0);
    });

    it("detects errors in invalid contract (exit 9)", async () => {
      const { exitCode, stdout } = await runCli([
        "validate",
        "-f",
        resolve(FIXTURES, "invalid-contract.yaml"),
      ]);
      expect(exitCode).toBe(9);
      const result = JSON.parse(stdout);
      expect(result.valid).toBe(false);
      expect(result.error_count).toBeGreaterThan(0);
    });
  });

  // ── docs ───────────────────────────────────────────────
  describe("docs", () => {
    let tmpDir: string;

    beforeEach(async () => {
      tmpDir = await mkdtemp(join(tmpdir(), "cli-contracts-docs-"));
    });

    afterEach(async () => {
      await rm(tmpDir, { recursive: true, force: true });
    });

    it("generates markdown documentation", async () => {
      const outputPath = join(tmpDir, "cli-reference.md");
      const { exitCode } = await runCli([
        "docs",
        "-f",
        resolve(FIXTURES, "valid-contract.yaml"),
        "-o",
        outputPath,
      ]);
      expect(exitCode).toBe(0);

      const md = await readFile(outputPath, "utf-8");
      expect(md).toContain("# Test CLI");
      expect(md).toContain("## test-cli");
      expect(md).toContain("### users.list");
      expect(md).toContain("### users.import");
    });

    const contracts = [resolve(FIXTURES, "valid-contract.yaml"), resolve(FIXTURES, "minimal-contract.yaml")];

    it("fails with exit 5, writing nothing, when two contract files would write the same file", async () => {
      const outputPath = join(tmpDir, "cli-reference.md");
      const { exitCode, stdout } = await runCli(["docs", "-f", contracts[0]!, "-f", contracts[1]!, "-o", outputPath]);

      expect(exitCode).toBe(5);
      expect(JSON.parse(stdout)).toEqual({
        generators: [
          { name: "markdown", status: "failed", files: [], error: `${contracts[0]} and ${contracts[1]} write the same file '${outputPath}'` },
        ],
      });
      await expect(access(outputPath)).rejects.toThrow();
    }, 30000);

    it("writes each contract file to its own --output, one run per contract file", async () => {
      const outputs = [join(tmpDir, "test-cli.md"), join(tmpDir, "minimal.md")];
      const results = await Promise.all(contracts.map((contract, i) => runCli(["docs", "-f", contract, "-o", outputs[i]!])));

      expect(results.map((r) => r.exitCode)).toEqual([0, 0]);
      expect(results.map((r) => JSON.parse(r.stdout))).toEqual(
        outputs.map((output) => ({ generators: [{ name: "markdown", status: "success", files: [output] }] })),
      );
      const [testCli, minimal] = await Promise.all(outputs.map((output) => readFile(output, "utf-8")));
      expect(testCli).toContain("# Test CLI");
      expect(testCli).not.toContain("# Minimal CLI");
      expect(minimal).toContain("# Minimal CLI");
      expect(minimal).not.toContain("# Test CLI");
    }, 30000);

    it("with --dry-run, reports the file it would write and writes nothing", async () => {
      const outputPath = join(tmpDir, "out", "cli-reference.md");
      const { exitCode, stdout } = await runCli(["docs", "--dry-run", "-f", contracts[1]!, "-o", outputPath]);

      expect(exitCode).toBe(0);
      expect(JSON.parse(stdout)).toEqual({ generators: [{ name: "markdown", status: "success", files: [outputPath] }] });
      await expect(access(join(tmpDir, "out"))).rejects.toThrow();
    }, 30000);
  });

  // ── diff ───────────────────────────────────────────────
  describe("diff", () => {
    it("reports no breaking changes for identical files (exit 0)", async () => {
      const f = resolve(FIXTURES, "valid-contract.yaml");
      const { exitCode, stdout } = await runCli(["diff", f, f]);
      expect(exitCode).toBe(0);
      const result = JSON.parse(stdout);
      expect(result.has_breaking_changes).toBe(false);
    });

    it("reports breaking changes when commands are removed (exit 7)", async () => {
      const { exitCode, stdout } = await runCli([
        "diff",
        resolve(FIXTURES, "valid-contract.yaml"),
        resolve(FIXTURES, "minimal-contract.yaml"),
      ]);
      expect(exitCode).toBe(7);
      const result = JSON.parse(stdout);
      expect(result.has_breaking_changes).toBe(true);
      expect(result.breaking_count).toBeGreaterThan(0);
    });
  });

  // ── options whose default is true ──────────────────────
  describe("--no-<name> of an option whose default is true", () => {
    let tmpDir: string;

    beforeEach(async () => {
      tmpDir = await mkdtemp(join(tmpdir(), "cli-contracts-negated-"));
    });

    afterEach(async () => {
      await rm(tmpDir, { recursive: true, force: true });
    });

    it("validate --no-resolve-refs leaves external $ref targets unchecked and still checks the document's own", async () => {
      const contractPath = join(tmpDir, "cli-contract.yaml");
      await writeFile(contractPath, `cli_contracts: 0.1.0
info:
  title: T
  version: 0.1.0
command_sets:
  t:
    commands:
      a:
        summary: A.
        exits:
          '0':
            description: OK.
            stdout:
              format: json
              schema:
                $ref: './missing.yaml#/X'
          '1':
            description: Failed.
            stdout:
              format: json
              schema:
                $ref: '#/components/schemas/Missing'
`, "utf-8");
      const unresolved = async (...flags: string[]) =>
        JSON.parse((await runCli(["validate", "-f", contractPath, ...flags])).stdout)
          .errors.map((e: { path: string }) => e.path);

      const [checked, unchecked] = await Promise.all([unresolved(), unresolved("--no-resolve-refs")]);

      expect(checked).toEqual(["/command_sets/t/commands/a/exits/0/stdout/schema/$ref", "/command_sets/t/commands/a/exits/1/stdout/schema/$ref"]);
      expect(unchecked).toEqual(["/command_sets/t/commands/a/exits/1/stdout/schema/$ref"]);
    }, 30000);

    it("extract --no-include-meta leaves out the extraction metadata", async () => {
      const extract = (format: "json" | "yaml", ...flags: string[]) =>
        runCli(["extract", "--all", "-f", resolve(FIXTURES, "minimal-contract.yaml"), ...flags], { format });

      const [json, jsonNoMeta, yaml, yamlNoMeta] = await Promise.all([
        extract("json"),
        extract("json", "--no-include-meta"),
        extract("yaml"),
        extract("yaml", "--no-include-meta"),
      ]);

      expect(JSON.parse(json.stdout)).toHaveProperty("_meta");
      expect(JSON.parse(jsonNoMeta.stdout)).not.toHaveProperty("_meta");
      expect(yaml.stdout).toContain("extractedAt:");
      expect(yamlNoMeta.stdout).toMatch(/^cli_contracts: 0\.1\.0\n/);
      const { _meta, ...contract } = JSON.parse(json.stdout);
      expect(contract).toEqual(JSON.parse(jsonNoMeta.stdout));
      expect(parseYaml(yaml.stdout)).toEqual([{ ..._meta, extractedAt: expect.any(String) }, contract]);
      expect(parseYaml(yamlNoMeta.stdout)).toEqual([contract]);
    }, 30000);
  });

  // ── LLM commands: invalid input contract ───────────────
  describe("LLM commands with an invalid input contract", () => {
    it.each(["audit", "check-reference", "propose-tests", "propose-agent-policy"])(
      "%s ends with the declared exit 3 and an Error JSON on stderr",
      async (command) => {
        const result = await runCli([command, "-f", resolve(FIXTURES, "invalid-contract.yaml")]);

        expect(result.exitCode).toBe(3);
        expect(result.stdout).toBe("");
        const error = JSON.parse(result.stderr);
        expect(error.code).toBe("CONTRACT_INVALID");
        expect(typeof error.message).toBe("string");
        expect(error.details.valid).toBe(false);
        expect(error.details.error_count).toBeGreaterThan(0);
      },
      30000,
    );
  });

  // ── a failure of the input contract, of an argument or of the agents command ─
  describe("failures the contract declares an exit for", () => {
    let tmpDir: string;

    beforeEach(async () => {
      tmpDir = await mkdtemp(join(tmpdir(), "cli-contracts-failure-"));
    });

    afterEach(async () => {
      await rm(tmpDir, { recursive: true, force: true });
    });

    /** The arguments of each command that reads a contract, for the contract at `contract`. */
    async function contractCommands(contract: string): Promise<Record<string, string[]>> {
      const config = join(tmpDir, "cli-contracts.config.yaml");
      await writeFile(
        config,
        [
          "version: 0.1.0",
          "input:",
          "  files:",
          `    - ${contract}`,
          "generators:",
          "  markdown:",
          "    enabled: true",
          `    output: ${join(tmpDir, "reference.md")}`,
          "    templates: builtin:markdown",
          "",
        ].join("\n"),
        "utf-8",
      );
      return {
        audit: ["audit", "-f", contract],
        "check-reference": ["check-reference", "-f", contract],
        "propose-tests": ["propose-tests", "-f", contract],
        "propose-agent-policy": ["propose-agent-policy", "-f", contract],
        "explain-diff": ["explain-diff", contract, contract],
        generate: ["generate", "-c", config],
        docs: ["docs", "-f", contract, "-o", join(tmpDir, "docs.md")],
        extract: ["extract", "--all", "-f", contract],
        test: ["test", "-c", config],
      };
    }

    /** The commands that read a contract (those named in `only`, when given) end with `exitCode` and an Error JSON of `code` on stderr. */
    async function expectError(contract: string, exitCode: number, code: string, only?: string[]): Promise<Array<{ command: string; message: string }>> {
      const commands = Object.entries(await contractCommands(contract)).filter(([command]) => only === undefined || only.includes(command));
      const results = await Promise.all(commands.map(([, args]) => runCli(args)));
      return commands.map(([command], i) => {
        const result = results[i]!;
        expect([command, result.exitCode, result.stdout]).toEqual([command, exitCode, ""]);
        const error = JSON.parse(result.stderr);
        expect([command, error.code]).toEqual([command, code]);
        expect(typeof error.message).toBe("string");
        return { command, message: error.message as string };
      });
    }

    async function expectContractInvalid(contract: string): Promise<void> {
      await expectError(contract, 3, "CONTRACT_INVALID");
    }

    it("a contract file that does not exist, given on the command line, ends the seven commands that take one there with exit 2 and an Error JSON on stderr", async () => {
      // The contract declares the file `exists: true`: the program rejects the argument before the command runs.
      const errors = await expectError(join(tmpDir, "missing.yaml"), 2, "INVALID_ARGS", [
        "audit",
        "check-reference",
        "propose-tests",
        "propose-agent-policy",
        "explain-diff",
        "docs",
        "extract",
      ]);

      expect(errors.map((e) => [e.command, e.message.endsWith(" is invalid. It must name a file that exists.")])).toEqual(
        errors.map((e) => [e.command, true]),
      );
    }, 60000);

    it("a contract file that does not exist, named in the config, ends generate and test with exit 3 and an Error JSON on stderr", async () => {
      await expectError(join(tmpDir, "missing.yaml"), 3, "CONTRACT_INVALID", ["generate", "test"]);
    }, 60000);

    it("a contract file that is not YAML ends the nine commands that read one with exit 3 and an Error JSON on stderr", async () => {
      const broken = join(tmpDir, "broken.yaml");
      await writeFile(broken, "command_sets: [unclosed\n  - : :\n", "utf-8");
      await expectContractInvalid(broken);
    }, 60000);

    it("extract of a contract whose $ref cannot be resolved ends with exit 3 and an Error JSON on stderr", async () => {
      const result = await runCli(["extract", "--all", "-f", resolve(FIXTURES, "invalid-contract.yaml")]);

      expect([result.exitCode, result.stdout]).toEqual([3, ""]);
      expect(JSON.parse(result.stderr).code).toBe("CONTRACT_INVALID");
    }, 30000);

    it("suggest without a source ends with exit 2 and an Error JSON on stderr, whatever --report-format is", async () => {
      const results = await Promise.all(
        ["json", "yaml", "text"].map((reportFormat) => runCli(["suggest", "--report-format", reportFormat])),
      );

      for (const result of results) {
        expect([result.exitCode, result.stdout]).toEqual([2, ""]);
        expect(JSON.parse(result.stderr).code).toBe("INVALID_ARGS");
      }
    }, 30000);

    it("suggest without a source writes its policy with --introspect, and its help with --help (#195)", async () => {
      const [introspected, help] = await Promise.all([runCli(["suggest", "--introspect"]), runCli(["suggest", "--help"])]);

      expect([introspected.exitCode, introspected.stderr, JSON.parse(introspected.stdout).command]).toEqual([0, "", "suggest"]);
      expect([help.exitCode, help.stderr, help.stdout.split("\n")[0]]).toEqual([0, "", "Usage: cli-contracts suggest [options]"]);
    }, 30000);

    it("bundle of a directory without package.json ends with exit 2 and an Error JSON on stderr", async () => {
      const result = await runCli(["bundle", "-d", tmpDir, "--report-format", "yaml"]);

      expect([result.exitCode, result.stdout]).toEqual([2, ""]);
      expect(JSON.parse(result.stderr).code).toBe("INVALID_PROJECT");
    }, 30000);
  });


  // ── arguments commander rejects ────────────────────────
  describe("arguments commander rejects", () => {
    it("end with the command's declared exit 2 and an Error JSON", async () => {
      const [unknown, noValue, versionSync, agents] = await Promise.all([
        runCli(["validate", "--bogus"]),
        runCli(["validate", "--file"]),
        runCli(["version-sync", "--bogus"]),
        runCli(["agents", "--bogus"]),
      ]);

      for (const result of [unknown, noValue, versionSync, agents]) {
        expect([result.exitCode, JSON.parse(result.stderr).code]).toEqual([2, "INVALID_ARGS"]);
      }
    }, 30000);

    it("end with exit 2 and an Error JSON at the top level too, as every command declares for invalid arguments (#194)", async () => {
      const [command, option, noValue] = await Promise.all([runCli(["frobnicate"]), runCli(["--bogus"]), runCli(["--config"], { format: "" as "json" })]);

      expect([command.exitCode, command.stdout, JSON.parse(command.stderr)]).toEqual([2, "", { code: "INVALID_ARGS", message: "error: unknown command" }]);
      expect([option.exitCode, option.stdout, JSON.parse(option.stderr)]).toEqual([2, "", { code: "INVALID_ARGS", message: "error: unknown option" }]);
      expect([noValue.exitCode, noValue.stdout, JSON.parse(noValue.stderr)]).toEqual([
        2,
        "",
        { code: "INVALID_ARGS", message: "error: option '-c, --config <file>' argument missing" },
      ]);
    }, 30000);

    it("write the help to stderr and exit 1 when no command is given at the top level", async () => {
      const [none, helpOfUnknown] = await Promise.all([runCli([], { format: "" as "json" }), runCli(["help", "nope"], { format: "" as "json" })]);

      for (const result of [none, helpOfUnknown]) {
        expect([result.exitCode, result.stdout, result.stderr.split("\n")[0]]).toEqual([1, "", "Usage: cli-contracts [options] [command]"]);
      }
    }, 30000);
  });

  // ── --format on resolve and agents ─────────────────────
  describe("--format on resolve and agents", () => {
    it("YAML と JSON が同じ値を返す", async () => {
      const [resolved, agents, resolvedYaml, agentsYaml] = await Promise.all([
        // No leading global --format: the flag comes after the command name.
        runCli(["resolve", "-f", resolve(FIXTURES, "minimal-contract.yaml"), "--format", "json"], { format: "" as "json" }),
        runCli(["agents", "-F", "json"], { format: "" as "json" }),
        runCli(["resolve", "-f", resolve(FIXTURES, "minimal-contract.yaml")], { format: "yaml" }),
        runCli(["agents"], { format: "yaml" }),
      ]);

      expect(JSON.parse(resolved.stdout)).toHaveProperty("cli_contracts");
      expect(JSON.parse(agents.stdout)).toHaveProperty("agents");
      expect(parseYaml(resolvedYaml.stdout)).toEqual([JSON.parse(resolved.stdout)]);
      expect(parseYaml(agentsYaml.stdout)).toEqual([JSON.parse(agents.stdout)]);
    }, 30000);
  });

  // ── values outside a declared enum ─────────────────────
  describe("a value outside the enum the contract declares", () => {
    it("ends with exit 2 and an Error JSON", async () => {
      const results = await Promise.all([
        runCli(["validate", "-f", resolve(FIXTURES, "valid-contract.yaml")], { format: "xml" as "json" }),
        runCli(["agents", "--format", "xml"]),
        runCli(["propose-tests", resolve(FIXTURES, "valid-contract.yaml"), "--show-prompt", "--fail-on", "bogus"]),
      ]);

      for (const result of results) {
        expect([result.exitCode, JSON.parse(result.stderr).code]).toEqual([2, "INVALID_ARGS"]);
      }
      expect(JSON.parse(results[2].stderr).message).toBe("error: option '--fail-on <level>' argument is invalid. Allowed choices are warning, error, critical.");
      expect(results[2].stderr).not.toContain("bogus");
    }, 30000);

    it("words the violation without the value given, and writes nothing else", async () => {
      // As commander words it, without the value (which may be a secret given in the wrong place).
      const [global, own, twice] = await Promise.all([
        runCli(["validate"], { format: "xml" as "json" }),
        runCli(["audit", "--adapter", "x"]),
        runCli(["audit", "--adapter", "claude", "--adapter", "x"]),
      ]);

      expect([global.exitCode, global.stdout, global.stderr]).toEqual([
        2,
        "",
        `{\n  "code": "INVALID_ARGS",\n  "message": "error: option '-F, --format <format>' argument is invalid. Allowed choices are yaml, json."\n}\n`,
      ]);
      expect([own.exitCode, own.stdout, own.stderr]).toEqual([
        2,
        "",
        `{\n  "code": "INVALID_ARGS",\n  "message": "error: option '--adapter <name>' argument is invalid. Allowed choices are mock, claude, openai, gemini."\n}\n`,
      ]);
      // The last value of an option given twice is the one it has.
      expect(twice.exitCode).toBe(2);
      expect(JSON.parse(twice.stderr).message).toContain("option '--adapter <name>' argument is invalid");
    }, 30000);
  });

  // ── output larger than a pipe buffer ───────────────────
  describe("output through a pipe", () => {
    let tmpDir: string;

    beforeEach(async () => {
      tmpDir = await mkdtemp(join(tmpdir(), "cli-contracts-pipe-"));
    });

    afterEach(async () => {
      await rm(tmpDir, { recursive: true, force: true });
    });

    it("delivers the whole of an extract larger than one pipe buffer", async () => {
      const commandCount = 3000;
      const contractPath = join(tmpDir, "cli-contract.yaml");
      await writeFile(contractPath, largeContractYaml(commandCount), "utf-8");

      const { exitCode, stdout } = await runCli([
        "extract",
        "--all",
        "-f",
        contractPath,
      ]);

      expect(exitCode).toBe(0);
      expect(stdout.length).toBeGreaterThan(256 * 1024);
      const doc = JSON.parse(stdout);
      expect(
        Object.keys(doc.command_sets[LARGE_CONTRACT_COMMAND_SET].commands),
      ).toHaveLength(commandCount);
    });
  });
});

describe("test: how long a case may run", () => {
  let tmpDir: string;

  beforeEach(async () => {
    tmpDir = await mkdtemp(join(tmpdir(), "cli-contracts-timeout-"));
    await writeFile(
      join(tmpDir, "cli-contract.yaml"),
      "cli_contracts: 0.1.0\ninfo:\n  title: H\n  version: 0.1.0\ncommand_sets:\n  hang:\n    commands:\n      wait:\n        summary: Never ends.\n        exits:\n          '0':\n            description: OK.\n",
      "utf-8",
    );
    // A CLI that runs for a minute.
    await writeFile(join(tmpDir, "hang.mjs"), "setTimeout(() => {}, 60000);\n", "utf-8");
    await mkdir(join(tmpDir, "cases"));
    await writeFile(join(tmpDir, "cases", "wait.yaml"), "id: wait\ncommandSet: hang\ncommand: wait\nexpect:\n  exitCode: 0\n", "utf-8");
  });

  afterEach(async () => {
    await rm(tmpDir, { recursive: true, force: true });
  });

  /** Writes a config whose contract_tests.timeout_ms is `timeoutMs`, and runs `test` with it and `args`. */
  async function runTest(timeoutMs: number, args: string[] = []) {
    const config = join(tmpDir, "cli-contracts.config.yaml");
    await writeFile(
      config,
      [
        "version: 0.1.0",
        "input:",
        "  files:",
        `    - ${join(tmpDir, "cli-contract.yaml")}`,
        "execution_profiles:",
        "  local:",
        "    command_sets:",
        "      hang:",
        `        command: ${process.execPath} ${join(tmpDir, "hang.mjs")}`,
        "contract_tests:",
        "  profile: local",
        `  cases_dir: ${join(tmpDir, "cases")}`,
        `  timeout_ms: ${timeoutMs}`,
        "",
      ].join("\n"),
      "utf-8",
    );
    const result = await runCli(["test", "-c", config, ...args]);
    return { exitCode: result.exitCode, cases: JSON.parse(result.stdout).cases as { id: string; status: string; durationMs: number }[] };
  }

  it("ends a case at contract_tests.timeout_ms of the config", async () => {
    const { exitCode, cases } = await runTest(1000);

    expect([exitCode, cases.map((c) => [c.id, c.status])]).toEqual([6, [["wait", "failed"]]]);
    expect(cases[0]!.durationMs).toBeGreaterThanOrEqual(1000);
    expect(cases[0]!.durationMs).toBeLessThan(10000);
  }, 30000);

  it("ends a case at --timeout, given in place of the config's", async () => {
    const { exitCode, cases } = await runTest(60000, ["--timeout", "1000"]);

    expect([exitCode, cases.map((c) => [c.id, c.status])]).toEqual([6, [["wait", "failed"]]]);
    expect(cases[0]!.durationMs).toBeLessThan(10000);
  }, 30000);
});
