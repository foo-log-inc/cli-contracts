import { readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { parseContractFile, resolveRefs, validateContract } from "../contract-source.js";
import { normalizeContract } from "../normalizer.js";
import { runGenerators, type GenerateSource } from "../generators/index.js";
import type { GenerateResult } from "../generated/types.js";
import type { CliContractsConfig } from "../generated/contract-types.js";
import type { ValidateResult } from "../generated/types.js";

export interface GenerateOptions {
  file?: string[];
  generators?: string[];
  output?: string;
  dryRun?: boolean;
  clean?: boolean;
  config?: CliContractsConfig;
}

/**
 * Runs the generators of the config on every contract file. The contracts are
 * all validated before any generator runs: the first invalid one is reported,
 * and nothing is generated.
 */
export async function runGenerate(
  contractFiles: string[],
  options: GenerateOptions = {},
): Promise<GenerateResult | { validationFailed: true; result: ValidateResult }> {
  const config = options.config;
  const generatorConfigs = config?.generators ?? {};

  if (Object.keys(generatorConfigs).length === 0 || contractFiles.length === 0) {
    return { generators: [] };
  }

  const sources: GenerateSource[] = [];
  for (const file of contractFiles) {
    const filePath = resolve(file);
    let doc = await parseContractFile(filePath);
    const validation = await validateContract(doc, { basePath: dirname(filePath) });

    if (!validation.valid) {
      return { validationFailed: true, result: validation };
    }

    doc = resolveRefs(doc, { basePath: dirname(filePath) });
    sources.push({ file, ctx: await normalizeContract(doc), contractYaml: readFileSync(filePath, "utf-8") });
  }

  return runGenerators(
    sources,
    generatorConfigs,
    options.generators,
    options.output,
    options.dryRun,
    options.clean,
  );
}
