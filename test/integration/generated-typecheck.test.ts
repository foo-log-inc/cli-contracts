import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { mkdtemp, rm, readFile, readdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import ts from "typescript";
import { parseContractFile, resolveRefs } from "../../src/contract-source.js";
import { normalizeContract } from "../../src/normalizer.js";
import { runGenerators } from "../../src/generators/index.js";
import type { GeneratorConfig } from "../../src/generated/contract-types.js";

const FIXTURES = resolve(import.meta.dirname, "../fixtures");
const REPO_ROOT = resolve(import.meta.dirname, "../..");

/**
 * Compiler options of a strict consumer. `noUnusedLocals` /
 * `noUnusedParameters` are what make unread generated identifiers an error.
 */
const CONSUMER_COMPILER_OPTIONS: ts.CompilerOptions = {
  target: ts.ScriptTarget.ES2022,
  module: ts.ModuleKind.ESNext,
  moduleResolution: ts.ModuleResolutionKind.Bundler,
  lib: ["lib.es2022.d.ts"],
  strict: true,
  noUnusedLocals: true,
  noUnusedParameters: true,
  noImplicitReturns: true,
  noFallthroughCasesInSwitch: true,
  exactOptionalPropertyTypes: true,
  noUncheckedIndexedAccess: true,
  skipLibCheck: true,
  resolveJsonModule: true,
  isolatedModules: true,
  noEmit: true,
  // Generated code uses node globals; resolve them from this repo regardless of
  // where the generated files were written.
  baseUrl: REPO_ROOT,
  paths: { "*": ["node_modules/*"] },
  typeRoots: [join(REPO_ROOT, "node_modules", "@types")],
  types: ["node"],
};

async function generateInto(outputDir: string, fixture: string, options: Record<string, unknown> = {}): Promise<void> {
  const contractPath = resolve(FIXTURES, fixture);
  let doc = await parseContractFile(contractPath);
  doc = resolveRefs(doc, { basePath: FIXTURES });
  const ctx = await normalizeContract(doc);
  const contractYaml = await readFile(contractPath, "utf-8");

  const generators: Record<string, GeneratorConfig> = {
    typescript: {
      enabled: true,
      output: outputDir,
      templates: "builtin:typescript",
      options,
    },
  };

  const result = await runGenerators([{ file: fixture, ctx, contractYaml }], generators);
  expect(result.generators[0].status).toBe("success");
}

async function collectTsFiles(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) files.push(...(await collectTsFiles(full)));
    else if (entry.name.endsWith(".ts")) files.push(full);
  }
  return files;
}

function typecheck(files: string[]): string[] {
  const program = ts.createProgram(files, CONSUMER_COMPILER_OPTIONS);
  return ts
    .getPreEmitDiagnostics(program)
    .filter((d) => d.file !== undefined && files.includes(d.file.fileName))
    .map((d) => {
      const message = ts.flattenDiagnosticMessageText(d.messageText, " ");
      const position =
        d.file && d.start !== undefined
          ? (() => {
              const { line, character } = d.file.getLineAndCharacterOfPosition(d.start);
              return `${d.file.fileName}(${line + 1},${character + 1})`;
            })()
          : "";
      return `${position}: error TS${d.code}: ${message}`;
    });
}

describe("generated TypeScript compiles under a strict consumer tsconfig", () => {
  let tmpDir: string;

  beforeEach(async () => {
    tmpDir = await mkdtemp(join(tmpdir(), "cli-contracts-typecheck-"));
  });

  afterEach(async () => {
    await rm(tmpDir, { recursive: true, force: true });
  });

  /**
   * Both branches of the effects gate need compiling: a contract with effects
   * emits policy.ts plus the policy import into program.ts, and a contract
   * without effects keeps the underscored action parameter shape.
   */
  const FIXTURES_UNDER_TEST = [
    "strict-typecheck-contract.yaml",
    "valid-contract.yaml",
    "valid-contract-with-effects.yaml",
    "non-identifier-names-contract.yaml",
  ];

  for (const fixture of FIXTURES_UNDER_TEST) {
    it(`compiles ${fixture} with zero diagnostics`, async () => {
      await generateInto(tmpDir, fixture);
      const files = await collectTsFiles(tmpDir);
      expect(files.length).toBeGreaterThan(0);

      const diagnostics = typecheck(files);
      expect(diagnostics.join("\n")).toBe("");
    });
  }

  it("programRuntime: node の生成物も診断なしでコンパイルできる", async () => {
    await generateInto(tmpDir, "valid-contract-with-effects.yaml", { programRuntime: "node" });
    const files = await collectTsFiles(tmpDir);
    expect(files).toContain(join(tmpDir, "program-parser.ts"));
    expect(typecheck(files).join("\n")).toBe("");
  });

  it("writes contract names and values that are not identifiers as quoted keys and string literals", async () => {
    await generateInto(tmpDir, "non-identifier-names-contract.yaml");
    const types = await readFile(join(tmpDir, "types.ts"), "utf-8");

    // A module of types only: nothing from the contract reaches it as code.
    const emitted = ts.transpileModule(types, {
      compilerOptions: { module: ts.ModuleKind.ESNext, removeComments: true },
    }).outputText;
    expect(emitted.trim()).toBe("export {};");
    // Each enum value keeps its exact characters.
    const quoted = ['say "hi"; then stop', "C:\\temp"].map((v) => JSON.stringify(v)).join(" | ");
    expect(types).toContain(`export type Quoted = ${quoted};`);
    expect(types).toContain('  "content-type": string;');
    expect(types).toContain('"x-request-id"?: string');
    expect(types).toContain('  "cache-control"?: string;');
  });

  it("merges allOf branches that re-declare a base property", async () => {
    await generateInto(tmpDir, "strict-typecheck-contract.yaml");
    const types = await readFile(join(tmpDir, "types.ts"), "utf-8");

    const proposal = types
      .split("export interface Proposal {")[1]
      .split("}\n")[0];
    const declarations = proposal.match(/^\s{2}(\w+)\??:/gm) ?? [];
    const names = declarations.map((d) => d.trim().replace(/\??:$/, ""));

    expect(names).toEqual(["summary", "riskLevel", "notes", "phases"]);
    // required in the base branch stays required after the merge
    expect(proposal).toContain("summary: string;");
    expect(proposal).not.toContain("summary?: string;");
  });
});

describe("the types of the handlers' options under a strict consumer tsconfig", () => {
  let tmpDir: string;

  beforeEach(async () => {
    tmpDir = await mkdtemp(join(tmpdir(), "cli-contracts-handler-types-"));
  });

  afterEach(async () => {
    await rm(tmpDir, { recursive: true, force: true });
  });

  const CONTRACT = `
cli_contracts: 0.1.0
info:
  title: T
  version: 0.1.0
command_sets:
  tool:
    executable: tool
    global_options:
      - name: root
        value_name: dir
        schema:
          type: string
          default: "."
      - name: verbose
        schema:
          type: boolean
    commands:
      impact:
        summary: Show the impact.
        options:
          - name: target
            value_name: id
            required: true
            schema:
              type: string
          - name: depth
            value_name: n
            schema:
              type: integer
              minimum: 1
        exits:
          '0':
            description: OK.
`;

  /** Generates the program of CONTRACT into the temporary folder, with a consumer module, and type checks both. */
  async function typecheckConsumer(consumer: string): Promise<string[]> {
    const { parseContractString } = await import("../../src/contract-source.js");
    const { generateTypeScript } = await import("../../src/generators/typescript.js");
    const { writeGenerated } = await import("../helpers/write-generated.js");
    writeGenerated(tmpDir, generateTypeScript(await normalizeContract(await parseContractString(CONTRACT))));
    writeGenerated(tmpDir, { "consumer.ts": consumer });
    return typecheck(await collectTsFiles(tmpDir));
  }

  it("types a required option as present, and an optional one as possibly absent (#176)", async () => {
    const diagnostics = await typecheckConsumer(`import type { CommandHandlers } from "./program.js";
export const handlers: CommandHandlers = {
  impact: async (options) => {
    const target: string = options.target;
    // @ts-expect-error an option without required or a default may be absent
    const depth: string = options.depth;
    void target;
    void depth;
  },
};
`);
    expect(diagnostics.join("\n")).toBe("");
  });
});

describe("the type of a handler's second parameter under a strict consumer tsconfig (#178)", () => {
  let tmpDir: string;

  beforeEach(async () => {
    tmpDir = await mkdtemp(join(tmpdir(), "cli-contracts-handler-globals-"));
  });

  afterEach(async () => {
    await rm(tmpDir, { recursive: true, force: true });
  });

  const CONTRACT = `
cli_contracts: 0.1.0
info:
  title: T
  version: 0.1.0
command_sets:
  tool:
    executable: tool
    global_options:
      - name: root
        value_name: dir
        schema:
          type: string
          default: "."
      - name: verbose
        schema:
          type: boolean
    commands:
      impact:
        summary: Show the impact.
        options:
          - name: target
            value_name: id
            required: true
            schema:
              type: string
        exits:
          '0':
            description: OK.
`;

  it("types the global options, a global option with a default as present, and the command's own options", async () => {
    const { parseContractString } = await import("../../src/contract-source.js");
    const { generateTypeScript } = await import("../../src/generators/typescript.js");
    const { writeGenerated } = await import("../helpers/write-generated.js");
    writeGenerated(tmpDir, generateTypeScript(await normalizeContract(await parseContractString(CONTRACT))));
    writeGenerated(tmpDir, {
      "consumer.ts": `import type { CommandHandlers } from "./program.js";
export const handlers: CommandHandlers = {
  impact: async (_options, parentOpts) => {
    const root: string = parentOpts.root;
    const target: string = parentOpts.target;
    // @ts-expect-error a global option without required or a default may be absent
    const verbose: boolean = parentOpts.verbose;
    // @ts-expect-error a key that is not an option of the command or a global option
    const other: unknown = parentOpts.other;
    void root;
    void target;
    void verbose;
    void other;
  },
};
`,
    });
    const diagnostics = typecheck(await collectTsFiles(tmpDir));
    expect(diagnostics.join("\n")).toBe("");
  });
});

describe("the command wrappers' result type under a strict consumer tsconfig (#179)", () => {
  let tmpDir: string;

  beforeEach(async () => {
    tmpDir = await mkdtemp(join(tmpdir(), "cli-contracts-client-types-"));
  });

  afterEach(async () => {
    await rm(tmpDir, { recursive: true, force: true });
  });

  it("returns the exit code only with stdio inherit, and what the CLI writes otherwise", async () => {
    const { parseContractString } = await import("../../src/contract-source.js");
    const { generateTypeScript } = await import("../../src/generators/typescript.js");
    const { writeGenerated } = await import("../helpers/write-generated.js");
    const contract = `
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
    writeGenerated(tmpDir, generateTypeScript(await normalizeContract(await parseContractString(contract))));
    writeGenerated(tmpDir, {
      "consumer.ts": `import { microContractsGenerate } from "./commands.js";
export async function run(projectRoot: string): Promise<number> {
  const inherited = await microContractsGenerate("micro-contracts", { config: "micro-contracts.config.yaml" }, { cwd: projectRoot, stdio: "inherit" });
  // @ts-expect-error with stdio inherit the CLI writes to this process: nothing is captured
  const captured: string = inherited.stdout;
  const piped = await microContractsGenerate("micro-contracts", { config: "c.yaml" }, { cwd: projectRoot });
  const out: string = piped.stdout;
  const plain = await microContractsGenerate("micro-contracts");
  void captured;
  return inherited.exitCode + piped.exitCode + plain.exitCode + out.length;
}
`,
    });
    const diagnostics = typecheck(await collectTsFiles(tmpDir));
    expect(diagnostics.join("\n")).toBe("");
  });
});
