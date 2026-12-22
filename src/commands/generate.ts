import { resolve, dirname } from "node:path";
import { readContractSource, resolveRefs, validateContract } from "../contract-source.js";
import { normalizeContract } from "../normalizer.js";
import { runGenerators, type GenerateSource } from "../generators/index.js";
import type { GenerateResult } from "../generated/types.js";
import type { CliContractsConfig } from "../generated/contract-types.js";
import type { ValidateResult } from "../generated/types.js";
import { InvalidArgsError } from "./invalid-args.js";

export interface GenerateOptions {
  file?: string[];
  generators?: string[];
  output?: string;
  dryRun?: boolean;
  clean?: boolean;
  config?: CliContractsConfig;
}

/** The result of a contract file that is not valid: nothing was generated. */
export interface ValidationFailed {
  validationFailed: true;
  result: ValidateResult;
}

/**
 * Runs the generators of the config on every contract file. The contracts are
 * all validated before any generator runs: the first invalid one is reported,
 * and nothing is generated.
 */
export async function runGenerate(
  contractFiles: string[],
  options: GenerateOptions = {},
): Promise<GenerateResult | ValidationFailed> {
  const config = options.config;
  const generatorConfigs = config?.generators ?? {};
  const unknown = (options.generators ?? []).filter((name) => !Object.hasOwn(generatorConfigs, name));
  if (unknown.length > 0) {
    throw new InvalidArgsError(
      "INVALID_ARGS",
      `The config declares no generator ${unknown.map((name) => JSON.stringify(name)).join(", ")} (it declares: ${Object.keys(generatorConfigs).join(", ") || "none"})`,
    );
  }

  if (Object.keys(generatorConfigs).length === 0 || contractFiles.length === 0) {
    return { generators: [] };
  }

  const sources = await readSources(contractFiles);
  if ("validationFailed" in sources) {
    return sources;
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

/**
 * Reads and validates every contract file, in their order, as the sources the
 * generators run on. The first invalid contract is returned instead.
 */
export async function readSources(contractFiles: readonly string[]): Promise<GenerateSource[] | ValidationFailed> {
  const sources: GenerateSource[] = [];
  for (const file of contractFiles) {
    const filePath = resolve(file);
    const { document, yaml } = readContractSource(filePath);
    const validation = await validateContract(document, { basePath: dirname(filePath) });

    if (!validation.valid) {
      return { validationFailed: true, result: validation };
    }

    const doc = resolveRefs(document, { basePath: dirname(filePath) });
    sources.push({ file, ctx: await normalizeContract(doc), contractYaml: yaml });
  }
  return sources;
}
