/** Exit code the contract declares for "Invalid arguments / input" of a command. */
export const EXIT_INVALID_ARGS = 2;

/** A command was given arguments or input it cannot run with. Carries the error code written to the Error JSON. */
export class InvalidArgsError extends Error {
  readonly exitCode = EXIT_INVALID_ARGS;

  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "InvalidArgsError";
  }
}
