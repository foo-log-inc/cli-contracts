/**
 * The command of the bundle (the bin of package.json, dist/cli-contracts.bundle.mjs, which esbuild.bundle.mjs builds from this module): it
 * turns on the compile cache of Node.js (module.enableCompileCache), then loads the CLI (dist/bundle/main.mjs and the chunks it loads), so a
 * run after the first reads the compiled code of the modules of the CLI from the cache instead of compiling them again. The cache applies to
 * the modules loaded after it is turned on, so it is turned on in this module, before the CLI is loaded.
 *
 * The cache is in the directory that NODE_COMPILE_CACHE names, else in node-compile-cache below the temporary directory of the system. Where
 * the directory cannot be created or written, enableCompileCache returns the status FAILED and the CLI runs without the cache, with the same
 * output; NODE_DISABLE_COMPILE_CACHE=1 leaves it off.
 */
import { enableCompileCache } from "node:module";

// Node.js 22.1 and later (package.json engines: 22.5 or later); the declarations of @types/node 20 do not have it.
declare module "node:module" {
  function enableCompileCache(cacheDir?: string): { status: number; message?: string; directory?: string };
}

enableCompileCache();

// A variable, so that esbuild leaves the CLI out of this module and loads it from the file next to it.
const cli = "./bundle/main.mjs";
await import(cli);
