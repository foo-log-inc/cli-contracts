import type { Argument, Effects, EnvVar, Option } from "./generated/contract-types.js";
import type {
  EffectsDefinition as EffectsDef,
  NetworkEntry as NetworkEffect,
  OptionDefinition as OptionDef,
  PolicyDefinition as PolicyDef,
  ReadEntry as ReadEffect,
  WriteEntry as WriteEffect,
} from "./policy-leaf.js";
import { camelCase } from "./option-flags.js";

// The input of the policy derivation (the CliProgram.derivePolicy and
// introspect behaviors, src/behaviors/cli-program.ts): the part of a command's
// contract its policy is derived from, as the behaviors read it. Everything the
// contract alone decides is computed here, once, when a program is generated
// (or when the library derives a policy): the effects as the entries the policy
// lists, with their sources, each source's risk rank and confirmation.

const RISK_RANK: Record<string, number> = { low: 0, medium: 1, high: 2, critical: 3 };

type ReadItem = NonNullable<Effects["reads"]>[number];
type WriteItem = NonNullable<Effects["writes"]>[number];
type NetworkObject = Exclude<NonNullable<Effects["network"]>, boolean>;

/** The part of the command's contract the policy is derived from, as the contract (schema) gives it. */
export interface CommandPolicyContract {
  effects?: Effects | undefined;
  options?: readonly Option[] | undefined;
  arguments?: readonly Argument[] | undefined;
  env?: Readonly<Record<string, EnvVar>> | undefined;
}

// A slot reference is the slot's name; it is the target it reads or writes.
function semanticRead(item: ReadItem, source: string): ReadEffect {
  const read = typeof item === "string" ? { target: item, description: undefined } : item;
  return { kind: "semantic", option: null, path: null, target: read.target, description: read.description ?? null, source };
}

function semanticWrite(item: WriteItem, source: string): WriteEffect {
  const write = typeof item === "string" ? { target: item } : item;
  return {
    kind: "semantic",
    option: null,
    path: null,
    mode: null,
    target: write.target,
    description: ("description" in write ? write.description : undefined) ?? null,
    overwrite: ("overwrite" in write ? write.overwrite : undefined) ?? null,
    destructive: ("destructive" in write ? write.destructive : undefined) ?? null,
    idempotent: ("idempotent" in write ? write.idempotent : undefined) ?? null,
    idempotencyKey: ("idempotency_key" in write ? write.idempotency_key : undefined) || null,
    idempotentNote: ("idempotent_note" in write ? write.idempotent_note : undefined) || null,
    source,
  };
}

function networkEffect(network: NetworkObject, source: string): NetworkEffect {
  return {
    description: network.description || null,
    domains: network.domains ? [...network.domains] : null,
    idempotent: network.idempotent ?? null,
    idempotencyKey: network.idempotency_key || null,
    idempotentNote: network.idempotent_note || null,
    source,
  };
}

/** What a source of effects (the command, or an option) declares; a source that has none declares nothing. */
export function effectsDef(effects: Effects | undefined, source: string): EffectsDef {
  const level = effects?.risk_level ?? "low";
  const rank = RISK_RANK[level] ?? 0;
  const network = effects?.network;
  return {
    riskLevel: level,
    riskRank: rank,
    // The source's explicit requires_confirmation, or else its own risk level at high or above.
    confirmation: effects?.requires_confirmation ?? rank >= (RISK_RANK.high ?? 2),
    reads: ((effects?.reads ?? []) as ReadItem[]).map((r) => semanticRead(r, source)),
    writes: ((effects?.writes ?? []) as WriteItem[]).map((w) => semanticWrite(w, source)),
    network: Boolean(network),
    networkEffects: typeof network === "object" ? [networkEffect(network, source)] : [],
    executionMode: effects?.execution_mode ?? null,
  };
}

/**
 * The definition of an option, or of an argument (keyed `<name>`, its source
 * `argument:<name>`). `key` is the key its value is given under: the key
 * the program keeps the value under, unless the caller keys its values by
 * another name.
 */
export function optionDef(opt: Option, key: string = camelCase(opt.name), name: string = opt.name, source: string = `option:${name}`): OptionDef {
  const mode = opt.file?.mode;
  return {
    name,
    key,
    isBoolean: opt.schema?.type === "boolean",
    repeatable: opt.repeatable === true,
    fileReads:
      mode === "read" || mode === "readWrite"
        ? [{ kind: "option-file", option: name, path: null, target: null, description: null, source }]
        : [],
    fileWrites:
      mode === "write" || mode === "append" || mode === "readWrite"
        ? [
            {
              kind: "option-file",
              option: name,
              path: null,
              mode,
              target: null,
              description: null,
              overwrite: null,
              destructive: null,
              idempotent: null,
              idempotencyKey: null,
              idempotentNote: null,
              source,
            },
          ]
        : [],
    effects: effectsDef(opt.effects, source),
  };
}

/** The names of the environment variables marked sensitive, in the contract's order. */
function secretsOf(env: Readonly<Record<string, EnvVar>> | undefined): string[] {
  return Object.entries(env ?? {})
    .filter(([, envVar]) => envVar.sensitive)
    .map(([name]) => name);
}

/** The definition of a command's policy. */
export function policyDef(commandId: string, contract: CommandPolicyContract): PolicyDef {
  return {
    effects: effectsDef(contract.effects, `command:${commandId}`),
    // The arguments whose file contract reads or writes, after the options, keyed `<name>` (no option has such a key).
    options: [
      ...(contract.options ?? []).map((opt) => optionDef(opt)),
      ...(contract.arguments ?? [])
        .filter((arg) => arg.file?.mode !== undefined)
        .map((arg) => optionDef({ name: arg.name, file: arg.file, repeatable: arg.variadic === true }, `<${arg.name}>`, arg.name, `argument:${arg.name}`)),
    ],
    secrets: secretsOf(contract.env),
  };
}

/** The definition of the policy of a command whose options are keyed by their names (the derivation the library offers). */
export function namedPolicyDef(commandId: string, contract: CommandPolicyContract, options: Record<string, Option>): PolicyDef {
  return {
    effects: effectsDef(contract.effects, `command:${commandId}`),
    options: Object.entries(options).map(([name, opt]) => optionDef(opt, name, name)),
    secrets: secretsOf(contract.env),
  };
}
