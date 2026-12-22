// Standalone arguments of the command wrappers. Copied by cli-contracts generate.
// This file imports nothing. The command wrappers and `cli-contracts test` build the arguments they run a CLI with here.

/** Whether a CLI's parser may read a value as an option: two characters or more, beginning with `-`. */
function maybeOption(value: string): boolean {
  return value.length > 1 && value.startsWith("-");
}

/** An option's flag and one value: `--name=value` when the value may be read as an option, `--name value` otherwise. */
export function optionArgs(flag: string, value: string): string[] {
  return maybeOption(value) ? [`${flag}=${value}`] : [flag, value];
}

/**
 * The command's path, its positional arguments and its options. When a
 * positional argument may be read as an option, the options come first and
 * the positional arguments after `--`.
 */
export function commandArgs(path: readonly string[], positionals: readonly string[], options: readonly string[]): string[] {
  return positionals.some(maybeOption) ? [...path, ...options, "--", ...positionals] : [...path, ...positionals, ...options];
}
