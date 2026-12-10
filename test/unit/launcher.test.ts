import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { execFile } from "node:child_process";
import { mkdtemp, mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
import { transform } from "esbuild";

const execFileAsync = promisify(execFile);

// The command of the bundle (src/launcher.ts) turns on the compile cache of Node.js and loads the CLI next to it
// (bundle/main.mjs). Here the CLI is a module that writes one line, so the run shows what the launcher itself does.
describe("launcher (dist/cli-contracts.bundle.mjs)", () => {
  let dir: string;
  /** A regular file: a directory below it cannot be created, whoever runs the test (root included). */
  let notADirectory: string;

  beforeAll(async () => {
    dir = await mkdtemp(join(tmpdir(), "cli-contracts-launcher-"));
    const source = await readFile(resolve(import.meta.dirname, "../../src/launcher.ts"), "utf-8");
    const { code } = await transform(source, { loader: "ts", format: "esm", target: "node22" });
    await writeFile(join(dir, "launcher.mjs"), code);
    await mkdir(join(dir, "bundle"));
    await writeFile(join(dir, "bundle", "main.mjs"), 'process.stdout.write("cli ran\\n");\n');
    notADirectory = join(dir, "file");
    await writeFile(notADirectory, "");
  });

  afterAll(async () => {
    if (dir) await rm(dir, { recursive: true, force: true });
  });

  /** Runs the launcher with the environment `env` (over that of the test, without the variables of the compile cache). */
  async function run(env: Record<string, string>): Promise<{ stdout: string; stderr: string }> {
    const base = { ...process.env };
    delete base.NODE_COMPILE_CACHE;
    delete base.NODE_DISABLE_COMPILE_CACHE;
    return execFileAsync(process.execPath, [join(dir, "launcher.mjs")], { cwd: dir, env: { ...base, ...env }, encoding: "utf-8" });
  }

  it("writes the cache below the temporary directory and runs the CLI", async () => {
    const temporary = join(dir, "tmp");
    await mkdir(temporary);
    const { stdout, stderr } = await run({ TMPDIR: temporary, TMP: temporary, TEMP: temporary });
    expect(stdout).toBe("cli ran\n");
    expect(stderr).toBe("");
    // The cache is on: Node.js wrote the compiled code of the modules into it.
    expect((await readdir(join(temporary, "node-compile-cache"), { recursive: true })).length).toBeGreaterThan(0);
  });

  it("runs the CLI without an error when the temporary directory cannot hold the cache", async () => {
    const temporary = join(notADirectory, "tmp");
    const { stdout, stderr } = await run({ TMPDIR: temporary, TMP: temporary, TEMP: temporary });
    expect(stdout).toBe("cli ran\n");
    expect(stderr).toBe("");
  });

  it("runs the CLI without an error when NODE_COMPILE_CACHE names a place that cannot be written", async () => {
    const temporary = join(notADirectory, "tmp");
    const { stdout, stderr } = await run({ NODE_COMPILE_CACHE: join(notADirectory, "cache"), TMPDIR: temporary, TMP: temporary, TEMP: temporary });
    expect(stdout).toBe("cli ran\n");
    expect(stderr).toBe("");
  });
});
