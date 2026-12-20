import { describe, it, expect, vi } from "vitest";
import { join, resolve } from "node:path";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";
import { writeGenerated } from "../../helpers/write-generated.js";
import { parseContractFile, parseContractString } from "../../../src/contract-source.js";
import { normalizeContract } from "../../../src/normalizer.js";
import { generateTypeScript } from "../../../src/generators/typescript.js";

const FIXTURES = resolve(import.meta.dirname, "../../fixtures");

/** A contract of one command set `tool` with the given commands (and, after them, further keys of the set). */
function contractOf(commands: string, setKeys = ""): string {
  return `
cli_contracts: 0.1.0
info:
  title: T
  version: 0.1.0
command_sets:
  tool:
    commands:
${commands}${setKeys}`;
}

const OK_EXIT = `        exits:
          '0':
            description: OK.
`;

function command(id: string, summary: string, body = ""): string {
  return `      ${id}:
        summary: ${summary}
${body}${OK_EXIT}`;
}

async function programOf(contract: string): Promise<string> {
  return generateTypeScript(await normalizeContract(await parseContractString(contract)))["program.ts"];
}

/**
 * The program with the type of each handler's options (`export type <Command>HandlerOptions = …;`)
 * written in place of its name in the handler signatures, to read the signature with the type it names.
 */
function handlerOptionsInlined(program: string): string {
  const types = new Map([...program.matchAll(/^export type (\w+HandlerOptions) = (.*);$/gm)].map((m) => [m[1]!, m[2]!]));
  return program.replace(/options: (\w+HandlerOptions)\b/g, (all, name: string) => (types.has(name) ? `options: ${types.get(name)}` : all));
}

type Handlers = Record<string, (...params: never[]) => Promise<unknown>>;

interface ProgramOptions {
  onUsageError?: (error: { code: string; exitCode: number; message: string }, command: { name(): string; exitCodes: readonly number[] }) => number;
}

interface Result {
  stdout: string;
  stderr: string;
  /** The code the program exited with, undefined when it did not exit. */
  exitCode: number | undefined;
}

/** A program generated from a contract, bundled and loaded as a consumer would run it. */
interface LoadedProgram {
  createProgram: (handlers: Handlers, version: string, options?: ProgramOptions) => { parse(argv?: readonly string[]): Promise<void> };
  /** Runs an invocation in this process: what the program writes, and the exit it asks for. */
  run(handlers: Handlers, argv: string[], options?: ProgramOptions): Promise<Result>;
  cleanup: () => Promise<void>;
}

async function loadProgram(contract: string): Promise<LoadedProgram> {
  const output = generateTypeScript(await normalizeContract(await parseContractString(contract)), { contractYaml: contract });
  const dir = await mkdtemp(join(tmpdir(), "cli-contracts-program-"));
  writeGenerated(dir, output);
  const bundle = join(dir, "program.mjs");
  // No nodePaths: the generated program imports nothing outside its own files.
  await build({
    entryPoints: [join(dir, "program.ts")],
    outfile: bundle,
    bundle: true,
    format: "esm",
    platform: "node",
    logLevel: "silent",
  });
  const { createProgram } = await import(pathToFileURL(bundle).href);
  const run = async (handlers: Handlers, argv: string[], options: ProgramOptions = {}): Promise<Result> => {
    let stdout = "";
    let stderr = "";
    let exitCode: number | undefined;
    const out = vi.spyOn(process.stdout, "write").mockImplementation((chunk) => ((stdout += String(chunk)), true));
    const err = vi.spyOn(process.stderr, "write").mockImplementation((chunk) => ((stderr += String(chunk)), true));
    const exit = vi.spyOn(process, "exit").mockImplementation(((code?: number) => {
      exitCode = code;
    }) as never);
    try {
      await createProgram(handlers, "0.0.0", options).parse(["node", "tool", ...argv]);
    } finally {
      out.mockRestore();
      err.mockRestore();
      exit.mockRestore();
    }
    return { stdout, stderr, exitCode };
  };
  return { createProgram, run, cleanup: () => rm(dir, { recursive: true, force: true }) };
}

/** Loads the program, runs `body` with it, and removes it. */
async function withProgram(contract: string, body: (program: LoadedProgram) => Promise<void>): Promise<void> {
  const program = await loadProgram(contract);
  try {
    await body(program);
  } finally {
    await program.cleanup();
  }
}

describe("generateTypeScript program.ts", () => {
  it("generates program.ts when emitProgram is true", async () => {
    const doc = await parseContractFile(
      resolve(FIXTURES, "valid-contract.yaml"),
    );
    const ctx = await normalizeContract(doc);
    const output = generateTypeScript(ctx, { emitProgram: true });

    expect(output).toHaveProperty("program.ts");
    expect(output["program.ts"]).toContain("Auto-generated by cli-contracts");
  });

  it("omits program.ts and its runtime when emitProgram is false", async () => {
    const doc = await parseContractFile(
      resolve(FIXTURES, "valid-contract.yaml"),
    );
    const ctx = await normalizeContract(doc);
    const output = generateTypeScript(ctx, { emitProgram: false });

    expect(output).not.toHaveProperty("program.ts");
    expect(output).not.toHaveProperty("program-runtime.ts");
  });

  it("exports createProgram and CommandHandlers", async () => {
    const doc = await parseContractFile(
      resolve(FIXTURES, "valid-contract.yaml"),
    );
    const ctx = await normalizeContract(doc);
    const output = generateTypeScript(ctx);

    expect(output["program.ts"]).toContain("export interface CommandHandlers");
    expect(output["program.ts"]).toContain("export function createProgram");
  });

  it("index.ts re-exports createProgram when program is emitted", async () => {
    const doc = await parseContractFile(
      resolve(FIXTURES, "valid-contract.yaml"),
    );
    const ctx = await normalizeContract(doc);
    const output = generateTypeScript(ctx, { emitProgram: true });

    expect(output["index.ts"]).toContain('export { createProgram }');
    expect(output["index.ts"]).toMatch(
      /export type \{ CommandHandlers, ProgramOptions, Program, UsageCommand, UsageError(, \w+HandlerOptions)+ \} from "\.\/program\.js";/,
    );
  });

  it("the generated files import nothing but each other (no commander)", async () => {
    const yaml = await (await import("node:fs/promises")).readFile(resolve(FIXTURES, "valid-contract-with-effects.yaml"), "utf-8");
    const output = generateTypeScript(await normalizeContract(await parseContractFile(resolve(FIXTURES, "valid-contract-with-effects.yaml"))), {
      contractYaml: yaml,
    });

    expect(output).toHaveProperty("program-runtime.ts");
    for (const [file, content] of Object.entries(output)) {
      const specifiers = [...content.matchAll(/^\s*(?:import|export)\b[^"'\n]*from\s+["']([^"']+)["']/gm)].map((m) => m[1]!);
      expect(
        specifiers.filter((s) => !s.startsWith("./") && !s.startsWith("node:")),
        `${file} imports a package`,
      ).toEqual([]);
    }
  });

  it("dispatches each contract command to its handler, nested under its groups", async () => {
    await withProgram(
      contractOf(
        command("users.list", "List users.") +
          command("users.import", "Import users.") +
          command("logs.filter", "Filter logs.") +
          command("a.b.c", "Deep command.") +
          command("doctor", "Run diagnostics."),
      ),
      async ({ run }) => {
        const calls: string[] = [];
        const handlers = Object.fromEntries(
          ["usersList", "usersImport", "logsFilter", "aBC", "doctor"].map((key) => [key, async () => void calls.push(key)]),
        ) as unknown as Handlers;

        for (const argv of [["users", "list"], ["users", "import"], ["logs", "filter"], ["a", "b", "c"], ["doctor"]]) {
          expect((await run(handlers, argv)).exitCode).toBeUndefined();
        }
        expect(calls).toEqual(["usersList", "usersImport", "logsFilter", "aBC", "doctor"]);

        // A command is named by its path's segments, not by the path as one word.
        const joined = await run(handlers, ["users list"]);
        // A word that is not in the form of a name (it has a space) is not written.
        expect(joined.stderr).toBe("error: unknown command\n");
        expect(joined.exitCode).toBe(1);
        expect(calls).toHaveLength(5);

        const help = (await run(handlers, ["--help"])).stdout;
        for (const name of ["users", "logs", "a", "doctor"]) expect(help).toMatch(new RegExp(`^  ${name}\\b`, "m"));
        expect((await run(handlers, ["users", "--help"])).stdout).toMatch(/^  list\b[\s\S]*^  import\b/m);
      },
    );
  });

  it("calls a loader of the handlers when it runs a command, once for the program, and not for its version, its help or an invalid argument", async () => {
    await withProgram(contractOf(command("doctor", "Run diagnostics.") + command("users.list", "List users.")), async ({ createProgram }) => {
      const calls: string[] = [];
      let loads = 0;
      const loader = (async () => {
        loads += 1;
        return { doctor: async () => void calls.push("doctor"), usersList: async () => void calls.push("usersList") };
      }) as unknown as Handlers;
      const program = createProgram(loader, "1.2.3");
      const out = vi.spyOn(process.stdout, "write").mockImplementation(() => true);
      const err = vi.spyOn(process.stderr, "write").mockImplementation(() => true);
      const exit = vi.spyOn(process, "exit").mockImplementation((() => undefined) as never);
      try {
        for (const argv of [["--version"], ["--help"], ["users", "--help"], ["doctor", "--bogus"], ["frobnicate"]]) {
          await program.parse(["node", "tool", ...argv]);
        }
        expect(loads).toBe(0);
        expect(calls).toEqual([]);

        await program.parse(["node", "tool", "doctor"]);
        await program.parse(["node", "tool", "users", "list"]);
        expect(calls).toEqual(["doctor", "usersList"]);
        expect(loads).toBe(1);
      } finally {
        out.mockRestore();
        err.mockRestore();
        exit.mockRestore();
      }
    });
  });

  it("nested subcommands under the same parent do not duplicate the parent", async () => {
    await withProgram(
      contractOf(command("providers.list", "List providers.") + command("providers.test", "Test a provider.")),
      async ({ run }) => {
        const handlers = { providersList: async () => {}, providersTest: async () => {} } as unknown as Handlers;

        expect(((await run(handlers, ["--help"])).stdout.match(/^  providers\b/gm) ?? [])).toHaveLength(1);
        const group = (await run(handlers, ["providers", "--help"])).stdout;
        expect(group.match(/^  list\b/gm)).toHaveLength(1);
        expect(group.match(/^  test\b/gm)).toHaveLength(1);
      },
    );
  });

  const reviewLeaf = command("review", "Run the review.");
  const reviewChild = command("review.ingest", "Ingest results.");

  for (const [order, commands] of [
    ["before", reviewLeaf + reviewChild],
    ["after", reviewChild + reviewLeaf],
  ] as const) {
    it(`a command with its own action and subcommands dispatches to both when it comes ${order} its subcommands`, async () => {
      await withProgram(contractOf(commands), async ({ run }) => {
        const calls: string[] = [];
        const handlers = {
          review: async () => void calls.push("review"),
          reviewIngest: async () => void calls.push("ingest"),
        } as unknown as Handlers;

        await run(handlers, ["review"]);
        await run(handlers, ["review", "ingest"]);

        expect(calls).toEqual(["review", "ingest"]);
        // One `review` in the program's help; the group's help lists the subcommand once.
        expect((await run(handlers, ["--help"])).stdout.match(/^  review\b/gm)).toHaveLength(1);
        expect((await run(handlers, ["review", "--help"])).stdout.match(/^  ingest\b/gm)).toHaveLength(1);
      });
    });
  }

  it("a subcommand's option of the same name as its parent's reaches the subcommand", async () => {
    const withDryRun = (id: string, summary: string) =>
      command(
        id,
        summary,
        `        options:
          - name: dry-run
            schema:
              type: boolean
              default: false
`,
      );
    await withProgram(
      contractOf(withDryRun("review", "Run the review.") + withDryRun("review.rebaseline", "Rebaseline.")),
      async ({ run }) => {
        const received: Array<[string, unknown]> = [];
        const handlers = {
          review: async (opts: { dryRun?: boolean }) => void received.push(["review", opts.dryRun]),
          reviewRebaseline: async (opts: { dryRun?: boolean }) => void received.push(["rebaseline", opts.dryRun]),
        } as unknown as Handlers;

        await run(handlers, ["review", "rebaseline", "--dry-run"]);
        await run(handlers, ["review", "--dry-run"]);

        expect(received).toEqual([["rebaseline", true], ["review", true]]);
        expect((await run(handlers, ["review", "--help"])).stdout).toMatch(
          /Usage: tool review \[options\] \[command\][\s\S]*--dry-run[\s\S]*rebaseline/,
        );
      },
    );
  });

  it("a missing required option is rejected at its own command, and never at its subcommands", async () => {
    await withProgram(
      contractOf(
        command(
          "review",
          "Run the review.",
          `        options:
          - name: source
            value_name: path
            required: true
            schema:
              type: string
`,
        ) + reviewChild,
      ),
      async ({ run }) => {
        const calls: unknown[] = [];
        const handlers = {
          review: async (opts: { source?: string }) => void calls.push(["review", opts.source]),
          reviewIngest: async () => void calls.push(["ingest"]),
        } as unknown as Handlers;

        for (const argv of [["review", "ingest"], ["review", "--source", "a.md"]]) {
          expect(await run(handlers, argv)).toEqual({ stdout: "", stderr: "", exitCode: undefined });
        }
        expect(await run(handlers, ["review"])).toEqual({
          stdout: "",
          stderr: "error: required option '--source <path>' not specified\n",
          exitCode: 1,
        });
        expect(calls).toEqual([["ingest"], ["review", "a.md"]]);
      },
    );
  });

  it("a boolean option whose default is true is turned off with --no-<name>, and other booleans keep their forms", async () => {
    await withProgram(
      contractOf(
        command(
          "build",
          "Build.",
          `        options:
          - name: manifest
            schema:
              type: boolean
              default: true
          - name: dry-run
            schema:
              type: boolean
              default: false
          - name: verbose
            schema:
              type: boolean
`,
        ),
        `    global_options:
      - name: color
        schema:
          type: boolean
          default: true
`,
      ),
      async ({ run }) => {
        const received: unknown[] = [];
        const handlers = {
          build: async (opts: Record<string, unknown>, parentOpts: Record<string, unknown>) =>
            void received.push({ manifest: opts.manifest, dryRun: opts.dryRun, verbose: opts.verbose, color: parentOpts.color }),
        } as unknown as Handlers;

        await run(handlers, ["build"]);
        await run(handlers, ["build", "--no-manifest", "--no-color"]);
        await run(handlers, ["build", "--manifest", "--dry-run", "--verbose", "--color"]);
        expect(received).toEqual([
          { manifest: true, dryRun: false, verbose: undefined, color: true },
          { manifest: false, dryRun: false, verbose: undefined, color: false },
          { manifest: true, dryRun: true, verbose: true, color: true },
        ]);
        expect((await run(handlers, ["build", "--no-dry-run"])).stderr).toContain("error: unknown option '--no-dry-run'");
        expect((await run(handlers, ["build", "--no-verbose"])).stderr).toContain("error: unknown option '--no-verbose'");
        expect((await run(handlers, ["build", "--help"])).stdout).toMatch(/--manifest +\(default: true\)\n +--no-manifest\n/);
      },
    );
  });

  it("--introspect finds the value of an option whose name has a hyphen", async () => {
    await withProgram(
      contractOf(
        command(
          "deploy",
          "Deploy.",
          `        options:
          - name: force-push
            schema:
              type: boolean
              default: false
            effects:
              risk_level: high
              writes:
                - target: remote
                  destructive: true
`,
        ),
      ),
      async ({ run }) => {
        const log = vi.spyOn(console, "log").mockImplementation(() => {});
        try {
          const ran: string[] = [];
          const handlers = { deploy: async () => void ran.push("deploy") } as unknown as Handlers;
          await run(handlers, ["deploy", "--force-push", "--introspect"]);
          const introspection = JSON.parse(String(log.mock.calls[0]?.[0]));

          expect(introspection.active_options).toEqual(["force-push"]);
          expect(introspection.policy.risk_level).toBe("high");
          // The policy is written instead of running the command.
          expect(ran).toEqual([]);
        } finally {
          log.mockRestore();
        }
      },
    );
  });

  it("an option declared under a no- name reaches the handler under that name, set by its own flag", async () => {
    await withProgram(
      contractOf(
        command(
          "build",
          "Build.",
          `        options:
          - name: no-cache
            description: Disable the cache.
            schema:
              type: boolean
              default: false
            effects:
              risk_level: medium
`,
        ),
        `    global_options:
      - name: no-color
        schema:
          type: boolean
          default: false
`,
      ),
      async ({ run }) => {
        const log = vi.spyOn(console, "log").mockImplementation(() => {});
        try {
          const received: unknown[] = [];
          const handlers = {
            build: async (opts: Record<string, unknown>, parentOpts: Record<string, unknown>) =>
              void received.push({ noCache: opts.noCache, cache: opts.cache, noColor: parentOpts.noColor, color: parentOpts.color }),
          } as unknown as Handlers;

          await run(handlers, ["build"]);
          await run(handlers, ["build", "--no-cache", "--no-color"]);
          expect(received).toEqual([
            { noCache: false, cache: undefined, noColor: false, color: undefined },
            { noCache: true, cache: undefined, noColor: true, color: undefined },
          ]);
          expect((await run(handlers, ["build", "--help"])).stdout).toMatch(/--no-cache +Disable the cache\. \(default: false\)/);

          await run(handlers, ["build", "--no-cache", "--introspect"]);
          expect(JSON.parse(String(log.mock.calls.at(-1)?.[0])).active_options).toEqual(["no-cache"]);
        } finally {
          log.mockRestore();
        }
      },
    );
  });

  it("types an option's value under the key commander gives it", async () => {
    const contract = contractOf(
      command(
        "build",
        "Build.",
        `        options:
          - name: dry_run
            schema:
              type: boolean
`,
      ),
    );
    expect(handlerOptionsInlined(await programOf(contract))).toContain("build: (options: { dry_run?: boolean }");
    await withProgram(contract, async ({ run }) => {
      const received: unknown[] = [];
      const handlers = { build: async (opts: Record<string, unknown>) => void received.push(opts) } as unknown as Handlers;
      await run(handlers, ["build", "--dry_run"]);

      expect(received).toEqual([{ dry_run: true }]);
    });
  });

  it("generates handler entries for each command", async () => {
    const doc = await parseContractFile(
      resolve(FIXTURES, "valid-contract.yaml"),
    );
    const ctx = await normalizeContract(doc);
    const output = generateTypeScript(ctx);
    const program = output["program.ts"];

    expect(program).toContain("usersList:");
    expect(program).toContain("usersImport:");
    expect(program).toContain("logsFilter:");
    expect(program).toContain("tenantsCreate:");
  });

  it("generates option flags from contract", async () => {
    const doc = await parseContractFile(
      resolve(FIXTURES, "valid-contract.yaml"),
    );
    const ctx = await normalizeContract(doc);
    const output = generateTypeScript(ctx);
    const program = output["program.ts"];

    expect(program).toContain("-f, --format");
    expect(program).toContain("-l, --limit");
    expect(program).toContain("-n, --dry-run");
  });

  it("generates argument declarations from contract", async () => {
    const doc = await parseContractFile(
      resolve(FIXTURES, "valid-contract.yaml"),
    );
    const ctx = await normalizeContract(doc);
    const output = generateTypeScript(ctx);
    const program = output["program.ts"];

    expect(program).toContain('<input>');
    expect(program).toContain('<name>');
  });

  it("generates global options", async () => {
    const doc = await parseContractFile(
      resolve(FIXTURES, "valid-contract.yaml"),
    );
    const ctx = await normalizeContract(doc);
    const output = generateTypeScript(ctx);
    const program = output["program.ts"];

    expect(program).toContain("-v, --verbose");
  });

  it("uses safe identifiers for reserved words, and passes the arguments in order", async () => {
    const contract = contractOf(
      command(
        "compare",
        "Compare.",
        `        arguments:
          - name: old
            required: true
            schema:
              type: string
          - name: new
            required: false
            schema:
              type: string
`,
      ),
    );
    expect(handlerOptionsInlined(await programOf(contract))).toContain(
      "compare: (old: string, newArg: string | undefined, options: Record<string, never>, parentOpts: Record<string, never>) => Promise<void>",
    );
    await withProgram(contract, async ({ run }) => {
      const received: unknown[][] = [];
      const handlers = { compare: async (...params: unknown[]) => void received.push(params) } as unknown as Handlers;
      await run(handlers, ["compare", "a", "b"]);
      await run(handlers, ["compare", "a"]);

      expect(received).toEqual([
        ["a", "b", {}, {}],
        ["a", undefined, {}, {}],
      ]);
    });
  });

  it("handler signature and call match for a command with no options", async () => {
    const contract = contractOf(command("check", "Run full verification pipeline for CI."));
    // The options parameter is there even when the command has none.
    expect(handlerOptionsInlined(await programOf(contract))).toContain(
      "check: (options: Record<string, never>, parentOpts: Record<string, never>) => Promise<void>",
    );
    await withProgram(contract, async ({ run }) => {
      const received: unknown[][] = [];
      const handlers = { check: async (...params: unknown[]) => void received.push(params) } as unknown as Handlers;
      await run(handlers, ["check"]);

      expect(received).toEqual([[{}, {}]]);
    });
  });

  it("handler signature and call match for a command with arguments but no options", async () => {
    const contract = contractOf(
      command(
        "deploy",
        "Deploy to target.",
        `        arguments:
          - name: target
            required: true
            schema:
              type: string
          - name: region
            required: false
            schema:
              type: string
`,
      ),
    );
    // The program stops before the handler when a required argument is missing,
    // so only the optional one is typed as possibly absent.
    expect(handlerOptionsInlined(await programOf(contract))).toContain(
      "deploy: (target: string, region: string | undefined, options: Record<string, never>, parentOpts: Record<string, never>) => Promise<void>",
    );
    await withProgram(contract, async ({ run }) => {
      const received: unknown[][] = [];
      const handlers = { deploy: async (...params: unknown[]) => void received.push(params) } as unknown as Handlers;
      await run(handlers, ["deploy", "prod"]);
      await run(handlers, ["deploy", "prod", "eu"]);
      const missing = await run(handlers, ["deploy"]);

      expect(received).toEqual([
        ["prod", undefined, {}, {}],
        ["prod", "eu", {}, {}],
      ]);
      expect([missing.exitCode, missing.stderr]).toEqual([1, "error: missing required argument 'target'\n"]);
    });
  });

  it("handler signature includes typed options for command with options", async () => {
    const contract = contractOf(
      command(
        "build",
        "Build the project.",
        `        options:
          - name: watch
            schema:
              type: boolean
          - name: output-dir
            schema:
              type: string
`,
      ),
    );
    expect(handlerOptionsInlined(await programOf(contract))).toContain(
      "build: (options: { watch?: boolean; outputDir?: string }, parentOpts: { watch?: boolean; outputDir?: string }) => Promise<void>",
    );
    await withProgram(contract, async ({ run }) => {
      const received: unknown[][] = [];
      const handlers = { build: async (...params: unknown[]) => void received.push(params) } as unknown as Handlers;
      await run(handlers, ["build", "--watch", "--output-dir", "dist"]);

      // The second parameter holds the options of the command and its ancestors.
      expect(received).toEqual([[{ watch: true, outputDir: "dist" }, { watch: true, outputDir: "dist" }]]);
    });
  });

  it("handler signature types a repeatable option as string[], the array the program collects", async () => {
    const contract = contractOf(
      command(
        "run",
        "Run.",
        `        options:
          - name: target
            aliases: [t]
            value_name: id
            repeatable: true
            schema:
              type: array
              items:
                type: string
          - name: name
            schema:
              type: string
`,
      ),
    );
    expect(handlerOptionsInlined(await programOf(contract))).toContain(
      "run: (options: { target?: string[]; name?: string }, parentOpts: { target?: string[]; name?: string }) => Promise<void>",
    );
    await withProgram(contract, async ({ run }) => {
      const received: unknown[] = [];
      const handlers = { run: async (opts: unknown) => void received.push(opts) } as unknown as Handlers;
      await run(handlers, ["run", "--target", "a", "--target", "b"]);
      // A repeatable option takes one value each time it is given; the values are collected in the order given.
      await run(handlers, ["run", "-t", "x", "--name", "n", "-t", "y"]);

      expect(received).toEqual([{ target: ["a", "b"] }, { target: ["x", "y"], name: "n" }]);
    });
  });

  it("a value option takes the next argument as its value, a negative number included", async () => {
    await withProgram(
      contractOf(
        command(
          "page",
          "Page.",
          `        options:
          - name: limit
            schema:
              type: integer
`,
        ),
      ),
      async ({ run }) => {
        const received: unknown[] = [];
        const handlers = { page: async (opts: unknown) => void received.push(opts) } as unknown as Handlers;
        const result = await run(handlers, ["page", "--limit", "-5"]);

        expect(result.exitCode).toBeUndefined();
        expect(received).toEqual([{ limit: "-5" }]);
      },
    );
  });

  it("a required option is typed as present, and an invocation without it does not reach the handler", async () => {
    const contract = contractOf(
      command(
        "scaffold",
        "Scaffold.",
        `        options:
          - name: source
            value_name: path
            required: true
            schema:
              type: string
`,
      ),
    );
    expect(handlerOptionsInlined(await programOf(contract))).toContain("scaffold: (options: { source: string }, parentOpts: ");
    await withProgram(contract, async ({ run }) => {
      const received: unknown[] = [];
      const handlers = { scaffold: async (opts: unknown) => void received.push(opts) } as unknown as Handlers;
      const result = await run(handlers, ["scaffold"]);

      expect(result).toEqual({ stdout: "", stderr: "error: required option '--source <path>' not specified\n", exitCode: 1 });
      expect(received).toEqual([]);
    });
  });

  it("minimal contract (no args, no options) generates a program that runs", async () => {
    const doc = await parseContractFile(
      resolve(FIXTURES, "minimal-contract.yaml"),
    );
    const ctx = await normalizeContract(doc);
    const output = generateTypeScript(ctx);
    const program = output["program.ts"];

    expect(handlerOptionsInlined(program)).toContain(
      "hello: (options: Record<string, never>, parentOpts: Record<string, never>) => Promise<void>",
    );
    await withProgram(contractOf(command("hello", "Say hello.")), async ({ run }) => {
      const received: unknown[][] = [];
      const handlers = { hello: async (...params: unknown[]) => void received.push(params) } as unknown as Handlers;
      await run(handlers, ["hello"]);

      expect(received).toEqual([[{}, {}]]);
    });
  });

  it("the name and descriptions come from the contract's summaries", async () => {
    await withProgram(
      `
cli_contracts: 0.1.0
info:
  title: T
  version: 0.1.0
command_sets:
  my-tool:
    summary: My awesome tool.
    commands:
      hello:
        summary: Say hello nicely.
        exits:
          '0':
            description: OK.
`,
      async ({ run }) => {
        const help = (await run({ hello: async () => {} } as unknown as Handlers, ["--help"])).stdout;

        expect(help).toMatch(/^Usage: my-tool \[options\] \[command\]\n\nMy awesome tool\.\n/);
        expect(help).toMatch(/^  hello\s+Say hello nicely\.$/m);
      },
    );
  });

  const groupedContract = (groups: string): string =>
    contractOf(command("components.build", "Build components.") + command("icons.export", "Export icons."), groups);

  it("lists a parent group with the description of its groups entry", async () => {
    await withProgram(
      groupedContract(`    groups:
      components:
        description: Manage design components.
      icons:
        description: Manage icons.
`),
      async ({ run }) => {
        const help = (await run({} as Handlers, ["--help"])).stdout;

        expect(help).toMatch(/^  components\s+Manage design components\.$/m);
        expect(help).toMatch(/^  icons\s+Manage icons\.$/m);
      },
    );
  });

  it("lists a parent group with its group summary when the description is absent", async () => {
    await withProgram(
      contractOf(
        command("components.build", "Build components."),
        `    groups:
      components:
        summary: Component tools.
`,
      ),
      async ({ run }) => {
        expect((await run({} as Handlers, ["--help"])).stdout).toMatch(/^  components\s+Component tools\.$/m);
      },
    );
  });

  it("lists a parent group without a description when groups is absent, and a groups section changes nothing else", async () => {
    const without = await loadProgram(groupedContract(""));
    const withGroups = await loadProgram(
      groupedContract(`    groups:
      components:
        description: Manage design components.
`),
    );
    try {
      const helpWithout = (await without.run({} as Handlers, ["--help"])).stdout;
      const helpWith = (await withGroups.run({} as Handlers, ["--help"])).stdout;

      expect(helpWithout).toMatch(/^  components\n/m);
      expect(helpWithout).toMatch(/^  icons\n/m);
      // The only difference is the description of the matched group.
      expect(helpWith.replace(/^  components\s+Manage design components\.$/m, "  components")).toBe(helpWithout);
      // The group's own help, and what it lists, are the same too.
      expect((await withGroups.run({} as Handlers, ["icons", "--help"])).stdout).toBe(
        (await without.run({} as Handlers, ["icons", "--help"])).stdout,
      );
    } finally {
      await without.cleanup();
      await withGroups.cleanup();
    }
  });

  it("resolves group descriptions at each level of deeper nesting", async () => {
    await withProgram(
      contractOf(
        command("a.b.c", "Deep command."),
        `    groups:
      a:
        description: Group A.
      a.b:
        description: Group A B.
`,
      ),
      async ({ run }) => {
        expect((await run({} as Handlers, ["--help"])).stdout).toMatch(/^  a\s+Group A\.$/m);
        expect((await run({} as Handlers, ["a", "--help"])).stdout).toMatch(/^  b\s+Group A B\.$/m);
      },
    );
  });
});

describe("the contract's enum for an option", () => {
  const contract = contractOf(
    command(
      "convert",
      "Convert.",
      `        options:
          - name: to
            aliases: [t]
            value_name: format
            schema:
              type: string
              enum: [json, yaml]
              default: json
          - name: level
            value_name: level
            repeatable: true
            schema:
              type: array
              items:
                type: string
              enum: [low, high]
`,
    ) +
      command("group.leaf", "A leaf of a group.", ""),
    `    global_options:
      - name: mode
        value_name: mode
        schema:
          type: string
          enum: [fast, slow]
`,
  );

  const handlers = (): { calls: unknown[]; handlers: Handlers } => {
    const calls: unknown[] = [];
    return {
      calls,
      handlers: {
        convert: async (opts: unknown, globals: unknown) => void calls.push([opts, globals]),
        groupLeaf: async (opts: unknown, globals: unknown) => void calls.push([opts, globals]),
      } as unknown as Handlers,
    };
  };

  it("lets a value in the enum, and the default, through to the handler", async () => {
    await withProgram(contract, async ({ run }) => {
      const { calls, handlers: h } = handlers();
      expect((await run(h, ["--mode", "fast", "convert", "--to", "yaml", "--level", "low", "--level", "high"])).exitCode).toBeUndefined();
      expect((await run(h, ["convert"])).exitCode).toBeUndefined();

      expect(calls).toEqual([
        [{ to: "yaml", level: ["low", "high"] }, { to: "yaml", level: ["low", "high"], mode: "fast" }],
        [{ to: "json" }, { to: "json" }],
      ]);
    });
  });

  it("rejects a value outside the enum as an invalid argument, before the handler runs", async () => {
    await withProgram(contract, async ({ run }) => {
      const { calls, handlers: h } = handlers();
      const byFlag = await run(h, ["convert", "--to", "xml"]);
      const byAlias = await run(h, ["convert", "-t", "xml"]);
      const inList = await run(h, ["convert", "--level", "low", "--level", "medium"]);

      const to = "error: option '-t, --to <format>' argument is invalid. Allowed choices are json, yaml.\n";
      expect([byFlag.stderr, byFlag.exitCode, byFlag.stdout]).toEqual([to, 1, ""]);
      expect([byAlias.stderr, byAlias.exitCode]).toEqual([to, 1]);
      expect([inList.stderr, inList.exitCode]).toEqual([
        "error: option '--level <level>' argument is invalid. Allowed choices are low, high.\n",
        1,
      ]);
      expect(calls).toEqual([]);
    });
  });

  it("does not write the value outside the enum, which may be a secret given in the wrong place", async () => {
    await withProgram(contract, async ({ run }) => {
      const { calls, handlers: h } = handlers();
      const result = await run(h, ["convert", "--to", "SECRETVALUE"]);

      expect([result.exitCode, result.stderr]).toEqual([1, "error: option '-t, --to <format>' argument is invalid. Allowed choices are json, yaml.\n"]);
      expect(result.stderr).not.toContain("SECRETVALUE");
      expect(calls).toEqual([]);
    });
  });

  it("checks the options of the command's ancestors too, and in the program's global options", async () => {
    await withProgram(contract, async ({ run }) => {
      const { calls, handlers: h } = handlers();
      const result = await run(h, ["group", "leaf", "--mode", "medium"]);

      expect([result.stderr, result.exitCode]).toEqual([
        "error: option '--mode <mode>' argument is invalid. Allowed choices are fast, slow.\n",
        1,
      ]);
      expect(calls).toEqual([]);
    });
  });

  it("hands the violation to onUsageError as commander's invalid-argument error, with the command's declared exit codes", async () => {
    const declared = contractOf(
      command(
        "convert",
        "Convert.",
        `        options:
          - name: to
            value_name: format
            schema:
              type: string
              enum: [json, yaml]
`,
      ).replace("          '0':", "          '2':\n            description: Invalid arguments.\n          '0':"),
    );
    await withProgram(declared, async ({ run }) => {
      const seen: unknown[] = [];
      const result = await run({ convert: async () => {} } as unknown as Handlers, ["convert", "--to", "xml"], {
        onUsageError(error, command) {
          seen.push([error, command.name(), command.exitCodes]);
          return 2;
        },
      });

      expect(seen).toEqual([
        [
          {
            code: "commander.invalidArgument",
            exitCode: 1,
            message: "error: option '--to <format>' argument is invalid. Allowed choices are json, yaml.",
          },
          "convert",
          [0, 2],
        ],
      ]);
      // The program writes nothing of its own when onUsageError ends the invocation.
      expect([result.stdout, result.stderr, result.exitCode]).toEqual(["", "", 2]);
    });
  });

  it("is checked before --introspect writes a policy", async () => {
    const effects = contractOf(
      command(
        "convert",
        "Convert.",
        `        effects:
          risk_level: low
        options:
          - name: to
            value_name: format
            schema:
              type: string
              enum: [json, yaml]
`,
      ),
    );
    await withProgram(effects, async ({ run }) => {
      const log = vi.spyOn(console, "log").mockImplementation(() => {});
      try {
        const result = await run({ convert: async () => {} } as unknown as Handlers, ["convert", "--to", "xml", "--introspect"]);

        expect([result.exitCode, result.stderr]).toEqual([
          1,
          "error: option '--to <format>' argument is invalid. Allowed choices are json, yaml.\n",
        ]);
        expect(log).not.toHaveBeenCalled();
      } finally {
        log.mockRestore();
      }
    });
  });

  it("is not applied to an option without an enum, or to a boolean", async () => {
    await withProgram(
      contractOf(
        command(
          "plain",
          "Plain.",
          `        options:
          - name: name
            schema:
              type: string
          - name: force
            schema:
              type: boolean
`,
        ),
      ),
      async ({ run }) => {
        const received: unknown[] = [];
        const result = await run({ plain: async (opts: unknown) => void received.push(opts) } as unknown as Handlers, ["plain", "--name", "x", "--force"]);

        expect(result.exitCode).toBeUndefined();
        expect(received).toEqual([{ name: "x", force: true }]);
      },
    );
  });
});

describe("onUsageError's command", () => {
  it("names the command the arguments were rejected at, with the exit codes the contract declares for it", async () => {
    const declared = contractOf(
      command("docs.build", "Build docs.", `        arguments:
          - name: input
            required: true
            schema:
              type: string
`).replace("          '0':", "          '2':\n            description: Invalid arguments.\n          '0':") +
        command("docs.lint", "Lint docs."),
    );
    await withProgram(declared, async ({ run }) => {
      const seen: unknown[] = [];
      const options = {
        onUsageError(error: { code: string }, command: { name(): string; exitCodes: readonly number[] }) {
          seen.push([error.code, command.name(), command.exitCodes]);
          return 2;
        },
      };
      const handlers = { docsBuild: async () => {}, docsLint: async () => {} } as unknown as Handlers;
      await run(handlers, ["docs", "build"], options);
      await run(handlers, ["docs", "lint", "--bogus"], options);
      await run(handlers, ["docs", "nope"], options);
      await run(handlers, ["--bogus"], options);

      expect(seen).toEqual([
        ["commander.missingArgument", "build", [0, 2]],
        ["commander.unknownOption", "lint", [0]],
        ["commander.unknownCommand", "docs", []],
        ["commander.unknownOption", "tool", []],
      ]);
    });
  });

  it("a command that has subcommands, invoked without one, reaches onUsageError with commander.help and its help", async () => {
    await withProgram(contractOf(command("docs.build", "Build docs.") + command("docs.lint", "Lint docs.")), async ({ run }) => {
      const seen: unknown[] = [];
      const options = {
        onUsageError(error: { code: string; exitCode: number; message: string }, command: { name(): string; exitCodes: readonly number[] }) {
          seen.push([error.code, error.exitCode, error.message.split("\n")[0], error.message.endsWith("\n"), command.name(), command.exitCodes]);
          return 2;
        },
      };
      const handlers = { docsBuild: async () => {}, docsLint: async () => {} } as unknown as Handlers;
      const group = await run(handlers, ["docs"], options);
      const program = await run(handlers, [], options);
      const helpCommand = await run(handlers, ["help", "nope"], options);

      expect([group, program, helpCommand].map((r) => [r.exitCode, r.stdout, r.stderr])).toEqual([
        [2, "", ""],
        [2, "", ""],
        [2, "", ""],
      ]);
      expect(seen).toEqual([
        ["commander.help", 1, "Usage: tool docs [options] [command]", false, "docs", []],
        ["commander.help", 1, "Usage: tool [options] [command]", false, "tool", []],
        ["commander.help", 1, "Usage: tool [options] [command]", false, "tool", []],
      ]);
    });
  });

  it("a command that has subcommands, invoked without one and without onUsageError, writes its help to stderr and exits 1", async () => {
    await withProgram(contractOf(command("docs.build", "Build docs.") + command("docs.lint", "Lint docs.")), async ({ run }) => {
      const handlers = { docsBuild: async () => {}, docsLint: async () => {} } as unknown as Handlers;
      const group = await run(handlers, ["docs"]);
      const help = await run(handlers, ["docs", "--help"]);

      expect([group.exitCode, group.stdout, group.stderr]).toEqual([1, "", help.stdout]);
      expect(help.stdout.startsWith("Usage: tool docs [options] [command]\n")).toBe(true);
    });
  });

  it("help and version keep their own exits and do not reach onUsageError", async () => {
    await withProgram(contractOf(command("hello", "Say hello.")), async ({ run }) => {
      const seen: unknown[] = [];
      const options = { onUsageError: (error: { code: string }) => (seen.push(error.code), 2) };
      const help = await run({ hello: async () => {} } as unknown as Handlers, ["hello", "--help"], options);
      const version = await run({ hello: async () => {} } as unknown as Handlers, ["--version"], options);

      expect([help.exitCode, help.stdout.startsWith("Usage: tool hello")]).toEqual([0, true]);
      expect([version.exitCode, version.stdout]).toEqual([0, "0.0.0\n"]);
      expect(seen).toEqual([]);
    });
  });
});

// The checks the program makes before a command's handler runs, of what the
// contract declares: the value of an unknown option is not repeated (#171), the
// pattern and enum of arguments and the pattern of options (#172), the
// constraints (#173) and the files that must exist (#174).
describe("the checks of the contract before a handler runs", () => {
  const SECRET_ID = "^projects/[a-z0-9-]{1,32}/(dev|stg|pro)/[a-z0-9-]{1,64}$";
  const contract = contractOf(
    command(
      "decrypt",
      "Decrypt.",
      `        arguments:
          - name: secret-id
            required: true
            schema:
              type: string
              pattern: '${SECRET_ID}'
        options:
          - name: key-file
            value_name: path
            schema:
              type: string
            file:
              mode: read
              exists: true
          - name: key-stdin
            schema:
              type: boolean
              default: false
          - name: env
            value_name: env
            schema:
              type: string
              pattern: '^(dev|stg|pro)$'
          - name: config
            value_name: path
            schema:
              type: string
              default: /nonexistent/cli-contracts-default.yaml
            file:
              mode: read
              exists: true
        constraints:
          mutuallyExclusive:
            - [key-file, key-stdin]
          requiredOneOf: [key-file, key-stdin]
`,
    ).replace("          '0':", "          '2':\n            description: Invalid arguments.\n          '0':") +
      command(
        "pick",
        "Pick.",
        `        arguments:
          - name: mode
            required: true
            schema:
              type: string
              enum: [fast, slow]
          - name: inputs
            variadic: true
            schema:
              type: array
              items:
                type: string
                pattern: '\\.csv$'
            file:
              mode: read
              exists: true
        options:
          - name: cert
            value_name: cert
            schema:
              type: string
          - name: key
            value_name: key
            schema:
              type: string
          - name: all
            schema:
              type: boolean
        constraints:
          mutuallyExclusive:
            - [inputs, all]
          requiredTogether:
            - [cert, key]
`,
      ),
    `    global_options:
      - name: profile
        value_name: name
        schema:
          type: string
          pattern: '^[a-z]+$'
`,
  );

  const VALID_ID = "projects/acme/dev/db-password";
  /** A file that exists: this test's own source. */
  const EXISTING = import.meta.filename;
  const MISSING = "/nonexistent/cli-contracts-key";

  const recorder = (): { calls: unknown[][]; handlers: Handlers } => {
    const calls: unknown[][] = [];
    return {
      calls,
      handlers: {
        decrypt: async (...params: unknown[]) => void calls.push(["decrypt", ...params.slice(0, 2)]),
        pick: async (...params: unknown[]) => void calls.push(["pick", ...params.slice(0, 3)]),
      } as unknown as Handlers,
    };
  };

  describe("an unknown option given with a value after = (#171)", () => {
    it("is named without its value, which the program does not write", async () => {
      await withProgram(contract, async ({ run }) => {
        const { calls, handlers } = recorder();
        const result = await run(handlers, ["decrypt", VALID_ID, "--key-stdin", "--key=SECRETVALUE"]);
        const near = await run(handlers, ["decrypt", VALID_ID, "--key-stdin", "--key-fil=SECRETVALUE"]);

        expect([result.exitCode, result.stdout, result.stderr]).toEqual([1, "", "error: unknown option\n"]);
        expect(near.stderr).toBe("error: unknown option '--key-fil'\n(Did you mean --key-file?)\n");
        expect(result.stderr + near.stderr).not.toContain("SECRETVALUE");
        expect(calls).toEqual([]);
      });
    });

    it("an unknown short option followed by a value (-kVALUE, -k=VALUE) is named by its flag alone", async () => {
      await withProgram(contract, async ({ run }) => {
        const { calls, handlers } = recorder();
        const attached = await run(handlers, ["decrypt", VALID_ID, "--key-stdin", "-kSECRETVALUE"]);
        const equals = await run(handlers, ["decrypt", VALID_ID, "--key-stdin", "-k=SECRETVALUE"]);

        expect([attached.exitCode, attached.stdout, attached.stderr]).toEqual([1, "", "error: unknown option\n"]);
        expect([equals.exitCode, equals.stderr]).toEqual([1, "error: unknown option\n"]);
        expect(calls).toEqual([]);
      });
    });

    it("an unknown argument read as an option that is not in the form of an option name is not written at all", async () => {
      const pem = "-----BEGIN PRIVATE KEY-----\nMIIEvSECRETVALUE\n-----END PRIVATE KEY-----";
      await withProgram(contract, async ({ run }) => {
        const { calls, handlers } = recorder();
        const results = await Promise.all(
          [pem, "---SECRETVALUE", "--key\nSECRETVALUE", "--key SECRETVALUE", "-\nSECRETVALUE", "-$SECRETVALUE"].map((token) =>
            run(handlers, ["decrypt", VALID_ID, "--key-stdin", token]),
          ),
        );

        expect(results.map((r) => [r.exitCode, r.stdout, r.stderr])).toEqual(results.map(() => [1, "", "error: unknown option\n"]));
        expect(calls).toEqual([]);
      });
    });

    it("an unknown command that is not in the form of a command name is not written, and one that is still is, with its suggestion", async () => {
      await withProgram(contract, async ({ run }) => {
        const { calls, handlers } = recorder();
        const secret = await run(handlers, ["s3cr3t/SECRETVALUE+=="]);
        const multiline = await run(handlers, ["dec\nSECRETVALUE"]);
        const misspelled = await run(handlers, ["decrpyt"]);

        expect([secret.exitCode, secret.stderr]).toEqual([1, "error: unknown command\n"]);
        expect([multiline.exitCode, multiline.stderr]).toEqual([1, "error: unknown command\n"]);
        expect([misspelled.exitCode, misspelled.stderr]).toEqual([1, "error: unknown command 'decrpyt'\n(Did you mean decrypt?)\n"]);
        expect(calls).toEqual([]);
      });
    });

    it("an unknown command or option in the form of a name is written only when a known one is suggested for it", async () => {
      await withProgram(contract, async ({ run }) => {
        const { calls, handlers } = recorder();
        const results = await Promise.all([
          run(handlers, ["AKIAIOSFODNN7EXAMPLE"]),
          run(handlers, ["decrypt", VALID_ID, "--key-stdin", "--AKIAIOSFODNN7EXAMPLE"]),
          run(handlers, ["decrypt", VALID_ID, "--key-stdin", "-AKIAIOSFODNN7EXAMPLE"]),
          run(handlers, ["decrypt", VALID_ID, "--key-stdin", "--AKIAIOSFODNN7EXAMPLE=SECRETVALUE"]),
        ]);
        const suggested = await run(handlers, ["decrypt", VALID_ID, "--key-stdn"]);

        expect(results.map((r) => [r.exitCode, r.stderr])).toEqual([
          [1, "error: unknown command\n"],
          [1, "error: unknown option\n"],
          [1, "error: unknown option\n"],
          [1, "error: unknown option\n"],
        ]);
        expect(suggested.stderr).toBe("error: unknown option '--key-stdn'\n(Did you mean --key-stdin?)\n");
        expect(calls).toEqual([]);
      });
    });

    it("reaches onUsageError without its value", async () => {
      await withProgram(contract, async ({ run }) => {
        const seen: unknown[] = [];
        const result = await run(recorder().handlers, ["decrypt", VALID_ID, "--key=SECRETVALUE"], {
          onUsageError(error) {
            seen.push(error);
            return 2;
          },
        });

        expect(seen).toEqual([{ code: "commander.unknownOption", exitCode: 1, message: "error: unknown option" }]);
        expect([result.exitCode, result.stderr]).toEqual([2, ""]);
      });
    });
  });

  describe("the pattern and enum of arguments and the pattern of options (#172)", () => {
    it("rejects an argument that does not match its pattern, before the handler runs", async () => {
      await withProgram(contract, async ({ run }) => {
        const { calls, handlers } = recorder();
        const invalid = await run(handlers, ["decrypt", "NOT-A-VALID-ID", "--key-stdin"]);
        const longer = await run(handlers, ["decrypt", VALID_ID + "/x", "--key-stdin"]);
        const valid = await run(handlers, ["decrypt", VALID_ID, "--key-stdin"]);

        const message = `error: argument 'secret-id' is invalid. It must match the pattern '${SECRET_ID}'.\n`;
        expect([invalid.exitCode, invalid.stdout, invalid.stderr]).toEqual([1, "", message]);
        expect([longer.exitCode, longer.stderr]).toEqual([1, message]);
        expect(valid.exitCode).toBeUndefined();
        expect(calls).toEqual([["decrypt", VALID_ID, { keyStdin: true, config: "/nonexistent/cli-contracts-default.yaml" }]]);
      });
    });

    it("rejects an option value, of the command or a global option, that does not match its pattern", async () => {
      await withProgram(contract, async ({ run }) => {
        const { calls, handlers } = recorder();
        const env = await run(handlers, ["decrypt", VALID_ID, "--key-stdin", "--env", "prod"]);
        const global = await run(handlers, ["--profile", "Ops1", "decrypt", VALID_ID, "--key-stdin"]);
        const valid = await run(handlers, ["--profile", "ops", "decrypt", VALID_ID, "--key-stdin", "--env=pro"]);

        expect([env.exitCode, env.stderr]).toEqual([1, "error: option '--env <env>' argument is invalid. It must match the pattern '^(dev|stg|pro)$'.\n"]);
        expect([global.exitCode, global.stderr]).toEqual([1, "error: option '--profile <name>' argument is invalid. It must match the pattern '^[a-z]+$'.\n"]);
        expect(valid.exitCode).toBeUndefined();
        expect(calls.length).toBe(1);
      });
    });

    it("rejects an argument outside its enum, and each value of a variadic argument that does not match the pattern of its items", async () => {
      await withProgram(contract, async ({ run }) => {
        const { calls, handlers } = recorder();
        const mode = await run(handlers, ["pick", "medium"]);
        const item = await run(handlers, ["pick", "fast", EXISTING, "b.txt"]);

        expect([mode.exitCode, mode.stderr]).toEqual([1, "error: argument 'mode' is invalid. Allowed choices are fast, slow.\n"]);
        expect([item.exitCode, item.stderr]).toEqual([1, "error: argument 'inputs' is invalid. It must match the pattern '\\.csv$'.\n"]);
        expect(calls).toEqual([]);
      });
    });

    it("hands the violation to onUsageError as commander's invalid-argument error", async () => {
      await withProgram(contract, async ({ run }) => {
        const seen: unknown[] = [];
        await run(recorder().handlers, ["decrypt", "NOT-A-VALID-ID", "--key-stdin"], {
          onUsageError(error, command) {
            seen.push([error.code, command.name(), command.exitCodes]);
            return 2;
          },
        });

        expect(seen).toEqual([["commander.invalidArgument", "decrypt", [0, 2]]]);
      });
    });
  });

  describe("the constraints of a command (#173)", () => {
    it("rejects two members of a mutuallyExclusive group, and none of requiredOneOf, before the handler runs", async () => {
      await withProgram(contract, async ({ run }) => {
        const { calls, handlers } = recorder();
        const both = await run(handlers, ["decrypt", VALID_ID, "--key-file", EXISTING, "--key-stdin"]);
        const neither = await run(handlers, ["decrypt", VALID_ID]);
        const one = await run(handlers, ["decrypt", VALID_ID, "--key-file", EXISTING]);

        expect([both.exitCode, both.stderr]).toEqual([1, "error: option '--key-file <path>' cannot be used with option '--key-stdin'\n"]);
        expect([neither.exitCode, neither.stderr]).toEqual([1, "error: option '--key-file <path>' or option '--key-stdin' is required\n"]);
        expect(one.exitCode).toBeUndefined();
        expect(calls).toEqual([["decrypt", VALID_ID, { keyFile: EXISTING, keyStdin: false, config: "/nonexistent/cli-contracts-default.yaml" }]]);
      });
    });

    it("counts an argument as given when the invocation gives it a value, and checks requiredTogether", async () => {
      await withProgram(contract, async ({ run }) => {
        const { calls, handlers } = recorder();
        const argumentAndOption = await run(handlers, ["pick", "fast", EXISTING.replace(/\.ts$/, ".csv"), "--all"]);
        const cert = await run(handlers, ["pick", "fast", "--cert", "c.pem"]);
        const together = await run(handlers, ["pick", "fast", "--cert", "c.pem", "--key", "k.pem", "--all"]);

        expect([argumentAndOption.exitCode, argumentAndOption.stderr]).toEqual([1, "error: argument 'inputs' cannot be used with option '--all'\n"]);
        expect([cert.exitCode, cert.stderr]).toEqual([1, "error: option '--cert <cert>' cannot be used without option '--key <key>'\n"]);
        expect(together.exitCode).toBeUndefined();
        expect(calls).toEqual([["pick", "fast", [], { cert: "c.pem", key: "k.pem", all: true }]]);
      });
    });

    it("hands a broken constraint to onUsageError with commander's codes", async () => {
      await withProgram(contract, async ({ run }) => {
        const seen: unknown[] = [];
        const options = {
          onUsageError(error: { code: string }) {
            seen.push(error.code);
            return 2;
          },
        };
        await run(recorder().handlers, ["decrypt", VALID_ID, "--key-file", EXISTING, "--key-stdin"], options);
        await run(recorder().handlers, ["decrypt", VALID_ID], options);
        await run(recorder().handlers, ["pick", "fast", "--key", "k.pem"], options);

        expect(seen).toEqual(["commander.conflictingOption", "commander.missingMandatoryOptionValue", "commander.missingMandatoryOptionValue"]);
      });
    });
  });

  describe("the files that must exist (#174)", () => {
    it("rejects an option value naming a file that does not exist, before the handler runs, without writing the path", async () => {
      await withProgram(contract, async ({ run }) => {
        const { calls, handlers } = recorder();
        const missing = await run(handlers, ["decrypt", VALID_ID, "--key-file", MISSING]);

        expect([missing.exitCode, missing.stdout, missing.stderr]).toEqual([
          1,
          "",
          "error: option '--key-file <path>' argument is invalid. It must name a file that exists.\n",
        ]);
        expect(calls).toEqual([]);
      });
    });

    it("rejects an argument naming a file that does not exist, and does not check a default the invocation does not give", async () => {
      await withProgram(contract, async ({ run }) => {
        const { calls, handlers } = recorder();
        const csv = "/nonexistent/cli-contracts-input.csv";
        const argument = await run(handlers, ["pick", "fast", csv]);
        const given = await run(handlers, ["decrypt", VALID_ID, "--key-stdin", "--config", MISSING]);
        const defaulted = await run(handlers, ["decrypt", VALID_ID, "--key-stdin"]);

        expect([argument.exitCode, argument.stderr]).toEqual([1, "error: argument 'inputs' is invalid. It must name a file that exists.\n"]);
        expect([given.exitCode, given.stderr]).toEqual([1, "error: option '--config <path>' argument is invalid. It must name a file that exists.\n"]);
        expect(defaulted.exitCode).toBeUndefined();
        expect(calls).toEqual([["decrypt", VALID_ID, { keyStdin: true, config: "/nonexistent/cli-contracts-default.yaml" }]]);
      });
    });

    it("hands a missing file to onUsageError as commander's invalid-argument error", async () => {
      await withProgram(contract, async ({ run }) => {
        const seen: unknown[] = [];
        const result = await run(recorder().handlers, ["decrypt", VALID_ID, "--key-file", MISSING], {
          onUsageError(error, command) {
            seen.push([error, command.name(), command.exitCodes]);
            return 2;
          },
        });

        expect(seen).toEqual([
          [
            {
              code: "commander.invalidArgument",
              exitCode: 1,
              message: "error: option '--key-file <path>' argument is invalid. It must name a file that exists.",
            },
            "decrypt",
            [0, 2],
          ],
        ]);
        expect([result.exitCode, result.stderr]).toEqual([2, ""]);
      });
    });
  });
});

describe("the required options and the integer values the contract declares (#176)", () => {
  const contract = contractOf(
    command(
      "impact",
      "Show the impact.",
      `        arguments:
          - name: id
            required: true
            schema:
              type: string
          - name: count
            schema:
              type: integer
              maximum: 5
        options:
          - name: target
            value_name: id
            required: true
            schema:
              type: string
          - name: depth
            aliases: [d]
            value_name: n
            schema:
              type: integer
              minimum: 1
          - name: level
            value_name: n
            schema:
              type: integer
              minimum: -3
              maximum: 2.5
          - name: format
            value_name: format
            required: true
            schema:
              type: string
              default: text
          - name: port
            value_name: n
            repeatable: true
            schema:
              type: array
              items:
                type: integer
                minimum: 1
                maximum: 65535
`,
    ).replace("          '0':", "          '2':\n            description: Invalid arguments.\n          '0':") +
      command("serve", "Serve."),
    `    global_options:
      - name: root
        value_name: dir
        required: true
        schema:
          type: string
`,
  );

  const recorder = (): { calls: unknown[][]; handlers: Handlers } => {
    const calls: unknown[][] = [];
    return {
      calls,
      handlers: {
        impact: async (...params: unknown[]) => void calls.push(["impact", ...params.slice(0, 3)]),
        serve: async (...params: unknown[]) => void calls.push(["serve", params[0]]),
      } as unknown as Handlers,
    };
  };

  it("rejects an invocation that leaves out a required option, before the handler runs, as commander does", async () => {
    await withProgram(contract, async ({ run }) => {
      const { calls, handlers } = recorder();
      const missing = await run(handlers, ["--root", ".", "impact", "FR-001"]);
      const missingGlobal = await run(handlers, ["impact", "FR-001", "--target", "x"]);
      const given = await run(handlers, ["--root", ".", "impact", "FR-001", "--target", "x"]);

      expect([missing.exitCode, missing.stdout, missing.stderr]).toEqual([1, "", "error: required option '--target <id>' not specified\n"]);
      expect([missingGlobal.exitCode, missingGlobal.stderr]).toEqual([1, "error: required option '--root <dir>' not specified\n"]);
      expect(given.exitCode).toBeUndefined();
      // A required option with a default is always given; help and version are not checked.
      expect(calls).toEqual([["impact", "FR-001", undefined, { target: "x", format: "text" }]]);
      expect((await run(handlers, ["impact", "--help"])).exitCode).toBe(0);
      expect((await run(handlers, ["--version"])).stdout).toBe("0.0.0\n");
    });
  });

  it("hands a missing required option to onUsageError as commander.missingMandatoryOptionValue, with the command's exits", async () => {
    await withProgram(contract, async ({ run }) => {
      const seen: unknown[] = [];
      const result = await run(recorder().handlers, ["--root", ".", "impact", "FR-001"], {
        onUsageError(error, cmd) {
          seen.push([error.code, error.message, cmd.name(), cmd.exitCodes]);
          return 2;
        },
      });

      expect(seen).toEqual([["commander.missingMandatoryOptionValue", "error: required option '--target <id>' not specified", "impact", [0, 2]]]);
      expect([result.exitCode, result.stderr]).toEqual([2, ""]);
    });
  });

  it("rejects an option value that is not an integer, or is outside its minimum and maximum, without writing the value", async () => {
    await withProgram(contract, async ({ run }) => {
      const { calls, handlers } = recorder();
      const base = ["--root", ".", "impact", "FR-001", "--target", "x"];
      const below = await run(handlers, [...base, "--depth", "0"]);
      const word = await run(handlers, [...base, "-d", "abc"]);
      const fraction = await run(handlers, [...base, "--depth", "1.5"]);
      const above = await run(handlers, [...base, "--level", "3"]);
      const negativeBelow = await run(handlers, [...base, "--level", "-4"]);
      const portAbove = await run(handlers, [...base, "--port", "80", "--port", "65536"]);

      const invalid = (flags: string, reason: string): [number, string] => [1, `error: option '${flags}' argument is invalid. ${reason}\n`];
      expect([below.exitCode, below.stderr]).toEqual(invalid("-d, --depth <n>", "Expected at least 1."));
      expect([word.exitCode, word.stderr]).toEqual(invalid("-d, --depth <n>", "Expected an integer."));
      expect([fraction.exitCode, fraction.stderr]).toEqual(invalid("-d, --depth <n>", "Expected an integer."));
      expect([above.exitCode, above.stderr]).toEqual(invalid("--level <n>", "Expected at most 2."));
      expect([negativeBelow.exitCode, negativeBelow.stderr]).toEqual(invalid("--level <n>", "Expected at least -3."));
      expect([portAbove.exitCode, portAbove.stderr]).toEqual(invalid("--port <n>", "Expected at most 65535."));
      expect(below.stderr + word.stderr + fraction.stderr).not.toContain("abc");
      expect(calls).toEqual([]);
    });
  });

  it("lets an integer within the range through to the handler as given, the bounds and large values included", async () => {
    await withProgram(contract, async ({ run }) => {
      const { calls, handlers } = recorder();
      const base = ["--root", ".", "impact", "FR-001", "--target", "x"];
      for (const argv of [
        [...base, "--depth", "1"],
        [...base, "--depth", "0012"],
        [...base, "--depth", "123456789012345678901234567890"],
        [...base, "--level", "-3", "--port", "1", "--port", "65535"],
        [...base, "--level", "-0"],
      ]) {
        expect((await run(handlers, argv)).exitCode).toBeUndefined();
      }
      expect(calls.map((c) => c[3])).toEqual([
        { target: "x", format: "text", depth: "1" },
        { target: "x", format: "text", depth: "0012" },
        { target: "x", format: "text", depth: "123456789012345678901234567890" },
        { target: "x", format: "text", level: "-3", port: ["1", "65535"] },
        { target: "x", format: "text", level: "-0" },
      ]);
    });
  });

  it("checks an argument's integer value and its range as an option's", async () => {
    await withProgram(contract, async ({ run }) => {
      const { calls, handlers } = recorder();
      const base = ["--root", ".", "impact", "FR-001"];
      const word = await run(handlers, [...base, "many", "--target", "x"]);
      const above = await run(handlers, [...base, "6", "--target", "x"]);
      const within = await run(handlers, [...base, "5", "--target", "x"]);

      expect([word.exitCode, word.stderr]).toEqual([1, "error: argument 'count' is invalid. Expected an integer.\n"]);
      expect([above.exitCode, above.stderr]).toEqual([1, "error: argument 'count' is invalid. Expected at most 5.\n"]);
      expect(within.exitCode).toBeUndefined();
      expect(calls).toEqual([["impact", "FR-001", "5", { target: "x", format: "text" }]]);
    });
  });

  it("hands a value outside the range to onUsageError as commander.invalidArgument", async () => {
    await withProgram(contract, async ({ run }) => {
      const seen: unknown[] = [];
      await run(recorder().handlers, ["--root", ".", "impact", "FR-001", "--target", "x", "--depth", "0"], {
        onUsageError(error) {
          seen.push(error.code);
          return 2;
        },
      });

      expect(seen).toEqual(["commander.invalidArgument"]);
    });
  });

  it("types a required option, and one with a default, as always present in the handler's options", async () => {
    const program = await programOf(contract);
    expect(handlerOptionsInlined(program)).toContain(
      "impact: (id: string, count: string | undefined, options: { target: string; depth?: string; level?: string; format: string; port?: string[] }, parentOpts: ",
    );
  });

  describe("requiredOneOf of more than one group", () => {
    // `bc check` of behavior-contracts: an input (--from or --in) and a module to compare (--out or --shared-types-out).
    const groups = contractOf(
      command(
        "check",
        "Check.",
        `        options:
          - name: lang
            value_name: emitter
            required: true
            schema:
              type: string
          - name: from
            value_name: file
            schema:
              type: string
          - name: in
            value_name: file
            schema:
              type: string
          - name: out
            value_name: file
            schema:
              type: string
          - name: shared-types-out
            value_name: file
            schema:
              type: string
        constraints:
          mutuallyExclusive:
            - [from, in]
          requiredOneOf:
            - [from, in]
            - [out, shared-types-out]
`,
      ).replace("          '0':", "          '2':\n            description: Invalid arguments.\n          '0':"),
    );

    it("rejects an invocation that gives no name of one of the groups, before the handler runs", async () => {
      await withProgram(groups, async ({ run }) => {
        const calls: unknown[] = [];
        const handlers = { check: async (options: unknown) => void calls.push(options) } as unknown as Handlers;
        const noOut = await run(handlers, ["check", "--lang", "rust-typed-native", "--in", "doc.json"]);
        const noInput = await run(handlers, ["check", "--lang", "rust-typed-native", "--out", "gen.rs"]);
        const out = await run(handlers, ["check", "--lang", "rust-typed-native", "--in", "doc.json", "--out", "gen.rs"]);
        const sharedTypes = await run(handlers, ["check", "--lang", "rust-typed-native", "--from", "b.ts", "--shared-types-out", "types.rs"]);

        expect([noOut.exitCode, noOut.stderr]).toEqual([1, "error: option '--out <file>' or option '--shared-types-out <file>' is required\n"]);
        expect([noInput.exitCode, noInput.stderr]).toEqual([1, "error: option '--from <file>' or option '--in <file>' is required\n"]);
        expect([out.exitCode, sharedTypes.exitCode]).toEqual([undefined, undefined]);
        expect(calls).toEqual([
          { lang: "rust-typed-native", in: "doc.json", out: "gen.rs" },
          { lang: "rust-typed-native", from: "b.ts", sharedTypesOut: "types.rs" },
        ]);
      });
    });

    it("ends with the exit code onUsageError returns (2 for bc check), with commander.missingMandatoryOptionValue", async () => {
      await withProgram(groups, async ({ run }) => {
        const seen: unknown[] = [];
        const result = await run({ check: async () => undefined } as unknown as Handlers, ["check", "--lang", "rust-typed-native", "--in", "doc.json"], {
          onUsageError(error, cmd) {
            seen.push([error.code, cmd.name(), cmd.exitCodes]);
            return 2;
          },
        });

        expect(seen).toEqual([["commander.missingMandatoryOptionValue", "check", [0, 2]]]);
        expect(result.exitCode).toBe(2);
      });
    });
  });
});

describe("the number values the contract declares (#181)", () => {
  const contract = contractOf(
    command(
      "run",
      "Run with a ratio.",
      `        arguments:
          - name: share
            schema:
              type: number
              minimum: 1e-7
              maximum: 1e21
        options:
          - name: ratio
            value_name: number
            schema:
              type: number
              minimum: 0
              maximum: 100
          - name: count
            value_name: number
            schema:
              type: integer
              minimum: 0
              maximum: 100
          - name: scale
            value_name: x
            schema:
              type: number
              exclusiveMinimum: 0
              exclusiveMaximum: 1.5
          - name: slots
            value_name: n
            schema:
              type: integer
              exclusiveMinimum: 0
              exclusiveMaximum: 10
          - name: weight
            value_name: w
            repeatable: true
            schema:
              type: array
              items:
                type: number
                minimum: -0.5
                maximum: 0.5
`,
    ),
  );

  const recorder = (): { calls: unknown[][]; handlers: Handlers } => {
    const calls: unknown[][] = [];
    return { calls, handlers: { run: async (...params: unknown[]) => void calls.push(params.slice(0, 2)) } as unknown as Handlers };
  };

  const invalid = (label: string, reason: string): [number, string] => [1, `error: ${label} is invalid. ${reason}\n`];

  it("rejects a number option's value that is not a number, or is outside its minimum and maximum, as an integer option's", async () => {
    await withProgram(contract, async ({ run }) => {
      const { calls, handlers } = recorder();
      const word = await run(handlers, ["run", "--ratio", "abc"]);
      const above = await run(handlers, ["run", "--ratio", "150"]);
      const below = await run(handlers, ["run", "--ratio", "-1"]);
      const integer = await run(handlers, ["run", "--count", "abc"]);

      expect([word.exitCode, word.stderr]).toEqual(invalid("option '--ratio <number>' argument", "Expected a number."));
      expect([above.exitCode, above.stderr]).toEqual(invalid("option '--ratio <number>' argument", "Expected at most 100."));
      expect([below.exitCode, below.stderr]).toEqual(invalid("option '--ratio <number>' argument", "Expected at least 0."));
      expect([integer.exitCode, integer.stderr]).toEqual(invalid("option '--count <number>' argument", "Expected an integer."));
      expect(word.stderr).not.toContain("abc");
      expect(calls).toEqual([]);
    });
  });

  it("lets a number within the range through to the handler as given, the bounds included", async () => {
    await withProgram(contract, async ({ run }) => {
      const { calls, handlers } = recorder();
      for (const value of ["80.5", "0", "100", "-0", "-0.0", "100.000", "0099.50"]) {
        expect((await run(handlers, ["run", "--ratio", value])).exitCode).toBeUndefined();
      }
      expect(calls.map((c) => c[1])).toEqual(
        ["80.5", "0", "100", "-0", "-0.0", "100.000", "0099.50"].map((ratio) => ({ ratio })),
      );
    });
  });

  it("reads a number as JSON writes one (-?[0-9]+(.[0-9]+)?([eE][+-]?[0-9]+)?), without a sign + or spaces", async () => {
    await withProgram(contract, async ({ run }) => {
      const { calls, handlers } = recorder();
      for (const value of [
        ...["", " 1", "1 ", "+1", ".5", "-.5", "5.", "1.2.3", "0x10", "Infinity", "NaN", "1,5", "--1"],
        ...["1e", "1E+", "1e-", "e2", "-e2", "1e2.5", "1ee2", "1e2e3", "1e 2", ".5e1", "1.e1", "+1e2", "1e++2", "1x2"],
      ]) {
        const result = await run(handlers, ["run", `--ratio=${value}`]);
        expect([value, result.exitCode, result.stderr]).toEqual([value, ...invalid("option '--ratio <number>' argument", "Expected a number.")]);
      }
      expect(calls).toEqual([]);
    });
  });

  it("lets a number with an exponent within the range through as given, and compares it with its bounds exactly (#187)", async () => {
    await withProgram(contract, async ({ run }) => {
      const { calls, handlers } = recorder();
      const within = ["1e2", "1E2", "1e+2", "1.00E+02", "5e-1", "100000e-3", "0.0001e6", "0e999999999999999999999", "-0E5"];
      for (const value of within) {
        expect([value, (await run(handlers, ["run", "--ratio", value])).exitCode]).toEqual([value, undefined]);
      }
      expect(calls.map((c) => c[1])).toEqual(within.map((ratio) => ({ ratio })));

      const above = await run(handlers, ["run", "--ratio", "1.0000000000000000000001e2"]);
      const below = await run(handlers, ["run", "--ratio", "-1e-30"]);
      const huge = await run(handlers, ["run", "--ratio", "1e999999999999999999999"]);
      expect([above.exitCode, above.stderr]).toEqual(invalid("option '--ratio <number>' argument", "Expected at most 100."));
      expect([below.exitCode, below.stderr]).toEqual(invalid("option '--ratio <number>' argument", "Expected at least 0."));
      expect([huge.exitCode, huge.stderr]).toEqual(invalid("option '--ratio <number>' argument", "Expected at most 100."));

      const tiny = await run(handlers, ["run", "1e-999999999999999999999"]);
      const smallBelow = await run(handlers, ["run", "9.999e-8"]);
      const largeAbove = await run(handlers, ["run", "1.0000000000000000000001E21"]);
      expect([tiny.exitCode, tiny.stderr]).toEqual(invalid("argument 'share'", "Expected at least 0.0000001."));
      expect([smallBelow.exitCode, smallBelow.stderr]).toEqual(invalid("argument 'share'", "Expected at least 0.0000001."));
      expect([largeAbove.exitCode, largeAbove.stderr]).toEqual(invalid("argument 'share'", "Expected at most 1000000000000000000000."));

      const scaleLow = await run(handlers, ["run", "--scale", "0e0"]);
      const scaleHigh = await run(handlers, ["run", "--scale", "15e-1"]);
      const weight = await run(handlers, ["run", "--weight", "5e-1", "--weight", "5.1E-1"]);
      expect([scaleLow.exitCode, scaleLow.stderr]).toEqual(invalid("option '--scale <x>' argument", "Expected more than 0."));
      expect([scaleHigh.exitCode, scaleHigh.stderr]).toEqual(invalid("option '--scale <x>' argument", "Expected less than 1.5."));
      expect([weight.exitCode, weight.stderr]).toEqual(invalid("option '--weight <w>' argument", "Expected at most 0.5."));

      // An integer is still read in decimal only.
      const count = await run(handlers, ["run", "--count", "1e2"]);
      expect([count.exitCode, count.stderr]).toEqual(invalid("option '--count <number>' argument", "Expected an integer."));

      const before = calls.length;
      for (const argv of [
        ["run", "1e-7"],
        ["run", "1E21"],
        ["run", "10e20"],
        ["run", "--scale", "1.4999e0", "--weight", "-5E-1", "--weight", "0.25e0"],
      ]) {
        expect([argv, (await run(handlers, argv)).exitCode]).toEqual([argv, undefined]);
      }
      expect(calls.slice(before)).toEqual([
        ["1e-7", {}],
        ["1E21", {}],
        ["10e20", {}],
        [undefined, { scale: "1.4999e0", weight: ["-5E-1", "0.25e0"] }],
      ]);
    });
  });

  it("compares a number with its bounds exactly, whatever its number of digits", async () => {
    await withProgram(contract, async ({ run }) => {
      const { calls, handlers } = recorder();
      const justAbove = await run(handlers, ["run", "--ratio", "100.0000000000000000000001"]);
      const justBelow = await run(handlers, ["run", "--ratio", "-0.0000000000000000000001"]);
      const smallBelow = await run(handlers, ["run", "0.00000009999999999"]);
      const largeAbove = await run(handlers, ["run", "1000000000000000000000.1"]);

      expect([justAbove.exitCode, justAbove.stderr]).toEqual(invalid("option '--ratio <number>' argument", "Expected at most 100."));
      expect([justBelow.exitCode, justBelow.stderr]).toEqual(invalid("option '--ratio <number>' argument", "Expected at least 0."));
      // A bound the contract writes with an exponent is written in decimal.
      expect([smallBelow.exitCode, smallBelow.stderr]).toEqual(invalid("argument 'share'", "Expected at least 0.0000001."));
      expect([largeAbove.exitCode, largeAbove.stderr]).toEqual(invalid("argument 'share'", "Expected at most 1000000000000000000000."));
      for (const share of ["0.0000001", "1000000000000000000000", "123456789012345678901.5"]) {
        expect((await run(handlers, ["run", share])).exitCode).toBeUndefined();
      }
      expect(calls.map((c) => c[0])).toEqual(["0.0000001", "1000000000000000000000", "123456789012345678901.5"]);
    });
  });

  it("checks exclusiveMinimum and exclusiveMaximum, of a number and of an integer", async () => {
    await withProgram(contract, async ({ run }) => {
      const { calls, handlers } = recorder();
      const scaleLow = await run(handlers, ["run", "--scale", "0"]);
      const scaleHigh = await run(handlers, ["run", "--scale", "1.50"]);
      const slotsLow = await run(handlers, ["run", "--slots", "0"]);
      const slotsHigh = await run(handlers, ["run", "--slots", "10"]);

      expect([scaleLow.exitCode, scaleLow.stderr]).toEqual(invalid("option '--scale <x>' argument", "Expected more than 0."));
      expect([scaleHigh.exitCode, scaleHigh.stderr]).toEqual(invalid("option '--scale <x>' argument", "Expected less than 1.5."));
      expect([slotsLow.exitCode, slotsLow.stderr]).toEqual(invalid("option '--slots <n>' argument", "Expected more than 0."));
      expect([slotsHigh.exitCode, slotsHigh.stderr]).toEqual(invalid("option '--slots <n>' argument", "Expected less than 10."));
      expect(calls).toEqual([]);

      for (const argv of [
        ["run", "--scale", "0.0001", "--slots", "1"],
        ["run", "--scale", "1.4999", "--slots", "9"],
      ]) {
        expect((await run(handlers, argv)).exitCode).toBeUndefined();
      }
      expect(calls.map((c) => c[1])).toEqual([
        { scale: "0.0001", slots: "1" },
        { scale: "1.4999", slots: "9" },
      ]);
    });
  });

  it("checks each value of an option that takes many numbers against the schema's items", async () => {
    await withProgram(contract, async ({ run }) => {
      const { calls, handlers } = recorder();
      const above = await run(handlers, ["run", "--weight", "0.5", "--weight", "0.51"]);
      const word = await run(handlers, ["run", "--weight", "-0.5", "--weight", "x"]);
      const within = await run(handlers, ["run", "--weight", "-0.5", "--weight", "0.25"]);

      expect([above.exitCode, above.stderr]).toEqual(invalid("option '--weight <w>' argument", "Expected at most 0.5."));
      expect([word.exitCode, word.stderr]).toEqual(invalid("option '--weight <w>' argument", "Expected a number."));
      expect(within.exitCode).toBeUndefined();
      expect(calls).toEqual([[undefined, { weight: ["-0.5", "0.25"] }]]);
    });
  });

  it("hands a number outside its range to onUsageError as commander.invalidArgument", async () => {
    await withProgram(contract, async ({ run }) => {
      const seen: unknown[] = [];
      const result = await run(recorder().handlers, ["run", "--ratio", "150"], {
        onUsageError(error) {
          seen.push([error.code, error.message]);
          return 2;
        },
      });

      expect(seen).toEqual([["commander.invalidArgument", "error: option '--ratio <number>' argument is invalid. Expected at most 100."]]);
      expect([result.exitCode, result.stderr]).toEqual([2, ""]);
    });
  });
});

describe("an option that takes no value given one after = (#182)", () => {
  const contract = contractOf(
    command(
      "validate",
      "Validate.",
      `        options:
          - name: strict
            aliases: [s]
            schema:
              type: boolean
          - name: color
            schema:
              type: boolean
              default: true
          - name: level
            value_name: n
            schema:
              type: string
`,
    ),
    `    global_options:
      - name: verbose
        schema:
          type: boolean
`,
  );

  const recorder = (): { calls: unknown[][]; handlers: Handlers } => {
    const calls: unknown[][] = [];
    return { calls, handlers: { validate: async (...params: unknown[]) => void calls.push(params.slice(0, 1)) } as unknown as Handlers };
  };

  const takesNoValue = (flags: string): [number, string] => [1, `error: option '${flags}' does not take a value\n`];

  it("names the option, which exists, as one that takes no value, without the value", async () => {
    await withProgram(contract, async ({ run }) => {
      const { calls, handlers } = recorder();
      const strict = await run(handlers, ["validate", "--strict=true"]);
      const color = await run(handlers, ["validate", "--color=false"]);
      const negated = await run(handlers, ["validate", "--no-color=SECRETVALUE"]);

      expect([strict.exitCode, strict.stderr]).toEqual(takesNoValue("-s, --strict"));
      expect([color.exitCode, color.stderr]).toEqual(takesNoValue("--color"));
      expect([negated.exitCode, negated.stderr]).toEqual(takesNoValue("--no-color"));
      expect(strict.stderr + color.stderr + negated.stderr).not.toContain("Did you mean");
      expect(negated.stderr).not.toContain("SECRETVALUE");
      expect(calls).toEqual([]);
    });
  });

  it("finds the option among those of the command's ancestors, the help option and the version option", async () => {
    await withProgram(contract, async ({ run }) => {
      const { calls, handlers } = recorder();
      const global = await run(handlers, ["validate", "--verbose=1"]);
      const beforeCommand = await run(handlers, ["--verbose=1", "validate"]);
      const help = await run(handlers, ["validate", "--help=1"]);
      const version = await run(handlers, ["--version=1"]);

      expect([global.exitCode, global.stderr]).toEqual(takesNoValue("--verbose"));
      expect([beforeCommand.exitCode, beforeCommand.stderr]).toEqual(takesNoValue("--verbose"));
      expect([help.exitCode, help.stderr]).toEqual(takesNoValue("-h, --help"));
      expect([version.exitCode, version.stderr]).toEqual(takesNoValue("-V, --version"));
      expect(help.stdout + version.stdout).toBe("");
      expect(calls).toEqual([]);
    });
  });

  it("leaves an unknown option near a known one, and an option that takes a value, as they were", async () => {
    await withProgram(contract, async ({ run }) => {
      const { calls, handlers } = recorder();
      const near = await run(handlers, ["validate", "--strct=true"]);
      const value = await run(handlers, ["validate", "--level=3", "--strict"]);

      expect([near.exitCode, near.stderr]).toEqual([1, "error: unknown option '--strct'\n(Did you mean --strict?)\n"]);
      expect(value.exitCode).toBeUndefined();
      expect(calls).toEqual([[{ color: true, level: "3", strict: true }]]);
    });
  });

  it("hands the error to onUsageError as commander.unknownOption", async () => {
    await withProgram(contract, async ({ run }) => {
      const seen: unknown[] = [];
      const result = await run(recorder().handlers, ["validate", "--strict=true"], {
        onUsageError(error) {
          seen.push(error);
          return 2;
        },
      });

      expect(seen).toEqual([{ code: "commander.unknownOption", exitCode: 1, message: "error: option '-s, --strict' does not take a value" }]);
      expect([result.exitCode, result.stderr]).toEqual([2, ""]);
    });
  });
});

describe("the built-in extract command given neither a command ID nor --all (#183)", () => {
  const contract = contractOf(command("validate", "Validate."));
  const message = "error: argument 'commands' or option '-a, --all' is required";

  it("hands the error to onUsageError, as a requiredOneOf of a contract command, and writes nothing of its own", async () => {
    await withProgram(contract, async ({ run }) => {
      const seen: unknown[] = [];
      const options = {
        onUsageError(error: { code: string; exitCode: number; message: string }, command: { name(): string }) {
          seen.push([error, command.name()]);
          return 2;
        },
      };
      const bare = await run({}, ["extract"], options);
      const formatOnly = await run({}, ["extract", "-F", "json", "--no-include-meta"], options);

      expect(seen).toEqual([
        [{ code: "commander.missingMandatoryOptionValue", exitCode: 1, message }, "extract"],
        [{ code: "commander.missingMandatoryOptionValue", exitCode: 1, message }, "extract"],
      ]);
      expect([bare.exitCode, bare.stdout, bare.stderr]).toEqual([2, "", ""]);
      expect([formatOnly.exitCode, formatOnly.stdout, formatOnly.stderr]).toEqual([2, "", ""]);
    });
  });

  it("without onUsageError, writes the message and exits 1, as for any other invalid arguments", async () => {
    await withProgram(contract, async ({ run }) => {
      const result = await run({}, ["extract"]);

      expect([result.exitCode, result.stdout, result.stderr]).toEqual([1, "", message + "\n"]);
    });
  });

  it("extracts the commands given, or the whole contract with --all, without calling onUsageError", async () => {
    await withProgram(contract, async ({ run }) => {
      const seen: unknown[] = [];
      const options = {
        onUsageError(error: unknown) {
          seen.push(error);
          return 2;
        },
      };
      const some = await run({}, ["extract", "validate"], options);
      const all = await run({}, ["extract", "--all", "-F", "json", "--no-include-meta"], options);

      expect(seen).toEqual([]);
      expect([some.stderr, JSON.parse(some.stdout).command_sets.tool.commands.validate.summary]).toEqual(["", "Validate."]);
      expect([all.stderr, JSON.parse(all.stdout).command_sets.tool.commands.validate.summary]).toEqual(["", "Validate."]);
    });
  });
});

describe("--introspect and --help before the required options and the constraints (#195)", () => {
  // The options the invocation must give (of the command and of its command set), and a constraint of each kind.
  const contract = contractOf(
    command(
      "audit",
      "Audit.",
      `        options:
          - name: engine
            value_name: name
            schema:
              type: string
              enum: [openai, claude]
          - name: local
            schema:
              type: boolean
          - name: dry-run
            schema:
              type: boolean
          - name: cert
            value_name: file
            schema:
              type: string
          - name: key
            value_name: file
            schema:
              type: string
          - name: report
            value_name: file
            required: true
            schema:
              type: string
        constraints:
          mutuallyExclusive:
            - [engine, dry-run]
          requiredOneOf: [engine, local, dry-run]
          requiredTogether:
            - [cert, key]
        effects:
          risk_level: medium
`,
    ),
    `    global_options:
      - name: profile
        value_name: name
        required: true
        schema:
          type: string
`,
  );

  /** The invocations that break each check: a required option of the command set and of the command, and each constraint. */
  const broken: string[][] = [
    ["audit", "--report", "r.json", "--local"],
    ["--profile", "p", "audit", "--local"],
    ["--profile", "p", "audit", "--report", "r.json"],
    ["--profile", "p", "audit", "--report", "r.json", "--engine", "openai", "--dry-run"],
    ["--profile", "p", "audit", "--report", "r.json", "--local", "--cert", "c.pem"],
  ];

  it("writes the policy with --introspect, without the options the invocation must give and whatever constraint it breaks", async () => {
    await withProgram(contract, async ({ run }) => {
      const log = vi.spyOn(console, "log").mockImplementation(() => {});
      try {
        const ran: unknown[] = [];
        const seen: unknown[] = [];
        const handlers = { audit: async () => void ran.push("audit") } as unknown as Handlers;
        const options = {
          onUsageError(error: { code: string }) {
            seen.push(error.code);
            return 2;
          },
        };
        const results = [];
        for (const argv of broken) results.push(await run(handlers, [...argv, "--introspect"], options));
        results.push(await run(handlers, ["--introspect", "audit"], options));

        expect(results.map((r) => [r.exitCode, r.stderr])).toEqual(broken.map(() => [undefined, ""]).concat([[undefined, ""]]));
        expect(log.mock.calls.map((c) => JSON.parse(String(c[0])).command)).toEqual([...broken.map(() => "audit"), "audit"]);
        expect(JSON.parse(String(log.mock.calls[3]?.[0])).active_options).toEqual(["profile", "engine", "dry-run", "report"]);
        expect(ran).toEqual([]);
        expect(seen).toEqual([]);
      } finally {
        log.mockRestore();
      }
    });
  });

  it("writes the help with --help, without the options the invocation must give and whatever constraint it breaks", async () => {
    await withProgram(contract, async ({ run }) => {
      const results = [];
      for (const argv of [["audit"], ...broken]) results.push(await run({} as Handlers, [...argv, "--help"]));

      for (const result of results) {
        expect([result.exitCode, result.stdout.split("\n")[0], result.stderr]).toEqual([0, "Usage: tool audit [options]", ""]);
      }
    });
  });

  it("still rejects the same invocations without --introspect, and the arguments the parsing rejects with it", async () => {
    await withProgram(contract, async ({ run }) => {
      const handlers = { audit: async () => {} } as unknown as Handlers;
      const results = [];
      for (const argv of broken) results.push(await run(handlers, argv));
      const unknown = await run(handlers, ["audit", "--bogus", "--introspect"]);
      const choice = await run(handlers, ["audit", "--engine", "gemini", "--introspect"]);
      const extra = await run(handlers, ["audit", "extra", "--introspect"]);

      expect(results.map((r) => [r.exitCode, r.stderr])).toEqual([
        [1, "error: required option '--profile <name>' not specified\n"],
        [1, "error: required option '--report <file>' not specified\n"],
        [1, "error: option '--engine <name>', option '--local' or option '--dry-run' is required\n"],
        [1, "error: option '--engine <name>' cannot be used with option '--dry-run'\n"],
        [1, "error: option '--cert <file>' cannot be used without option '--key <file>'\n"],
      ]);
      expect([unknown.exitCode, unknown.stderr]).toEqual([1, "error: unknown option\n"]);
      expect([choice.exitCode, choice.stderr]).toEqual([1, "error: option '--engine <name>' argument is invalid. Allowed choices are openai, claude.\n"]);
      expect([extra.exitCode, extra.stderr]).toEqual([1, "error: too many arguments for 'audit'. Expected 0 arguments but got 1.\n"]);
    });
  });
});

describe("the second parameter of a handler (#178)", () => {
  const contract = contractOf(
    command(
      "build",
      "Build.",
      `        options:
          - name: out
            value_name: dir
            required: true
            schema:
              type: string
          - name: root
            value_name: dir
            schema:
              type: string
`,
    ),
    `    global_options:
      - name: root
        value_name: dir
        schema:
          type: string
          default: "."
      - name: verbose
        schema:
          type: boolean
      - name: profile
        value_name: name
        schema:
          type: string
`,
  );

  it("is typed from the global options and the command's own options, as the program fills it", async () => {
    expect(handlerOptionsInlined(await programOf(contract))).toContain(
      "build: (options: { out: string; root?: string }, parentOpts: { root: string; verbose?: boolean; profile?: string; out: string }) => Promise<void>",
    );
    await withProgram(contract, async ({ run }) => {
      const received: unknown[] = [];
      const handlers = { build: async (_opts: unknown, parentOpts: unknown) => void received.push(parentOpts) } as unknown as Handlers;
      await run(handlers, ["build", "--out", "dist"]);
      await run(handlers, ["--root", "/r", "--verbose", "build", "--out", "dist", "--root", "/own"]);

      // A global option's value (its default included) replaces the command's option of the same key; as commander
      // does, the program reads a global option anywhere in the invocation, so the last `--root` is the global one.
      expect(received).toEqual([
        { root: ".", out: "dist" },
        { root: "/own", verbose: true, out: "dist" },
      ]);
    });
  });

  it("is Record<string, never> for a command without options in a command set without global options", async () => {
    expect(handlerOptionsInlined(await programOf(contractOf(command("check", "Check."))))).toContain(
      "check: (options: Record<string, never>, parentOpts: Record<string, never>) => Promise<void>",
    );
  });
});
