import { resolve } from "node:path";
import { formatOutput } from "../output.js";
import { resolveContractFile } from "../contract-source.js";

export interface ResolveCommandOptions {
  file?: string;
  format?: "yaml" | "json";
}

export interface ResolveCommandResult {
  document: unknown;
  source_path: string;
  base_paths: string[];
  output: string;
}

export async function runResolve(
  contractFile: string,
  options: ResolveCommandOptions = {},
): Promise<ResolveCommandResult> {
  const filePath = resolve(contractFile);
  const result = await resolveContractFile(filePath);
  const format = options.format ?? "yaml";

  const output = formatOutput(result.document, format);

  return {
    document: result.document,
    source_path: result.sourcePath,
    base_paths: result.basePaths,
    output,
  };
}
