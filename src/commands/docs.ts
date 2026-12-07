import { resolve } from "node:path";
import { runGenerators } from "../generators/index.js";
import type { GenerateResult } from "../generated/types.js";
import { readSources, type ValidationFailed } from "./generate.js";

export interface DocsOptions {
  file?: string[];
  output?: string;
  dryRun?: boolean;
}

/**
 * Runs the markdown generator on every contract file, writing to one file
 * (`output`, by default docs/cli-reference.md), or, with `dryRun`, only
 * reporting the file it would write. The contracts are all validated before
 * anything is written. The generator fails, writing nothing, when two contract
 * files would write the same file.
 */
export async function runDocs(
  contractFiles: string[],
  options: DocsOptions = {},
): Promise<GenerateResult | ValidationFailed> {
  const sources = await readSources(contractFiles);
  if ("validationFailed" in sources) {
    return sources;
  }

  return runGenerators(
    sources,
    {
      markdown: {
        enabled: true,
        output: resolve(options.output ?? "docs/cli-reference.md"),
        templates: "builtin:markdown",
      },
    },
    undefined,
    undefined,
    options.dryRun,
  );
}
