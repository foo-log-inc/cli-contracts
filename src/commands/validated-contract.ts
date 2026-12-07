import { dirname } from "node:path";
import { parseContractFile, ParseError, ResolveError } from "../contract-source.js";
import { validateContract } from "../validator.js";
import { resolveRefs, RefResolutionError } from "../ref-resolver.js";
import type { ValidateResult } from "../generated/types.js";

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
  const validation = await validateContract(doc, { basePath: dirname(filePath) });
  if (!validation.valid) throw new ContractValidationError(filePath, validation);
  return resolveRefs(doc, { basePath: dirname(filePath) });
}

/** Whether an error is a failure of the input contract: it could not be read, parsed, composed, validated or have its references resolved. */
export function isContractInputError(err: unknown): boolean {
  return (
    err instanceof ContractValidationError ||
    err instanceof ParseError ||
    err instanceof ResolveError ||
    err instanceof RefResolutionError
  );
}
