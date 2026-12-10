import { createRequire } from "node:module";

// <package-json> (esbuild.bundle.mjs replaces what is between these markers with the values of package.json)
// cli-contracts' own package.json, read from the folder above this module's
// (src/ when run from source, dist/ when built).
const require = createRequire(import.meta.url);
const pkg = require("../package.json") as { version: string; dependencies: Record<string, string> };
// </package-json>

export const VERSION: string = pkg.version;

/**
 * The version of behavior-contracts the behaviors under src/bc/ are generated
 * with and their runtime (src/bc/bc-runtime/) is built from: cli-contracts'
 * dependency, which names one version.
 */
export const BC_RUNTIME_VERSION: string = pkg.dependencies["behavior-contracts"] ?? "";
