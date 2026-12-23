import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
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
  return execFileAsync(process.execPath, [CLI, "--format", "json", ...args], { timeout: 30000 }).then(
    (r) => ({ exitCode: 0, stdout: r.stdout, stderr: r.stderr }),
    (e: { code: number; stdout: string; stderr: string }) => ({ exitCode: e.code, stdout: e.stdout, stderr: e.stderr }),
  );
}

/** A contract of the command set `tool` with the global options and the commands given (YAML under the set). */
function contract(set: string, more = ""): string {
  return `cli_contracts: 0.1.0
info:
  title: T
  version: 1.0.0
command_sets:
  tool:
${set}${more}`;
}

const OK = `        exits:
          '0':
            description: OK.
`;

/** A command `run` with the options given (YAML items under its options). */
function runWith(options: string): string {
  return `    commands:
      run:
        summary: Run.
        options:
${options}${OK}`;
}

/** The global option --force (-f) and --format of every command of the set. */
const GLOBALS = `    global_options:
      - name: force
        aliases: [f]
        schema:
          type: boolean
      - name: format
        value_name: fmt
        schema:
          type: string
`;

/** The declarations that a generated program does not register as declared. */
const PROGRAM_ONLY: Record<string, { yaml: string; error: string }> = {
  "an option of a command with the long flag of the program's version": {
    yaml: contract(runWith(`          - name: version
            value_name: v
            schema:
              type: string
`)),
    error: 'the option "version" of the command "tool.run" uses --version, which the program uses to print its version: rename the option, or change its alias',
  },
  "an option of a command with the alias of the program's version": {
    yaml: contract(runWith(`          - name: verbose
            aliases: [V]
            schema:
              type: boolean
`)),
    error: 'the option "verbose" of the command "tool.run" uses -V, which the program uses to print its version: rename the option, or change its alias',
  },
  "an option of a command with the long flag of --introspect, in a contract that declares effects": {
    yaml: contract(`    commands:
      run:
        summary: Run.
        effects:
          risk_level: low
        options:
          - name: introspect
            schema:
              type: boolean
${OK}`),
    error: 'the option "introspect" of the command "tool.run" uses --introspect, which the program uses as the global option "introspect": rename the option, or change its alias',
  },
  "a global option of the second command set that the first does not declare": {
    yaml: contract(runWith(`          - name: all
            schema:
              type: boolean
`), `  other:
    global_options:
      - name: token
        value_name: token
        required: true
        schema:
          type: string
    commands:
      ls:
        summary: List.
${OK}`),
    error: `the global option "token" of the command set "other" is not declared the same way (apart from its description) among the global options of the first command set "tool", which are the program's global options: declare it the same way there, or declare it as an option of the commands of "other"`,
  },
  "an option of a command of the second command set with an alias of a global option of the first": {
    yaml: contract(GLOBALS + runWith(`          - name: all
            schema:
              type: boolean
`), `  other:
    commands:
      ls:
        summary: List.
        options:
          - name: from
            aliases: [f]
            value_name: path
            schema:
              type: string
${OK}`),
    error: 'the option "from" of the command "other.ls" uses -f, which the program uses as the global option "force": rename the option, or change its alias',
  },
  "an option with two aliases": {
    yaml: contract(runWith(`          - name: message
            aliases: [m, msg]
            value_name: text
            schema:
              type: string
`)),
    error: 'the option "message" of the command "tool.run" has 2 aliases (-m, -msg), and the program registers one: keep one alias',
  },
};

describe("option declarations that a generated program could not read as declared", () => {
  let dir: string;
  let templates: string;

  beforeAll(async () => {
    dir = await mkdtemp(join(tmpdir(), "cli-contracts-option-declarations-"));
    templates = join(dir, "custom-templates");
    await mkdir(templates);
    await writeFile(join(templates, "generator.yaml"), "name: title\ndescription: The title.\nentrypoints:\n  - template: title.hbs\n    output: title.txt\n", "utf-8");
    await writeFile(join(templates, "title.hbs"), "{{info.title}}\n", "utf-8");
  });

  afterAll(async () => {
    if (dir) await rm(dir, { recursive: true, force: true });
  });

  /** Writes the contract and a config of the generators given (YAML under generators), and returns their paths. */
  async function files(name: string, yaml: string, generators: string): Promise<{ contractFile: string; config: string }> {
    const contractFile = join(dir, `${name}.yaml`);
    const config = join(dir, `${name}.config.yaml`);
    await writeFile(contractFile, yaml, "utf-8");
    await writeFile(config, `version: 0.1.0\ninput:\n  files:\n    - ${contractFile}\ngenerators:\n${generators}`, "utf-8");
    return { contractFile, config };
  }

  /** The generators of a config: one of each kind, each writing under its own folder. */
  function generator(name: string, templatesValue: string, options = ""): string {
    return `  ${name}:\n    enabled: true\n    output: ${join(dir, "out", name)}\n    templates: ${templatesValue}\n${options}`;
  }

  it("validate rejects an option of a command whose long flag or alias a global option of its command set uses, and names the place and the remedy", async () => {
    const { contractFile } = await files(
      "overlap",
      contract(GLOBALS + runWith(`          - name: from
            aliases: [f]
            value_name: path
            schema:
              type: string
          - name: format
            required: true
            schema:
              type: string
`)),
      generator("typescript", "builtin:typescript"),
    );

    const ran = await cli(["validate", "-f", contractFile]);

    expect(ran.exitCode).toBe(9);
    const result = JSON.parse(ran.stdout) as { valid: boolean; errors: { path: string; rule: string; message: string }[] };
    expect(result.valid).toBe(false);
    expect(result.errors.map((e) => [e.path, e.rule])).toEqual([
      ["/command_sets/tool/commands/run/options/0", "global-option-overlap"],
      ["/command_sets/tool/commands/run/options/1", "global-option-overlap"],
    ]);
    expect(result.errors[0]!.message).toContain('Option "from" of the command "run" uses -f, which the global option "force" of the command set "tool" uses');
    expect(result.errors[1]!.message).toContain('Option "format" of the command "run" uses --format, which the global option "format" of the command set "tool" uses');
    for (const error of result.errors) expect(error.message).toContain("rename the option of the command, or remove it and use the global option");
  }, 30000);

  it("validate accepts options of a command that a global option of the command set does not use", async () => {
    const { contractFile } = await files(
      "no-overlap",
      contract(GLOBALS + runWith(`          - name: from
            aliases: [F]
            value_name: path
            schema:
              type: string
`)),
      generator("typescript", "builtin:typescript"),
    );

    const ran = await cli(["validate", "-f", contractFile]);

    expect([ran.exitCode, (JSON.parse(ran.stdout) as { valid: boolean }).valid]).toEqual([0, true]);
  }, 30000);

  it("a global option of the second command set that the first declares apart from its description: the program is generated", async () => {
    const token = (description: string): string =>
      `    global_options:\n      - name: token\n        description: ${description}\n        value_name: token\n        schema:\n          type: string\n`;
    const { config } = await files(
      "same-global",
      contract(token("The token of tool.") + runWith(`          - name: all
            schema:
              type: boolean
`), `  other:
${token("The token of other.")}    commands:
      ls:
        summary: List.
${OK}`),
      generator("typescript", "builtin:typescript") + generator("go", "builtin:go", "    options:\n      package: tool\n"),
    );

    const generate = await cli(["generate", "-c", config]);

    expect(generate.exitCode).toBe(0);
    expect((JSON.parse(generate.stdout) as { generators: { name: string; status: string }[] }).generators.map((g) => [g.name, g.status])).toEqual([
      ["typescript", "success"],
      ["go", "success"],
    ]);
  }, 60000);

  for (const [what, { yaml, error }] of Object.entries(PROGRAM_ONLY)) {
    it(`${what}: the generation of the program fails and names the place and the remedy; validate, docs and the generations without a program succeed`, async () => {
      const name = what.replace(/[^a-z]+/g, "-");
      const { contractFile, config } = await files(
        name,
        yaml,
        generator("typescript", "builtin:typescript") +
          generator("go", "builtin:go", "    options:\n      package: tool\n") +
          generator("types", "builtin:typescript", "    options:\n      emitProgram: false\n") +
          generator("custom", templates),
      );

      const validate = await cli(["validate", "-f", contractFile]);
      const generate = await cli(["generate", "-c", config]);
      const docs = await cli(["docs", "-f", contractFile, "-o", join(dir, "out", `${name}-docs`)]);

      expect([validate.exitCode, (JSON.parse(validate.stdout) as { valid: boolean }).valid]).toEqual([0, true]);
      expect(generate.exitCode).toBe(5);
      const generators = (JSON.parse(generate.stdout) as { generators: { name: string; status: string; error?: string }[] }).generators;
      expect(generators.map((g) => [g.name, g.status])).toEqual([
        ["typescript", "failed"],
        ["go", "failed"],
        ["types", "success"],
        ["custom", "success"],
      ]);
      for (const g of generators.filter((x) => x.status === "failed")) {
        expect(g.error).toContain("Cannot generate the program: ");
        expect(g.error).toContain(error);
      }
      expect(docs.exitCode).toBe(0);
    }, 60000);
  }
});
