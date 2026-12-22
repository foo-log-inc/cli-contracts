import { createRequire } from "node:module";

// cli-contracts' own package.json, read from the folder above this module's
// (src/ when run from source, dist/ when built or bundled).
const require = createRequire(import.meta.url);
const pkg = require("../package.json") as { version: string };

export const VERSION: string = pkg.version;
