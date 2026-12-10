import { readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { resolveRefs, validateContract, writtenContractFile } from "../contract-source.js";
import { normalizeContract } from "../normalizer.js";
import { runGenerators, type GenerateSource } from "../generators/index.js";
import { useContractValues } from "../generators/runtime-spec.js";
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
 * generators run on. The first invalid contract is returned instead. The value
 * of the text of each file is the document that the reading parsed
 * (useContractValues), so the generators do not parse the file again.
 */
export async function readSources(contractFiles: readonly string[]): Promise<GenerateSource[] | ValidationFailed> {
  const sources: GenerateSource[] = [];
  const values: [string, Record<string, unknown>][] = [];
  for (const file of contractFiles) {
    const filePath = resolve(file);
    const read = await writtenContractFile(filePath);
    let doc = read.document;
    const validation = await validateContract(doc, { basePath: dirname(filePath) });

    if (!validation.valid) {
      return { validationFailed: true, result: validation };
    }

    doc = resolveRefs(doc, { basePath: dirname(filePath) });
    const contractYaml = readFileSync(filePath, "utf-8");
    values.push([contractYaml, read.written]);
    sources.push({ file, ctx: await normalizeContract(doc), contractYaml });
  }
  useContractValues(values);
  return sources;
}
