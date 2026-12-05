import { dirname } from "node:path";
import { parseContractFile } from "../parser.js";
import { validateContract } from "../validator.js";
import { resolveRefs } from "../ref-resolver.js";
import type { ValidateResult } from "../types.js";

/** Exit code the contract declares for "Contract validation/parse failed." (LLM commands). */
export const EXIT_CONTRACT_INVALID = 3;

/** The input contract failed validation. Carries the validation result. */
export class ContractValidationError extends Error {
  readonly exitCode = EXIT_CONTRACT_INVALID;

  constructor(
    readonly filePath: string,
    readonly validation: ValidateResult,
  ) {
    super(`Contract validation failed: ${filePath} (${validation.error_count} error(s))`);
    this.name = "ContractValidationError";
  }
}

/** Parses, validates and resolves the references of the input contract of a command; throws ContractValidationError when it is invalid. */
export async function loadValidatedContract(filePath: string) {
  const doc = await parseContractFile(filePath);
  const validation = validateContract(doc, { basePath: dirname(filePath) });
  if (!validation.valid) throw new ContractValidationError(filePath, validation);
  return resolveRefs(doc, { basePath: dirname(filePath) });
}
