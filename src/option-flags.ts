import type { NormalizedOption, Option } from "./generated/contract-types.js";

/** How an option is registered on the command line. */
export interface OptionFlags {
  /** The option as commander registers it: short alias, long flag, value placeholder. */
  flags: string;
  /** The long flag alone: the first of the spellings of the option. */
  long: string;
  /**
   * The second of the spellings of the option, when it has one: the spelling
   * that gives a boolean the value false. commander sets the same key from it.
   */
  negated?: string;
  /** The key the parsed value is kept under (`dry-run` → `dryRun`). */
  key: string;
  /**
   * The name starts with the prefix that commander reads as negating the rest
   * of a flag; the option keeps its declared name and key instead.
   */
  noPrefixed: boolean;
}

/** The prefix of a name that commander reads as negating the rest of the flag. */
const COMMANDER_NEGATION_PREFIX = "no-";

/**
 * Whether the option's values are collected into an array: a value option the
 * contract declares `repeatable`, given once per value (`--tag a --tag b`).
 */
export function optionTakesManyValues(opt: Option): boolean {
  return opt.schema?.type !== "boolean" && opt.repeatable === true;
}

/**
 * The registration of an option from its spellings, which the normalizer takes from the operation that declares the rule of the
 * spellings (optionLists of the Contract foo.log.contracts.cli.document): the first is the long flag, the second, when there is one, the negated flag.
 */
export function optionFlags(opt: NormalizedOption): OptionFlags {
  const [long, negated] = opt.spellings;
  if (long === undefined) throw new Error(`option "${opt.name}" has no spelling`);
  const isBoolean = opt.schema?.type === "boolean";
  const valueName = opt.value_name ?? "value";
  const longWithValue = isBoolean ? long : `${long} <${valueName}>`;
  const alias = opt.aliases?.[0];
  const flags = alias === undefined ? longWithValue : `-${alias}, ${longWithValue}`;
  const key = camelCase(opt.name);
  const noPrefixed = opt.name.startsWith(COMMANDER_NEGATION_PREFIX);
  return negated === undefined ? { flags, long, key, noPrefixed } : { flags, long, negated, key, noPrefixed };
}

/**
 * Joins the `-`-separated words of a name in camelCase, the way commander
 * names the key it keeps a `--<name>` option's value under (`dry-run` →
 * `dryRun`).
 */
export function camelCase(name: string): string {
  return name
    .split("-")
    .map((word, i) => (i === 0 ? word : word.charAt(0).toUpperCase() + word.slice(1)))
    .join("");
}
