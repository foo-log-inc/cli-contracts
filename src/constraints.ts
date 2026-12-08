import type { Constraints } from "./generated/contract-types.js";

/**
 * The groups of a command's `requiredOneOf`, at least one name of each of which an invocation gives. The contract writes one group as
 * a list of names (`[input, stdin]`), or the groups as a list of lists (`[[from, in], [out, shared-types-out]]`); an empty list has
 * no group.
 */
export function requiredOneOfGroups(constraints: Constraints | undefined): string[][] {
  const entries: (string | string[])[] = constraints?.requiredOneOf ?? [];
  return entries.length === 0 ? [] : entries.every((entry) => Array.isArray(entry)) ? (entries as string[][]) : [entries as string[]];
}
