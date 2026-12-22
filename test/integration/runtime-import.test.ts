import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { mkdtemp, rm, writeFile, mkdir, readdir, readFile, symlink } from "node:fs/promises";
import { existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { parseContractString } from "../../src/contract-source.js";
import { normalizeContract } from "../../src/normalizer.js";
import { runGenerators } from "../../src/generators/index.js";
import { generateTypeScript } from "../../src/generators/typescript.js";
import { BC_RUNTIME_VERSION } from "../../src/package-info.js";

// The generator option runtimeImport (#177): the generated behaviors import the
// behavior-contracts runtime the consumer depends on, instead of a copy of it.

const execFileAsync = promisify(execFile);
const REPO_ROOT = resolve(import.meta.dirname, "../..");

const CONTRACT = `cli_contracts: 0.1.0
info:
  title: demo
  version: 1.0.0
command_sets:
  demo:
    executable: demo
    commands:
      validate:
        summary: Validate.
        options:
          - name: depth
            value_name: n
            schema:
              type: integer
              minimum: 1
        exits:
          '0':
            description: Valid.
`;

/** Generates the TypeScript program of CONTRACT into `output` with the given generator options; the generator's status and error. */
async function generate(output: string, options: Record<string, unknown>): Promise<{ status: string; error?: string }> {
  const ctx = await normalizeContract(await parseContractString(CONTRACT));
  const result = await runGenerators([{ file: "cli-contract.yaml", ctx, contractYaml: CONTRACT }], {
    typescript: { enabled: true, output, templates: "builtin:typescript", options: { emitProgram: true, ...options } },
  });
  const generator = result.generators[0]!;
  return { status: generator.status, ...(generator.error !== undefined ? { error: generator.error } : {}) };
}

/** Writes a package.json under `dir`. */
async function writePackage(dir: string, pkg: Record<string, unknown>): Promise<void> {
  await mkdir(dir, { recursive: true });
  await writeFile(join(dir, "package.json"), JSON.stringify(pkg), "utf-8");
}

describe("runtimeImport: the behaviors import the runtime of the consumer's behavior-contracts (#177)", () => {
  let tmpDir: string;

  beforeEach(async () => {
    tmpDir = await mkdtemp(join(tmpdir(), "cli-contracts-runtime-import-"));
  });

  afterEach(async () => {
    await rm(tmpDir, { recursive: true, force: true });
  });

  it("generates no copy of the runtime, and the behaviors import the module runtimeImport names", async () => {
    const ctx = await normalizeContract(await parseContractString(CONTRACT));
    const copied = await generateTypeScript(ctx);
    const output = await generateTypeScript(ctx, { runtimeImport: "behavior-contracts/runtime" });

    expect(Object.keys(copied).filter((p) => p.startsWith("bc/bc-runtime/")).length).toBeGreaterThan(0);
    expect(Object.keys(output).filter((p) => p.startsWith("bc/bc-runtime/"))).toEqual([]);
    expect(output["bc/cli-program.ts"]).toContain('} from "behavior-contracts/runtime";');
    expect(output["bc/cli-program.ts"]).not.toContain("./bc-runtime/runtime.js");
    // Nothing else changes.
    expect(output["bc/cli-program.ts"]!.split('"behavior-contracts/runtime"').join('"./bc-runtime/runtime.js"')).toBe(copied["bc/cli-program.ts"]);
    expect(output["program.ts"]).toBe(copied["program.ts"]);
  });

  // The consumer's node_modules holds only the package runtimeImport names: ssot-contracts/bc-runtime
  // re-exports the runtime of the behavior-contracts ssot-contracts depends on (#191).
  for (const [runtimeImport, installed] of [
    ["behavior-contracts/runtime", "behavior-contracts"],
    ["ssot-contracts/bc-runtime", "ssot-contracts"],
  ] as const) {
    it(`builds with tsc alone and runs, runtimeImport ${runtimeImport} and only ${installed} installed`, async () => {
      const project = join(tmpDir, "consumer");
      await writePackage(project, { name: "consumer", version: "1.0.0", type: "module", private: true });
      await mkdir(join(project, "node_modules"), { recursive: true });
      await symlink(join(REPO_ROOT, "node_modules", installed), join(project, "node_modules", installed), "dir");
      await writeFile(
        join(project, "tsconfig.json"),
        JSON.stringify({
          compilerOptions: {
            target: "ES2022",
            module: "NodeNext",
            moduleResolution: "NodeNext",
            strict: true,
            outDir: "dist",
            rootDir: "src",
            skipLibCheck: true,
            typeRoots: [join(REPO_ROOT, "node_modules", "@types")],
            types: ["node"],
          },
          include: ["src"],
        }),
        "utf-8",
      );
      await mkdir(join(project, "src"), { recursive: true });
      await writeFile(
        join(project, "src", "bin.ts"),
        [
          'import { createProgram } from "./generated/program.js";',
          "await createProgram({",
          "  async validate(options) {",
          '    process.stdout.write("validated " + (options.depth ?? "-") + "\\n");',
          "  },",
          '}, "1.0.0", {',
          "  onUsageError(error) {",
          '    process.stderr.write(error.code + "\\n");',
          "    return 2;",
          "  },",
          "}).parse();",
          "",
        ].join("\n"),
        "utf-8",
      );

      expect(await generate(join(project, "src", "generated"), { runtimeImport })).toEqual({ status: "success" });
      expect(existsSync(join(project, "src", "generated", "bc", "bc-runtime"))).toBe(false);
      expect(await readFile(join(project, "src", "generated", "bc", "cli-program.ts"), "utf-8")).toContain(`} from ${JSON.stringify(runtimeImport)};`);

      await execFileAsync(process.execPath, [join(REPO_ROOT, "node_modules", "typescript", "bin", "tsc"), "-p", project]);
      expect(await readdir(join(project, "dist", "generated", "bc"))).toEqual(["cli-program.js"]);

      const bin = join(project, "dist", "bin.js");
      expect((await execFileAsync(process.execPath, [bin, "--version"])).stdout).toBe("1.0.0\n");
      expect((await execFileAsync(process.execPath, [bin, "validate", "--depth", "2"])).stdout).toBe("validated 2\n");
      const invalid = await execFileAsync(process.execPath, [bin, "validate", "--depth", "0"]).then(
        () => ({ code: 0, stderr: "" }),
        (err: { code: number; stderr: string }) => err,
      );
      expect([invalid.code, invalid.stderr]).toEqual([2, "commander.invalidArgument\n"]);
    }, 120000);
  }

  describe("checks the version of the consumer's behavior-contracts when the program is generated", () => {
    const [major, minor, patch] = BC_RUNTIME_VERSION.split(".").map(Number) as [number, number, number];
    const sameMinorLater = `${major}.${minor}.${patch + 1}`;
    const nextMinor = `${major}.${minor + 1}.0`;
    const earlier = patch > 0 ? `${major}.${minor}.${patch - 1}` : `${major}.${minor - 1}.0`;

    /** A consumer whose node_modules holds a behavior-contracts of `version`; its generated folder. */
    async function consumerWith(version: string | undefined): Promise<string> {
      const project = join(tmpDir, "consumer");
      await writePackage(project, { name: "consumer", version: "1.0.0" });
      if (version !== undefined) await writePackage(join(project, "node_modules", "behavior-contracts"), { name: "behavior-contracts", version });
      return join(project, "src", "generated");
    }

    it("accepts the version the behaviors are generated with, and a later patch (the negative control of the cases below)", async () => {
      expect(await generate(await consumerWith(BC_RUNTIME_VERSION), { runtimeImport: "behavior-contracts/runtime" })).toEqual({ status: "success" });
      expect(await generate(await consumerWith(sameMinorLater), { runtimeImport: "behavior-contracts/runtime" })).toEqual({ status: "success" });
    });

    for (const [what, version] of [
      ["an earlier version", earlier],
      ["a later minor version", nextMinor],
    ] as const) {
      it(`rejects ${what}, and writes no file`, async () => {
        const output = await consumerWith(version);
        const result = await generate(output, { runtimeImport: "behavior-contracts/runtime" });

        expect(result.status).toBe("failed");
        expect(result.error).toContain(`behavior-contracts ${version}`);
        expect(result.error).toContain(`^${BC_RUNTIME_VERSION}`);
        expect(existsSync(output)).toBe(false);
      });
    }

    it("rejects a consumer without behavior-contracts installed", async () => {
      const result = await generate(await consumerWith(undefined), { runtimeImport: "behavior-contracts/runtime" });
      expect(result.status).toBe("failed");
      expect(result.error).toContain("behavior-contracts is not installed");
    });

    it("does not check the consumer when the runtime is copied (no runtimeImport)", async () => {
      expect(await generate(await consumerWith(nextMinor), {})).toEqual({ status: "success" });
    });

    it("reads the version of behavior-contracts itself when it generates its own program (a relative runtimeImport, or its own name)", async () => {
      const own = join(tmpDir, "behavior-contracts");
      await writePackage(own, { name: "behavior-contracts", version: sameMinorLater });
      expect(await generate(join(own, "src", "generated"), { runtimeImport: "../../runtime.js" })).toEqual({ status: "success" });
      expect(await generate(join(own, "src", "generated2"), { runtimeImport: "behavior-contracts/runtime" })).toEqual({ status: "success" });

      const older = join(tmpDir, "older", "behavior-contracts");
      await writePackage(older, { name: "behavior-contracts", version: nextMinor });
      const result = await generate(join(older, "src", "generated"), { runtimeImport: "../../runtime.js" });
      expect(result.status).toBe("failed");
      expect(result.error).toContain(`behavior-contracts ${nextMinor}`);
    });

    it("rejects a runtimeImport that does not name the runtime of behavior-contracts", async () => {
      const output = await consumerWith(BC_RUNTIME_VERSION);
      const other = await generate(output, { runtimeImport: "other-package/runtime" });
      const relative = await generate(output, { runtimeImport: "../../runtime.js" });

      expect(other.status).toBe("failed");
      expect(other.error).toContain("behavior-contracts");
      expect(relative.status).toBe("failed");
      expect(relative.error).toContain("is in the package consumer");
      expect(await readFile(join(output, "..", "..", "package.json"), "utf-8")).toContain('"consumer"');
    });

    describe("a module of another package: it must have the exports of the runtime of the behavior-contracts it resolves (#191)", () => {
      const RUNTIME = join(REPO_ROOT, "node_modules", "behavior-contracts", "dist", "runtime.js");

      /** The names the runtime of behavior-contracts exports. */
      async function runtimeNames(): Promise<string[]> {
        return Object.keys(await import(pathToFileURL(RUNTIME).href));
      }

      /** The text of a module exporting the runtime's own values under `names`. */
      function reexporting(names: readonly string[]): string {
        return `import * as runtime from "behavior-contracts/runtime";\nexport const { ${names.join(", ")} } = runtime;\n`;
      }

      /**
       * A consumer whose node_modules holds the repository's behavior-contracts and the package `name`
       * whose module (index.js) is `text`, and, under that package, a behavior-contracts of `nested`
       * whose runtime re-exports the repository's; its generated folder.
       */
      async function consumerWithModule(name: string, text: string, nested?: string): Promise<string> {
        const project = join(tmpDir, `consumer-${name}-${nested ?? "none"}`);
        await writePackage(project, { name: "consumer", version: "1.0.0" });
        await mkdir(join(project, "node_modules"), { recursive: true });
        await symlink(join(REPO_ROOT, "node_modules", "behavior-contracts"), join(project, "node_modules", "behavior-contracts"), "dir");
        const pkg = join(project, "node_modules", name);
        await writePackage(pkg, { name, version: "1.0.0", type: "module", exports: { ".": "./index.js" } });
        await writeFile(join(pkg, "index.js"), text, "utf-8");
        if (nested !== undefined) {
          const bc = join(pkg, "node_modules", "behavior-contracts");
          await writePackage(bc, { name: "behavior-contracts", version: nested, type: "module", exports: { "./runtime": { import: "./runtime.js" } } });
          await writeFile(join(bc, "runtime.js"), `export * from ${JSON.stringify(pathToFileURL(RUNTIME).href)};\n`, "utf-8");
        }
        return join(project, "src", "generated");
      }

      it("accepts a module that re-exports the runtime (the negative control of the cases below)", async () => {
        const output = await consumerWithModule("facade", 'export * from "behavior-contracts/runtime";\n');
        expect(await generate(output, { runtimeImport: "facade" })).toEqual({ status: "success" });
        expect(await readFile(join(output, "bc", "cli-program.ts"), "utf-8")).toContain('} from "facade";');
      });

      it("rejects a module that lacks an export of the runtime, and writes no file", async () => {
        const output = await consumerWithModule("partial", reexporting((await runtimeNames()).filter((n) => n !== "SPEC_VERSIONS")));
        const result = await generate(output, { runtimeImport: "partial" });

        expect(result.status).toBe("failed");
        expect(result.error).toContain('runtimeImport "partial" is in the package partial, not in behavior-contracts');
        expect(result.error).toContain("lacks SPEC_VERSIONS");
        expect(existsSync(output)).toBe(false);
      });

      it("rejects a module that exports the runtime's names, one of them with another value", async () => {
        const names = (await runtimeNames()).filter((n) => n !== "codegenPrimitives");
        const output = await consumerWithModule("lookalike", `${reexporting(names)}export const codegenPrimitives = {};\n`);
        const result = await generate(output, { runtimeImport: "lookalike" });

        expect(result.status).toBe("failed");
        expect(result.error).toContain("differs in codegenPrimitives");
        expect(result.error).not.toContain("lacks");
        expect(existsSync(output)).toBe(false);
      });

      it("checks the version of the behavior-contracts the module re-exports, not the consumer's", async () => {
        const accepted = await consumerWithModule("facade", 'export * from "behavior-contracts/runtime";\n', sameMinorLater);
        expect(await generate(accepted, { runtimeImport: "facade" })).toEqual({ status: "success" });

        const rejected = await consumerWithModule("facade", 'export * from "behavior-contracts/runtime";\n', nextMinor);
        const result = await generate(rejected, { runtimeImport: "facade" });
        expect(result.status).toBe("failed");
        expect(result.error).toContain(`behavior-contracts ${nextMinor}`);
        expect(result.error).toContain(`^${BC_RUNTIME_VERSION}`);
      });
    });
  });
});
