// The policy derivation is the CliProgram.derivePolicy and introspect behaviors
// (src/behaviors/cli-program.ts), generated for TypeScript into src/bc/. This
// module gives them a command's contract as their input (policy-definition.ts)
// and types the result with the contract schema.
import type { Command, Option, Effects, EnvVar } from "./generated/contract-types.js";
import { derivePolicy as deriveOf, introspectCommand, optionValueOf } from "./policy-leaf.js";
import type { DerivedPolicy, IntrospectionResult } from "./policy-leaf.js";
import { namedPolicyDef, policyDef } from "./policy-definition.js";

export type {
  DerivedReadEffect,
  DerivedWriteEffect,
  DerivedNetworkEffect,
  DerivedPolicy,
  IntrospectionResult,
} from "./policy-leaf.js";

export interface OptionInput {
  value: unknown;
  specified: boolean;
}

export interface PolicyDerivationInput {
  command_id: string;
  command_effects?: Effects;
  options: Record<
    string,
    OptionInput & { definition: Option }
  >;
  env?: Record<string, EnvVar>;
}

// What an option has: a boolean option has its value, any other has it when it is specified and not null.
function given(input: OptionInput & { definition: Option }): boolean {
  return input.definition.schema?.type === "boolean" ? input.value === true || (input.specified && input.value != null) : input.specified && input.value != null;
}

export function isOptionActive(
  definition: Option,
  value: unknown,
  specified: boolean,
): boolean {
  const input = { definition, value, specified };
  const result = introspectCommand("", namedPolicyDef("", {}, { [definition.name]: definition }), given(input) ? { [definition.name]: value } : {});
  return result.active_options.length > 0;
}

export function derivePolicy(input: PolicyDerivationInput): DerivedPolicy {
  const options = Object.fromEntries(Object.entries(input.options).map(([name, o]) => [name, o.definition]));
  const values = Object.fromEntries(
    Object.entries(input.options)
      .filter(([, o]) => given(o))
      .map(([name, o]) => [name, optionValueOf(o.value)]),
  );
  return deriveOf(namedPolicyDef(input.command_id, { effects: input.command_effects, env: input.env }, options), values);
}

/**
 * Builds the introspection result for a command from the option values
 * the program parsed for it, keyed as the program keys them (`dry-run` → `dryRun`).
 * Generated programs reach the same derivation through deriveCommandPolicy.
 */
export function buildIntrospection(
  commandId: string,
  command: Command,
  optionValues: Record<string, unknown>,
  env?: Record<string, EnvVar>,
): IntrospectionResult {
  return introspectCommand(commandId, policyDef(commandId, { effects: command.effects, options: command.options, env }), optionValues);
}
