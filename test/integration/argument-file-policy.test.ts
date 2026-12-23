import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { build } from "esbuild";

const execFileAsync = promisify(execFile);
const CLI = resolve(import.meta.dirname, "../../dist/cli.js");
const CONTRACT = resolve(import.meta.dirname, "../conformance/contracts/files.yaml");

interface Introspection {
  command: string;
  active_options: string[];
  policy: { side_effects: string[]; reads: { source: string; path?: string }[]; writes: { kind: string; source: string; mode?: string; path?: string }[] };
}

describe("--introspect derives the policy from the file contracts of the arguments given", () => {
  let dir: string;
  let program: string;

  beforeAll(async () => {
    dir = await mkdtemp(join(tmpdir(), "cli-contracts-argument-policy-"));
    const config = join(dir, "cli-contracts.config.yaml");
    await writeFile(
      config,
      `version: 0.1.0\ninput:\n  files:\n    - ${CONTRACT}\ngenerators:\n  typescript:\n    enabled: true\n    output: ${join(dir, "gen")}\n    templates: builtin:typescript\n`,
      "utf-8",
    );
    const generated = await execFileAsync(process.execPath, [CLI, "generate", "-c", config]);
    expect(generated.stdout).toContain("status: success");
    await writeFile(join(dir, "main.ts"), 'import { createProgram } from "./gen/program.js";\ncreateProgram({} as never, "1.0.0").parse(process.argv);\n', "utf-8");
    program = join(dir, "main.cjs");
    await build({ entryPoints: [join(dir, "main.ts")], bundle: true, platform: "node", format: "cjs", outfile: program, nodePaths: [resolve(import.meta.dirname, "../../node_modules")], logLevel: "silent" });
  }, 60000);

  afterAll(async () => {
    if (dir) await rm(dir, { recursive: true, force: true });
  });

  async function introspect(...argv: string[]): Promise<Introspection> {
    const { stdout } = await execFileAsync(process.execPath, [program, ...argv, "--introspect"]);
    return JSON.parse(stdout) as Introspection;
  }

  it("an argument whose file contract writes: the policy writes the file it names, and lists no active option", async () => {
    const result = await introspect("save", "out.txt");

    expect(result.active_options).toEqual([]);
    expect(result.policy.side_effects).toEqual(["file_write"]);
    expect(result.policy.writes).toEqual([{ kind: "option-file", option: "out", path: "out.txt", mode: "write", source: "argument:out" }]);
  }, 30000);

  it("an optional argument that the invocation does not give: the policy does not write it", async () => {
    const result = await introspect("save");

    expect([result.active_options, result.policy.side_effects, result.policy.writes]).toEqual([[], [], []]);
  }, 30000);

  it("a variadic argument whose file contract reads: the policy reads the files, and none when none is given", async () => {
    const given = await introspect("copy", "a.txt", "b.txt");
    const none = await introspect("copy");

    expect(given.policy.reads).toEqual([{ kind: "option-file", option: "sources", source: "argument:sources" }]);
    expect([given.policy.side_effects, none.policy.reads]).toEqual([[], []]);
  }, 30000);
});
