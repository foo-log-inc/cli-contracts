import { isDeepStrictEqual } from "node:util";
import type { Argument, Constraints, Group, JsonSchema, NormalizedCommand, NormalizedContext, NormalizedOption } from "../generated/contract-types.js";
import type { PolicyDefinition as PolicyDef } from "../policy-leaf.js";
import { policyDef } from "../policy-definition.js";
import { optionFlags, optionTakesManyValues } from "../option-flags.js";
import { requiredOneOfGroups } from "../constraints.js";
import {
  BUILTIN_EXTRACT_ARGUMENT,
  BUILTIN_EXTRACT_COMMAND,
  commandIsLlmPowered,
  commandOptions,
  contextHasEffects,
  hasBuiltinExtract,
  registeredGlobalOptions,
} from "../program-options.js";

// 全言語が同じ順序で、親から子へ登録する。

/** What the program checks of each value of an option or an argument before its command runs. */
export interface ValueRules {
  /** The values the contract allows (its schema's enum). */
  choices?: string[];
  /** Its schema's pattern. */
  pattern?: string;
  /** A value the invocation gives names a file that must exist (its file contract's `exists`). */
  mustExist?: boolean;
  /** Its schema's type is `integer`: a value is an integer in decimal (`-?[0-9]+`). */
  integer?: boolean;
  /** Its schema's type is `number`: a value is a number as JSON writes one (`-?[0-9]+(\.[0-9]+)?([eE][+-]?[0-9]+)?`). */
  number?: boolean;
  /**
   * For an integer or a number, the lowest and the highest value its schema
   * allows (`minimum`, `maximum`; for an integer, the integers on the inner side
   * of them), and the values it allows only above and below
   * (`exclusiveMinimum`, `exclusiveMaximum`), in decimal.
   */
  minimum?: string;
  maximum?: string;
  exclusiveMinimum?: string;
  exclusiveMaximum?: string;
  /** An option the invocation must give (the contract's `required`); one with a default always has a value. */
  mandatory?: boolean;
}

/** An option as the program registers it. */
export type OptionRegistration =
  | ({
      /** `.option(flags, description, default)`; the `--no-<name>` of a default-true boolean has no description. */
      kind: "option";
      flags: string;
      description?: string;
      defaultValue?: string | boolean | string[];
      /** A value option the contract declares `repeatable`: each time it is given it takes one value, and its values are collected into an array. */
      repeatable?: boolean;
    } & ValueRules)
  | ({
      /** An option declared under a `no-` name, which keeps that name as its key. */
      kind: "declared";
      flags: string;
      description: string;
      key: string;
      defaultValue?: string | boolean | string[];
      repeatable?: boolean;
    } & ValueRules);

export interface ArgumentRegistration extends ValueRules {
  name: string;
  required: boolean;
  variadic: boolean;
  description: string;
}

/** A name a constraint of a command lists, resolved: an option (the key of its value and its flags) or an argument (its position). */
export type ConstraintMemberRegistration =
  | { kind: "option"; key: string; flags: string }
  | { kind: "argument"; index: number; name: string };

/** A constraint of a command (`constraints` of the contract), its names resolved. */
export interface ConstraintRegistration {
  kind: "mutuallyExclusive" | "requiredOneOf" | "requiredTogether";
  members: ConstraintMemberRegistration[];
}

/** A parent command that exists because commands are nested under it. */
export interface GroupStep {
  kind: "group";
  /** The group's path from the program. */
  path: string[];
  description?: string;
}

export interface CommandAction {
  command: NormalizedCommand;
  /** The command takes `--adapter`: with `--show-prompt` it outputs the prompt its handler returns. */
  llm: boolean;
  /** The program has `--introspect`: given, the command outputs its derived policy instead of running. */
  introspect: boolean;
}

/** A contract command. */
export interface CommandStep {
  kind: "command";
  path: string[];
  name: string;
  description: string;
  arguments: ArgumentRegistration[];
  options: OptionRegistration[];
  /** The command's constraints, in the order they are checked. */
  constraints: ConstraintRegistration[];
  action: CommandAction;
}

/** The built-in extract command. */
export interface ExtractStep {
  kind: "extract";
  name: string;
  description: string;
  arguments: ArgumentRegistration[];
  options: OptionRegistration[];
  /** Its constraints: a command ID or `--all` is required. */
  constraints: ConstraintRegistration[];
}

export type ProgramStep = GroupStep | CommandStep | ExtractStep;

export interface ProgramModel {
  executable: string;
  description: string;
  /** Global options, in registration order, without the version and help options the program adds. */
  globalOptions: OptionRegistration[];
  steps: ProgramStep[];
  hasEffects: boolean;
  /** The program has the built-in extract command (the last step). */
  hasExtract: boolean;
  /** The program rejects an invocation that gives an option that takes one value more than once. */
  rejectsRepeated: boolean;
}

/**
 * The definition of each command's policy (the input of the CliProgram
 * derivePolicy and introspect behaviors), keyed by command id. An invocation's
 * options are its command set's global options and the command's own; the
 * policy derives from every one given.
 */
export function buildPolicyDefinitions(ctx: NormalizedContext): Array<[string, PolicyDef]> {
  return ctx.command_sets.flatMap((cs) =>
    cs.commands.map((cmd): [string, PolicyDef] => [
      cmd.id,
      policyDef(cmd.id, { effects: cmd.effects, options: cmd.all_options, arguments: cmd.arguments, env: cs.env }),
    ]),
  );
}

function prefixKey(segments: string[]): string {
  return segments.join("\0");
}

/**
 * The registrations of an option. A boolean whose default is true also
 * registers its `--no-<name>` form, so the value false can be given; the default
 * is that of the positive form.
 */
export function optionRegistrations(opt: NormalizedOption): OptionRegistration[] {
  const { flags, negated, key, noPrefixed } = optionFlags(opt);
  const description = opt.description ?? "";
  const def = opt.schema?.default;
  // 明示値のある反復 option に既定値を混ぜない。
  const many = optionTakesManyValues(opt);
  const defaultValue =
    def === undefined
      ? undefined
      : typeof def === "boolean"
        ? def
        : many
          ? (Array.isArray(def) ? def : [def]).map(String)
          : String(def);
  // What the program checks of the values of a value option, and of every option it requires.
  const rules: ValueRules = {
    ...(opt.schema?.type !== "boolean" ? valueRules(opt, many) : {}),
    ...(opt.required === true ? { mandatory: true } : {}),
  };
  const repeatable = many ? { repeatable: true } : {};
  const registration: OptionRegistration = noPrefixed
    ? { kind: "declared", flags, description, key, defaultValue, ...repeatable, ...rules }
    : { kind: "option", flags, description, defaultValue, ...repeatable, ...rules };
  return negated === undefined ? [registration] : [registration, { kind: "option", flags: negated }];
}

/**
 * What the program checks of each value of an option or an argument: its
 * schema's enum and pattern, and for an integer or a number its minimum,
 * maximum, exclusiveMinimum and exclusiveMaximum (those of the schema's items
 * first, for one that takes many values), and its file contract's `exists`.
 */
function valueRules(decl: Pick<Argument, "schema" | "file">, many: boolean): ValueRules {
  const declaredItems = decl.schema?.items;
  const items = many && typeof declaredItems === "object" && declaredItems !== null ? (declaredItems as JsonSchema) : undefined;
  const allowed = items?.enum ?? decl.schema?.enum;
  const pattern = items?.pattern ?? decl.schema?.pattern;
  const value = items ?? decl.schema;
  const integer = value?.type === "integer";
  const number = value?.type === "number";
  // An integer's minimum and maximum are the integers on their inner side; any other bound is the number declared.
  const bound = (b: unknown, round?: (n: number) => number): string | undefined =>
    typeof b !== "number" || !(integer || number) ? undefined : integer && round ? integerBound(b, round) : decimalBound(b);
  const minimum = bound(value?.minimum, Math.ceil);
  const maximum = bound(value?.maximum, Math.floor);
  const exclusiveMinimum = bound(value?.exclusiveMinimum);
  const exclusiveMaximum = bound(value?.exclusiveMaximum);
  return {
    ...(Array.isArray(allowed) ? { choices: allowed.map(String) } : {}),
    ...(typeof pattern === "string" ? { pattern } : {}),
    ...(decl.file?.exists === true ? { mustExist: true } : {}),
    ...(integer ? { integer: true } : {}),
    ...(number ? { number: true } : {}),
    ...(minimum !== undefined ? { minimum } : {}),
    ...(maximum !== undefined ? { maximum } : {}),
    ...(exclusiveMinimum !== undefined ? { exclusiveMinimum } : {}),
    ...(exclusiveMaximum !== undefined ? { exclusiveMaximum } : {}),
  };
}

/**
 * A bound of an integer's schema as the integer the values are compared with
 * (`round`: `Math.ceil` for a minimum, `Math.floor` for a maximum), in decimal.
 */
function integerBound(bound: number, round: (n: number) => number): string {
  if (!Number.isFinite(bound)) throw new Error(`The bound ${bound} of an integer's schema is not a finite number`);
  return BigInt(round(bound)).toString();
}

/**
 * A bound of a schema as the number it is, in decimal without an exponent
 * (`1e-7` is `0.0000001`, `1e21` is `1000000000000000000000`): the digits of
 * the shortest form of the number (`String`), its point moved by its exponent.
 */
function decimalBound(bound: number): string {
  if (!Number.isFinite(bound)) throw new Error(`The bound ${bound} of a schema is not a finite number`);
  const [mantissa = "", exponent] = String(bound).split("e");
  if (exponent === undefined) return mantissa;
  const sign = mantissa.startsWith("-") ? "-" : "";
  const [whole = "", fraction = ""] = mantissa.slice(sign.length).split(".");
  const digits = whole + fraction;
  const point = whole.length + Number(exponent);
  return (
    sign +
    (point <= 0
      ? "0." + "0".repeat(-point) + digits
      : point >= digits.length
        ? digits + "0".repeat(point - digits.length)
        : digits.slice(0, point) + "." + digits.slice(point))
  );
}

function argumentRegistrations(cmd: NormalizedCommand): ArgumentRegistration[] {
  return cmd.arguments.map((arg) => ({
    name: arg.name,
    required: arg.required === true,
    variadic: arg.variadic === true,
    description: arg.description ?? "",
    ...valueRules(arg, arg.variadic === true),
  }));
}

/**
 * A command's constraints with their names resolved, as the program checks
 * them: the mutuallyExclusive groups, then the requiredOneOf groups, then the
 * requiredTogether groups. A name is one of `options` (those of the command
 * and the global options of its command set; by name or alias), else one of
 * the command's `args` (foo.log.contracts.cli.document's constraint-unknown-reference rejects any
 * other).
 */
function constraintRegistrations(
  id: string,
  c: Constraints,
  options: NormalizedOption[],
  args: Pick<Argument, "name">[],
): ConstraintRegistration[] {
  const resolve = (name: string): ConstraintMemberRegistration => {
    const opt = options.find((o) => o.name === name || (o.aliases ?? []).includes(name));
    if (opt) {
      const { key, flags } = optionFlags(opt);
      return { kind: "option", key, flags };
    }
    const index = args.findIndex((a) => a.name === name);
    if (index < 0) throw new Error(`Command ${id}: its constraints name "${name}", which is neither an option nor an argument of the command`);
    return { kind: "argument", index, name };
  };
  return [
    ...(c.mutuallyExclusive ?? []).map((group): ConstraintRegistration => ({ kind: "mutuallyExclusive", members: group.map(resolve) })),
    ...requiredOneOfGroups(c).map((group): ConstraintRegistration => ({ kind: "requiredOneOf", members: group.map(resolve) })),
    ...(c.requiredTogether ?? []).map((group): ConstraintRegistration => ({ kind: "requiredTogether", members: group.map(resolve) })),
  ];
}

/** The option the program prints its version with (`-V, --version`). */
export const PROGRAM_VERSION_OPTION = { alias: "V", long: "--version" } as const;

/**
 * Throws when the contract declares an option the program cannot register as
 * declared: an option of a command that uses the flags of the program's
 * version or of a global option the program registers (those of the first
 * command set, and --introspect in a contract with effects), a global option
 * of a later command set that the first command set (whose global options are
 * the program's) does not declare the same way, or an option with more than
 * one alias (the program registers one).
 */
function assertProgramOptions(ctx: NormalizedContext): void {
  const fail = (message: string): never => {
    throw new Error(`Cannot generate the program: ${message}`);
  };
  const oneAlias = (opt: NormalizedOption, where: string): void => {
    const aliases = opt.aliases ?? [];
    if (aliases.length > 1) {
      fail(`${where} has ${aliases.length} aliases (${aliases.map((a) => `-${a}`).join(", ")}), and the program registers one: keep one alias`);
    }
  };
  // The program's version, and the global options it registers (those of the first command set, and --introspect).
  const programOptions = [
    { use: "to print its version", aliases: [PROGRAM_VERSION_OPTION.alias], spellings: [PROGRAM_VERSION_OPTION.long] },
    ...registeredGlobalOptions(ctx).map((g) => ({ use: `as the global option "${g.name}"`, aliases: g.aliases ?? [], spellings: g.spellings })),
  ];
  const [first, ...later] = ctx.command_sets;
  for (const cs of ctx.command_sets) {
    for (const opt of cs.global_options) oneAlias(opt, `the global option "${opt.name}" of the command set "${cs.id}"`);
    for (const cmd of cs.commands) {
      for (const opt of cmd.options) {
        const where = `the option "${opt.name}" of the command "${cmd.full_id}"`;
        for (const own of programOptions) {
          const used = [
            ...(opt.aliases ?? []).filter((a) => own.aliases.includes(a)).map((a) => `-${a}`),
            ...opt.spellings.filter((s) => own.spellings.includes(s)),
          ];
          if (used.length > 0) fail(`${where} uses ${used.join(", ")}, which the program uses ${own.use}: rename the option, or change its alias`);
        }
        oneAlias(opt, where);
      }
    }
  }
  // The description of an option does not change how the program reads it.
  const parsed = ({ description: _description, ...opt }: NormalizedOption): Omit<NormalizedOption, "description"> => opt;
  for (const cs of later) {
    for (const opt of cs.global_options) {
      if (!first!.global_options.some((g) => isDeepStrictEqual(parsed(g), parsed(opt)))) {
        fail(
          `the global option "${opt.name}" of the command set "${cs.id}" is not declared the same way (apart from its description) among the global options of the first command set "${first!.id}", ` +
            `which are the program's global options: declare it the same way there, or declare it as an option of the commands of "${cs.id}"`,
        );
      }
    }
  }
}

/** What the built-in extract command takes as an ID: that of a command, with or without its command set, and its parts before a `.`. */
function extractIds(ctx: NormalizedContext): string[] {
  return [...new Set(ctx.command_sets.flatMap((cs) => cs.commands.flatMap((c) => {
    const parts = c.id.split(".");
    return [...parts.map((_, i) => parts.slice(0, i + 1).join(".")), c.full_id];
  })))];
}

/**
 * The program generated from a contract. With `withExtract`, the program gets
 * the built-in extract command unless the contract declares one.
 */
export function buildProgramModel(ctx: NormalizedContext, withExtract: boolean): ProgramModel {
  const hasEffects = contextHasEffects(ctx);
  assertProgramOptions(ctx);
  const hasExtract = withExtract && hasBuiltinExtract(ctx);
  // The program takes its name and global options from the first command set.
  const primaryCs = ctx.command_sets[0];

  const globalOptions = registeredGlobalOptions(ctx).flatMap(optionRegistrations);

  const createdPrefixes = new Set<string>();


  const steps: ProgramStep[] = [];

  // Registers the groups a path is nested under, each once.
  const ensureAncestors = (path: string[], groups: Record<string, Group>): void => {
    for (let depth = 1; depth < path.length; depth++) {
      const prefix = path.slice(0, depth);
      const key = prefixKey(prefix);
      if (createdPrefixes.has(key)) continue;
      // A groups entry keyed by the prefix's dotted path describes the group.
      const group = groups[prefix.join(".")];
      steps.push({ kind: "group", path: prefix, description: group?.description ?? group?.summary });
      createdPrefixes.add(key);
    }
  };

  for (const cs of ctx.command_sets) {
    for (const cmd of cs.commands) {
      const path = cmd.path;
      if (path.length > 1) ensureAncestors(path, cs.groups);
      const nameSegments = path.length === 0 ? cmd.id.split(".") : path;
      const name = nameSegments[nameSegments.length - 1];
      if (name === undefined || name === "") {
        throw new Error(`Command ${cmd.id} has no name to register`);
      }
      createdPrefixes.add(prefixKey(path));
      steps.push({
        kind: "command",
        path,
        name,
        description: cmd.summary,
        arguments: argumentRegistrations(cmd),
        options: commandOptions(ctx, cmd).flatMap(optionRegistrations),
        constraints: constraintRegistrations(cmd.id, cmd.constraints ?? {}, [...cmd.options, ...cs.global_options], cmd.arguments),
        action: { command: cmd, llm: commandIsLlmPowered(cmd), introspect: hasEffects },
      });
    }
  }

  if (hasExtract) {
    const extractArguments: ArgumentRegistration[] = [
      {
        name: BUILTIN_EXTRACT_ARGUMENT, required: false, variadic: true, description: "Command IDs to extract. Use dot notation.",
        choices: extractIds(ctx),
      },
    ];
    steps.push({
      kind: "extract",
      name: BUILTIN_EXTRACT_COMMAND,
      description: "Extract contract specification for this CLI tool.",
      arguments: extractArguments,
      options: ctx.builtin_options.extract.flatMap(optionRegistrations),
      // The command extracts the commands given, or all of them with --all.
      constraints: constraintRegistrations(
        BUILTIN_EXTRACT_COMMAND,
        { requiredOneOf: ["commands", "all"] },
        ctx.builtin_options.extract,
        extractArguments,
      ),
    });
  }

  return {
    executable: primaryCs.executable,
    description: primaryCs.summary ?? ctx.info.description ?? "",
    globalOptions,
    steps,
    hasEffects,
    hasExtract,
    rejectsRepeated: ctx.program.repeated_options === "reject",
  };
}
