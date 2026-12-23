/** Exit code the contract declares for "Invalid arguments / input" of a command. */
export const EXIT_INVALID_ARGS = 2;

/**
 * A command was given arguments or input it cannot run with. Carries the error
 * code written to the Error JSON, and the exit code the contract declares for
 * it (2, "Invalid arguments", unless the command declares another).
 */
export class InvalidArgsError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly exitCode: number = EXIT_INVALID_ARGS,
  ) {
    super(message);
    this.name = "InvalidArgsError";
  }
}
