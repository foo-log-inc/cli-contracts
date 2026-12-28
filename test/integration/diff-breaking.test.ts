import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const execFileAsync = promisify(execFile);
const CLI = resolve(import.meta.dirname, "../../dist/cli.js");

const BASE = `cli_contracts: 0.1.0
info:
  title: T
  version: 1.0.0
command_sets:
  tool:
    executable: tool
    global_options:
      - name: verbose
        aliases: [v]
        schema:
          type: boolean
    commands:
      run:
        summary: Run.
        arguments:
          - name: src
            required: true
            schema:
              type: string
          - name: dest
            schema:
              type: string
          - name: rest
            variadic: true
            schema:
              type: string
        options:
          - name: mode
            aliases: [m]
            schema:
              type: string
              enum: [fast, slow]
          - name: color
            schema:
              type: boolean
              default: true
          - name: tag
            repeatable: true
            schema:
              type: string
          - name: count
            schema:
              type: integer
              minimum: 0
              maximum: 10
          - name: meta
            schema:
              $ref: '#/components/schemas/Meta'
          - name: flags
            schema:
              $ref: '#/components/schemas/Flags'
        exits:
          '0':
            description: OK.
            stdout:
              format: json
              schema:
                type: object
                required: [status]
                additionalProperties: true
                properties:
                  status:
                    type: string
                    enum: [ok, partial]
          '1':
            description: Failed.
            stderr:
              format: text
      stop:
        summary: Stop.
        exits:
          '0':
            description: OK.
components:
  schemas:
    Meta:
      type: object
      properties:
        n:
          type: integer
      additionalProperties:
        type: string
    Flags:
      type: object
      additionalProperties: false
`;

/** Replaces `from` in the base contract (which must have it once) with `to`. */
function changed(from: string, to: string): string {
  if (BASE.split(from).length !== 2) throw new Error(`the base contract has ${JSON.stringify(from)} other than once`);
  return BASE.replace(from, to);
}

/** Each change that the README lists as breaking: the contract with it, and the path of the change diff reports. */
const BREAKING: [string, string, string][] = [
  ["a removed command set", BASE.replace(/command_sets:\n  tool:/, "command_sets:\n  other:"), "/command_sets/tool"],
  ["a removed command", changed("      stop:\n        summary: Stop.\n        exits:\n          '0':\n            description: OK.\n", ""), "/command_sets/tool/commands/stop"],
  ["a changed path", changed("      stop:\n        summary: Stop.\n", "      stop:\n        summary: Stop.\n        path: [halt]\n"), "/command_sets/tool/commands/stop/path"],
  ["a changed executable", changed("    executable: tool\n", "    executable: tool2\n"), "/command_sets/tool/executable"],
  ["a removed argument", changed("          - name: rest\n            variadic: true\n            schema:\n              type: string\n", ""), "/command_sets/tool/commands/run/arguments/rest"],
  [
    "reordered arguments",
    changed(
      "          - name: src\n            required: true\n            schema:\n              type: string\n          - name: dest\n            schema:\n              type: string\n",
      "          - name: dest\n            schema:\n              type: string\n          - name: src\n            required: true\n            schema:\n              type: string\n",
    ),
    "/command_sets/tool/commands/run/arguments/",
  ],
  ["an added required option", changed("        options:\n", "        options:\n          - name: token\n            required: true\n            schema:\n              type: string\n"), "/command_sets/tool/commands/run/options/token"],
  ["an added required argument", BASE.replace("      stop:\n        summary: Stop.\n", "      stop:\n        summary: Stop.\n        arguments:\n          - name: id\n            required: true\n            schema:\n              type: string\n"), "/command_sets/tool/commands/stop/arguments/id"],
  ["an argument that became required", changed("          - name: dest\n            schema:", "          - name: dest\n            required: true\n            schema:"), "/command_sets/tool/commands/run/arguments/dest"],
  ["an option that became required", changed("          - name: tag\n            repeatable: true\n", "          - name: tag\n            required: true\n            repeatable: true\n"), "/command_sets/tool/commands/run/options/tag"],
  ["a variadic argument that is no longer variadic", changed("          - name: rest\n            variadic: true\n", "          - name: rest\n"), "/command_sets/tool/commands/run/arguments/rest"],
  ["a removed option", changed("          - name: tag\n            repeatable: true\n            schema:\n              type: string\n", ""), "/command_sets/tool/commands/run/options/tag"],
  ["a removed global option", changed("    global_options:\n      - name: verbose\n        aliases: [v]\n        schema:\n          type: boolean\n", ""), "/command_sets/tool/global_options/verbose"],
  ["a removed alias", changed("          - name: mode\n            aliases: [m]\n", "          - name: mode\n"), "/command_sets/tool/commands/run/options/mode"],
  ["a removed alias of a global option", changed("        aliases: [v]\n", ""), "/command_sets/tool/global_options/verbose"],
  ["a removed --no-<name>", changed("              type: boolean\n              default: true\n", "              type: boolean\n"), "/command_sets/tool/commands/run/options/color"],
  ["an option given twice that is no longer accepted", changed("command_sets:\n", "program:\n  repeated_options: reject\ncommand_sets:\n"), "/program/repeated_options"],
  ["a removed built-in extract command", changed("command_sets:\n", "program:\n  builtin_extract: false\ncommand_sets:\n"), "/program/builtin_extract"],
  ["a repeatable option that is no longer repeatable", changed("            repeatable: true\n", ""), "/command_sets/tool/commands/run/options/tag"],
  ["a removed exit code", changed("          '1':\n            description: Failed.\n            stderr:\n              format: text\n", ""), "/command_sets/tool/commands/run/exits/1"],
  ["a removed stdout", changed("            stdout:\n              format: json\n              schema:\n                type: object\n                required: [status]\n                additionalProperties: true\n                properties:\n                  status:\n                    type: string\n                    enum: [ok, partial]\n", ""), "/command_sets/tool/commands/run/exits/0/stdout"],
  ["a removed stderr", changed("            stderr:\n              format: text\n", ""), "/command_sets/tool/commands/run/exits/1/stderr"],
  ["a changed format", changed("              format: text\n", "              format: json\n"), "/command_sets/tool/commands/run/exits/1/stderr"],
  ["an option type from string to integer", changed("          - name: tag\n            repeatable: true\n            schema:\n              type: string\n", "          - name: tag\n            repeatable: true\n            schema:\n              type: integer\n"), "/command_sets/tool/commands/run/options/tag"],
  ["a removed enum value of an option", changed("enum: [fast, slow]", "enum: [fast]"), "/command_sets/tool/commands/run/options/mode"],
  ["a raised minimum of an option", changed("              minimum: 0\n", "              minimum: 1\n"), "/command_sets/tool/commands/run/options/count"],
  ["an added pattern of an argument", changed("          - name: dest\n            schema:\n              type: string\n", "          - name: dest\n            schema:\n              type: string\n              pattern: '^a'\n"), "/command_sets/tool/commands/run/arguments/dest"],
  ["a removed property of an option whose additionalProperties does not accept its values", changed("      properties:\n        n:\n          type: integer\n", ""), "/command_sets/tool/commands/run/options/meta"],
  ["an added enum value of an output", changed("enum: [ok, partial]", "enum: [ok, partial, failed]"), "/command_sets/tool/commands/run/exits/0/stdout"],
  ["an output property that is no longer required", changed("                required: [status]\n", ""), "/command_sets/tool/commands/run/exits/0/stdout"],
];

/** Changes that keep every invocation and every output of the old contract valid. */
const COMPATIBLE: [string, string][] = [
  ["a built-in extract command that the contract says the program has", changed("command_sets:\n", "program:\n  builtin_extract: true\ncommand_sets:\n")],
  ["an added optional option", changed("        options:\n", "        options:\n          - name: dry-run\n            schema:\n              type: boolean\n")],
  ["an added optional argument of a command", BASE.replace("      stop:\n        summary: Stop.\n", "      stop:\n        summary: Stop.\n        arguments:\n          - name: id\n            schema:\n              type: string\n")],
  ["an added enum value of an option", changed("enum: [fast, slow]", "enum: [fast, slow, auto]")],
  ["an argument that is no longer required", changed("          - name: src\n            required: true\n", "          - name: src\n")],
  ["an option type from integer to number", changed("              type: integer\n              minimum: 0\n", "              type: number\n              minimum: 0\n")],
  ["a lowered minimum of an option", changed("              minimum: 0\n", "              minimum: -1\n")],
  ["a removed enum value of an output", changed("enum: [ok, partial]", "enum: [ok]")],
  ["an added exit code", changed("      stop:\n        summary: Stop.\n        exits:\n          '0':\n            description: OK.\n", "      stop:\n        summary: Stop.\n        exits:\n          '0':\n            description: OK.\n          '3':\n            description: Busy.\n")],
  ["an added command", changed("      stop:\n", "      start:\n        summary: Start.\n        exits:\n          '0':\n            description: OK.\n      stop:\n")],
  ["an additionalProperties: true added to the schema of an option", changed("          - name: tag\n            repeatable: true\n            schema:\n              type: string\n", "          - name: tag\n            repeatable: true\n            schema:\n              type: string\n              additionalProperties: true\n")],
  ["an additionalProperties: true removed from the schema of an output", changed("                additionalProperties: true\n", "")],
  ["an additionalProperties: false of an option relaxed to a schema", changed("      additionalProperties: false\n", "      additionalProperties:\n        type: string\n")],
  ["a changed index of an argument, which does not move it", changed("          - name: src\n            required: true\n", "          - name: src\n            index: 2\n            required: true\n")],
  ["a changed description", changed("        summary: Run.\n", "        summary: Run it.\n").replace("description: Failed.", "description: It failed.")],
];

interface Diff {
  has_breaking_changes: boolean;
  changes: { type: string; path: string; breaking: boolean; description: string }[];
}

describe("diff reports the breaking changes that the README lists", () => {
  let dir: string;
  let oldFile: string;

  beforeAll(async () => {
    dir = await mkdtemp(join(tmpdir(), "cli-contracts-diff-"));
    oldFile = join(dir, "old.yaml");
    await writeFile(oldFile, BASE, "utf-8");
  });

  afterAll(async () => {
    if (dir) await rm(dir, { recursive: true, force: true });
  });

  async function diff(name: string, contract: string): Promise<{ exitCode: number; result: Diff }> {
    const newFile = join(dir, `${name.replace(/[^a-z]+/g, "-")}.yaml`);
    await writeFile(newFile, contract, "utf-8");
    const ran = await execFileAsync(process.execPath, [CLI, "--format", "json", "diff", oldFile, newFile], { timeout: 30000 }).then(
      (r) => ({ code: 0, stdout: r.stdout }),
      (e: { code: number; stdout: string; stderr: string }) => ({ code: e.code, stdout: e.stdout || e.stderr }),
    );
    return { exitCode: ran.code, result: JSON.parse(ran.stdout) as Diff };
  }

  it("the base contract is valid, and has no change from itself", async () => {
    const validate = await execFileAsync(process.execPath, [CLI, "--format", "json", "validate", "-f", oldFile]);
    const { exitCode, result } = await diff("same", BASE);

    expect(JSON.parse(validate.stdout).valid).toBe(true);
    expect([exitCode, result.changes]).toEqual([0, []]);
  }, 30000);

  for (const [what, contract, path] of BREAKING) {
    it(`${what} is breaking: diff ends with exit code 7`, async () => {
      const { exitCode, result } = await diff(what, contract);

      expect(exitCode).toBe(7);
      expect(result.has_breaking_changes).toBe(true);
      expect(result.changes.filter((c) => c.breaking).map((c) => c.path)).toContainEqual(expect.stringContaining(path));
    }, 30000);
  }

  for (const [what, contract] of COMPATIBLE) {
    it(`${what} is not breaking: diff ends with exit code 0`, async () => {
      const { exitCode, result } = await diff(what, contract);

      expect([exitCode, result.changes.filter((c) => c.breaking)]).toEqual([0, []]);
    }, 30000);
  }

  it("old and new are required, and --base, --head, --contract-path and --text are not options of diff", async () => {
    const missing = await execFileAsync(process.execPath, [CLI, "diff", oldFile]).then(
      () => 0,
      (e: { code: number }) => e.code,
    );
    const base = await execFileAsync(process.execPath, [CLI, "diff", "--base", "main", "--head", "HEAD"]).then(
      () => ({ code: 0, stderr: "" }),
      (e: { code: number; stderr: string }) => ({ code: e.code, stderr: e.stderr }),
    );

    expect(missing).toBe(2);
    expect(base.code).toBe(2);
    expect(JSON.parse(base.stderr)).toEqual({ code: "INVALID_ARGS", message: "error: unknown option" });
  }, 30000);
});
