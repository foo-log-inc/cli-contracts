import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { mkdtemp, rm, writeFile, mkdir, readdir, readFile, symlink } from "node:fs/promises";
import { existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { parseContractString } from "../../src/contract-source.js";
import { normalizeContract } from "../../src/normalizer.js";
import { runGenerators } from "../../src/generators/index.js";
import { generateTypeScript } from "../../src/generators/typescript.js";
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

describe("直接実行する TypeScript の runtimeImport 互換性", () => {
  let tmpDir: string;

  beforeEach(async () => {
    tmpDir = await mkdtemp(join(tmpdir(), "cli-contracts-runtime-import-"));
  });

  afterEach(async () => {
    await rm(tmpDir, { recursive: true, force: true });
  });

  it("旧 runtimeImport を指定しても BC runtime に依存しない", async () => {
    const ctx = await normalizeContract(await parseContractString(CONTRACT));
    const output = await generateTypeScript(ctx);
    for (const runtimeImport of ["behavior-contracts/runtime", "ssot-contracts/bc-runtime"]) {
      expect(await generateTypeScript(ctx, { runtimeImport })).toEqual(output);
    }
  });

  it("commander だけをインストールしたプロジェクトで型検査と実行ができる", async () => {
      const installed = "commander";
      const runtimeImport = "ssot-contracts/bc-runtime";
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
      expect(await readFile(join(project, "src", "generated", "bc", "cli-program.ts"), "utf-8")).not.toContain(runtimeImport);

      await execFileAsync(process.execPath, [join(REPO_ROOT, "node_modules", "typescript", "bin", "tsc"), "-p", project]);
      expect((await readdir(join(project, "dist", "generated", "bc"))).sort()).toEqual(["cli-parser.js", "cli-program.js"]);

      const bin = join(project, "dist", "bin.js");
      expect((await execFileAsync(process.execPath, [bin, "--version"])).stdout).toBe("1.0.0\n");
      expect((await execFileAsync(process.execPath, [bin, "validate", "--depth", "2"])).stdout).toBe("validated 2\n");
      const invalid = await execFileAsync(process.execPath, [bin, "validate", "--depth", "0"]).then(
        () => ({ code: 0, stderr: "" }),
        (err: { code: number; stderr: string }) => err,
      );
      expect([invalid.code, invalid.stderr]).toEqual([2, "commander.invalidArgument\n"]);
    }, 120000);
});
