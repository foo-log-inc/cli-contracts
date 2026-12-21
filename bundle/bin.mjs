// buildCli がこのファイルの末尾に起動引数を付けて bin として配布する。
import { accessSync, constants, lstatSync, mkdirSync, readFileSync, readdirSync, realpathSync, renameSync, unlinkSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { Script } from "node:vm";
import { cachedDataVersionTag } from "node:v8";

export function cacheDirectory(name, stat = lstatSync) {
  const root = process.env.XDG_CACHE_HOME ||
    join(homedir(), process.platform === "darwin" ? "Library/Caches" : ".cache");
  const path = join(root, name);
  let dir;
  try {
    dir = realpathSync(path);
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    mkdirSync(path, { recursive: true, mode: 0o700 });
    dir = realpathSync(path);
  }
  const uid = process.getuid();
  for (let p = dir; ; p = dirname(p)) {
    const s = stat(p);
    if (!s.isDirectory() || (s.uid !== uid && s.uid !== 0)) return;
    if (p === dir && (s.mode & 0o077)) return;
    if ((s.mode & 0o022) && !(s.mode & 0o1000)) return;
    if (p === dirname(p)) break;
  }
  accessSync(dir, constants.W_OK);
  return dir;
}

function save(script, dir, key) {
  const temp = join(dir, key + "." + process.pid + ".tmp");
  try {
    const old = readdirSync(dir).filter(file => file !== key && /^\d+-[a-f0-9]{64}\.v8$/.test(file));
    writeFileSync(temp, script.createCachedData(), { flag: "wx", mode: 0o600 });
    try { renameSync(temp, join(dir, key)); }
    catch { unlinkSync(temp); return; }
    for (const file of old) unlinkSync(join(dir, file));
  } catch {
    // 終了時の cache 書込失敗はコマンドの結果に影響させない。
  }
}

function prepare(url, range, digest) {
  if (process.platform === "win32" || process.env.NODE_DISABLE_COMPILE_CACHE === "1") return;
  const filename = fileURLToPath(url);
  const dir = cacheDirectory(basename(filename));
  if (!dir) return;
  const key = cachedDataVersionTag() + "-" + digest + ".v8";
  let cachedData;
  try {
    cachedData = readFileSync(join(dir, key));
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
  const { start, end, lineOffset, columnOffset } = range;
  const source = readFileSync(filename).subarray(start, end).toString("utf8");
  const script = new Script(source, { filename: url.href, lineOffset, columnOffset, cachedData });
  const main = script.runInThisContext();
  // 実際のコマンドを選んだ時だけ、process.exit() にも間に合うよう同期保存を予約する。
  const onCommand = !cachedData || script.cachedDataRejected
    ? () => process.once("exit", () => save(script, dir, key))
    : undefined;
  return () => main(createRequire(url), filename, dirname(filename), { url: url.href, resolve: import.meta.resolve },
    (specifier, options) => import(specifier, options), onCommand);
}

async function launch(file, range, digest) {
  const url = new URL(file, import.meta.url);
  let run;
  try {
    run = prepare(url, range, digest);
  } catch {
    // main の起動前だけ、単独配布用の ESM に切り替えられる。
  }
  if (run) await run();
  else await import(url.href);
}
