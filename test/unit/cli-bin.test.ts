import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { build } from "esbuild";
import ts from "typescript";
import { execFile, spawnSync } from "node:child_process";
import { promisify } from "node:util";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { buildCli } from "../../bundle/build.mjs";
import { cacheDirectory } from "../../bundle/bin.mjs";

const root = mkdtempSync(join(tmpdir(), "cli-bin-"));
const bin = join(root, "bin.mjs");
const outfile = join(root, "test.bundle.mjs");
const plugin = join(root, "test plugin.mjs");
const sdk = join(root, "node_modules", "example-sdk");
const files = (dir: string) => readdirSync(dir, { recursive: true, encoding: "utf8" })
  .filter(f => f.endsWith(".v8")).map(f => join(dir, f));

beforeAll(async () => {
  mkdirSync(sdk, { recursive: true });
  writeFileSync(join(sdk, "package.json"), JSON.stringify({ type: "module", exports: { import: "./index.js" } }));
  writeFileSync(join(sdk, "index.js"), "export const url = import.meta.url;");
  writeFileSync(plugin, "export const url = import.meta.url;");
  await buildCli({
    build, ts, bin, outfile, minify: true, external: ["example-sdk"],
    stdin: {
      sourcefile: "fixture.js",
      contents: `
        export const completion = (async () => {
          if (process.argv[2] === "--help") return;
          __cliCommand?.();
          console.log(import.meta.url, (await import("example-sdk")).url, (await import(process.argv[3])).url);
          if (process.argv[2] === "throw") throw new Error("main failed");
          if (process.argv[2] === "exit") process.exit(4);
        })();
      `,
    },
  });
});
afterAll(() => rmSync(root, { recursive: true, force: true }));

function run(cache: string, op = "test", entry = bin, disabled = false) {
  const { status, stdout, stderr } = spawnSync(process.execPath, [entry, op, pathToFileURL(plugin).href], {
    cwd: tmpdir(), encoding: "utf8", env: { ...process.env, XDG_CACHE_HOME: cache, NODE_DISABLE_COMPILE_CACHE: disabled ? "1" : "0" },
  });
  return { status, stdout, stderr };
}

it("win32 では cache を作らず単独の ESM と同じ結果を返す", () => {
  const cache = mkdtempSync(join(root, "win32-"));
  const preload = join(root, "win32.mjs");
  writeFileSync(preload, 'Object.defineProperty(process, "platform", { value: "win32" });');
  const direct = run(cache, "test", outfile);
  expect(direct.status).toBe(0);
  const { status, stdout, stderr } = spawnSync(process.execPath,
    ["--import", pathToFileURL(preload).href, bin, "test", pathToFileURL(plugin).href], {
      cwd: tmpdir(), encoding: "utf8", env: { ...process.env, XDG_CACHE_HOME: cache, NODE_DISABLE_COMPILE_CACHE: "0" },
    });
  expect({ status, stdout, stderr }).toEqual(direct);
  expect(files(cache)).toEqual([]);
});

describe.skipIf(process.platform === "win32")("共通 bin", () => {
  it("単独の ESM と初回・再利用で、別 cwd から SDK と file URL の同じモジュールを読む", () => {
    const cache = mkdtempSync(join(root, "cache-"));
    const direct = run(cache, "test", outfile);
    expect(direct).toEqual({ status: 0, stderr: "", stdout: [outfile, join(sdk, "index.js"), plugin].map(p => pathToFileURL(p).href).join(" ") + "\n" });
    expect(run(cache, "--help").status).toBe(0);
    expect(files(cache)).toEqual([]);
    expect(run(cache)).toEqual(direct);
    const [file] = files(cache);
    const first = statSync(file);
    expect(first.mode & 0o777).toBe(0o600);
    expect(run(cache)).toEqual(direct);
    expect(statSync(file).ino).toBe(first.ino);
    writeFileSync(file, "bad data");
    expect(run(cache)).toEqual(direct);
    expect(statSync(file).size).toBeGreaterThan(8);
    const old = join(dirname(file), "1-" + "0".repeat(64) + ".v8");
    writeFileSync(old, "old");
    expect(run(cache, "exit").status).toBe(4);
    expect(readFileSync(old, "utf8")).toBe("old");
    writeFileSync(file, "");
    expect(run(cache, "exit").status).toBe(4);
    expect(files(cache)).toEqual([file]);
  });

  it("無効時や利用できない保存先では通常起動し、main 以降の失敗を再実行しない", () => {
    const cache = mkdtempSync(join(root, "disabled-"));
    const direct = run(cache, "test", outfile);
    expect(run(cache, "test", bin, true)).toEqual(direct);
    expect(run(plugin)).toEqual(direct);
    expect(files(cache)).toEqual([]);
    const failed = run(cache, "throw");
    expect(failed.status).toBe(1);
    expect(failed.stdout).toBe(direct.stdout);
    expect(failed.stderr).toContain("main failed");
    const location = (err: string) => err.match(/file:.*test\.bundle\.mjs:\d+:\d+/)?.[0];
    expect(location(failed.stderr)).toBeTruthy();
    expect(location(failed.stderr)).toBe(location(run(cache, "throw", outfile).stderr));
  });

  it("初回の並行起動後も保存した1件を使い、書込失敗で終了コードを変えない", async () => {
    const cache = mkdtempSync(join(root, "parallel-"));
    const direct = run(cache, "test", outfile);
    const start = () => promisify(execFile)(process.execPath, [bin, "test", pathToFileURL(plugin).href], {
      env: { ...process.env, XDG_CACHE_HOME: cache, NODE_DISABLE_COMPILE_CACHE: "0" },
    });
    for (const result of await Promise.all([start(), start()])) {
      expect(result.stdout).toBe(direct.stdout);
      expect(result.stderr).toBe("");
    }
    expect(files(cache)).toHaveLength(1);
    const [file] = files(cache);
    expect(readdirSync(dirname(file))).toHaveLength(1);
    expect(run(cache)).toEqual(direct);
    const failWrite = join(root, "fail-write.mjs");
    writeFileSync(failWrite, 'import { Script } from "node:vm"; Script.prototype.createCachedData = () => { throw Error("failed"); };');
    const result = spawnSync(process.execPath, ["--import", failWrite, bin, "exit", pathToFileURL(plugin).href], {
      encoding: "utf8", env: { ...process.env, XDG_CACHE_HOME: join(root, "save-failure") },
    });
    expect(result.status).toBe(4);
    expect(result.stderr).toBe("");
    expect(result.stdout).toBe(direct.stdout);
  });

  it("symlink 解決先と全祖先について所有者と mode を扱う", () => {
    const parent = mkdtempSync(join(root, "parent-"));
    const link = join(root, "link");
    symlinkSync(parent, link);
    vi.stubEnv("XDG_CACHE_HOME", link);
    try {
      const target = cacheDirectory("app");
      expect(target).toBe(realpathSync(join(parent, "app")));
      const check = (path: string, mode: number, uid = process.getuid!()) =>
        cacheDirectory("app", (p: string) => p === path ? { mode, uid, isDirectory: () => true } : statSync(p));
      for (const mode of [0o720, 0o702]) {
        expect(check(target, mode)).toBeUndefined();
        expect(check(dirname(target), mode)).toBeUndefined();
      }
      expect(check(dirname(target), 0o1777, 0)).toBe(target);
      expect(check(dirname(target), 0o700, process.getuid!() + 1)).toBeUndefined();
    } finally {
      vi.unstubAllEnvs();
    }
  });
});
