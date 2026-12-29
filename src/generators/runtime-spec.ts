import { contractDocument } from "../contract-source.js";
import type { NormalizedCommand, NormalizedContext, NormalizedOption } from "../generated/contract-types.js";
import { camelCase, optionFlags, optionTakesManyValues, splitFlags } from "../option-flags.js";
import { commandIsLlmPowered, commandOptions } from "../program-options.js";
import type { ArgumentSpec, ConstraintSpec, Entry, ExtractSet, ExtractSpec, NodeSpec, OptionSpec, PatternSpec } from "../bc/cli-program.js";
import type { PolicyDefinition as PolicyDef } from "../policy-leaf.js";
import { EXTRACTED_AT } from "../program-runtime.js";
import { PROGRAM_VERSION_OPTION, buildPolicyDefinitions, buildProgramModel, type ConstraintRegistration } from "./cli-model.js";
import type { ArgumentRegistration, OptionRegistration as SharedOption, CommandRegistration } from "../bc/cli-parser.js";
import type { ArgumentRegistration as ArgumentModel, OptionRegistration as OptionModel, ProgramModel } from "./cli-model.js";
import { compilePattern, PatternError } from "./pattern.js";

/** The value a handler receives for an option. */
export type HandlerOptionType = "boolean" | "string" | "strings";

/**
 * The name of the type of the options a command's handler receives, in every
 * language: the language's type name of the command (`DeployApp` for
 * `deploy-app`) followed by `HandlerOptions`. The client's options of the
 * command (`<command>Options`) are another type: the values a caller gives.
 */
export function handlerOptionsName(commandTypeName: string): string {
  return `${commandTypeName}HandlerOptions`;
}

/** An option as a handler receives it. */
export interface HandlerOptionSpec {
  name: string;
  /** The key of its value (`dry-run` → `dryRun`). */
  key: string;
  type: HandlerOptionType;
  /**
   * The handler always receives a value: the program rejects an invocation
   * that leaves out a required option before the handler runs, and gives an
   * option with a default its default. Any other option may be absent.
   */
  present: boolean;
}

export interface SpecCommand {
  id: string;
  fullId: string;
  arguments: Array<{ name: string; required: boolean; variadic: boolean }>;
  /** The command's options as the program passes them to its handler (`opts()`). */
  options: HandlerOptionSpec[];
  llm: boolean;
  exitCodes: number[];
  /** The exits the contract declares, and whether each declares what the command writes to stdout and to stderr. */
  declaredExits: Array<{ code: number; stdout: boolean; stderr: boolean; stderrFormat: string }>;
}

// The output of the built-in extract command, computed from the embedded
// contract, is the input of the CliProgram.extractDocument behavior
// (`ExtractSpec`, src/behaviors/cli-program.ts). EXTRACTED_AT stands where the
// time of the invocation goes. The filtered document is `filterHead +
// commandSets + filterTail`, the JSON.stringify(filtered, null, 2) in pieces:
// `commandSets` is `{}` when no command matches, else `{\n` + each matching set
// joined by `,\n` + `\n  }`; a set is `    "<id>": {\n` + its entries joined by
// `,\n` + `\n    }`, its `commands` entry being `      "commands": {\n` + each
// matching command joined by `,\n` + `\n      }`.

type OptionRegistration = SharedOption & { short: string; long: string; numeric: boolean };
type ArgumentInput = ArgumentRegistration & { numeric: boolean };

export interface RuntimeSpec {
  executable: string;
  registrations: { commands: CommandRegistration[]; options: OptionRegistration[]; args: ArgumentInput[] };
  nodes: NodeSpec[];
  global: NodeSpec;
  commands: SpecCommand[];
  /** Present when the contract declares effects (the program has `--introspect`). */
  policyDefinitions?: Array<[string, PolicyDef]>;
  /** Present when the program has the built-in extract command. */
  extract?: ExtractSpec;
  /** The contract, as embedded for extract (YAML source and its JSON). */
  contract?: { yaml: string; json: string };
}

function entryOf(key: string, value: string | boolean | string[]): Entry {
  return {
    key,
    kind: typeof value === "boolean" ? "bool" : typeof value === "string" ? "string" : "strings",
    bool: typeof value === "boolean" ? value : false,
    text: typeof value === "string" ? value : "",
    strings: Array.isArray(value) ? value : [],
  };
}

/** The command at a path of the tree, as an error names it. */
function commandAt(path: string): string {
  return path === "" ? "the program" : `the command '${path}'`;
}

/** The automaton of a pattern (none when there is no pattern); `of` names what declares it, for the error of one that cannot be compiled. */
function patternsOf(pattern: string | undefined, of: string): PatternSpec[] {
  if (pattern === undefined) return [];
  try {
    return [compilePattern(pattern)];
  } catch (error) {
    if (!(error instanceof PatternError)) throw error;
    throw new Error(`Cannot generate the program: the pattern ${JSON.stringify(pattern)} of ${of} is not supported (${error.message})`);
  }
}

function optionSpec(opt: OptionModel, key: string, path: string): OptionSpec {
  return {
    flags: opt.flags,
    key,
    hasChoices: opt.choices !== undefined,
    choices: opt.choices ?? [],
    patterns: patternsOf(opt.pattern, `the option '${opt.flags}' of ${commandAt(path)}`),
    mustExist: opt.mustExist ?? false,
    integer: opt.integer ?? false,
    number: opt.number ?? false,
    minimum: opt.minimum ?? "",
    maximum: opt.maximum ?? "",
    exclusiveMinimum: opt.exclusiveMinimum ?? "",
    exclusiveMaximum: opt.exclusiveMaximum ?? "",
    mandatory: opt.mandatory ?? false,
  };
}

function argumentSpec(arg: ArgumentModel, path: string): ArgumentSpec {
  return {
    name: arg.name,
    required: arg.required,
    variadic: arg.variadic,
    hasChoices: arg.choices !== undefined,
    choices: arg.choices ?? [],
    patterns: patternsOf(arg.pattern, `the argument '${arg.name}' of ${commandAt(path)}`),
    mustExist: arg.mustExist ?? false,
    integer: arg.integer ?? false,
    number: arg.number ?? false,
    minimum: arg.minimum ?? "",
    maximum: arg.maximum ?? "",
    exclusiveMinimum: arg.exclusiveMinimum ?? "",
    exclusiveMaximum: arg.exclusiveMaximum ?? "",
  };
}

function constraintSpec(c: ConstraintRegistration): ConstraintSpec {
  return {
    kind: c.kind,
    members: c.members.map((m) =>
      m.kind === "option"
        ? { key: m.key, flags: m.flags, argument: -1, name: "" }
        : { key: "", flags: "", argument: m.index, name: m.name },
    ),
  };
}

function emptyNode(name: string): NodeSpec {
  return { name, action: "", commandId: "", llm: false, introspect: false, initial: [], options: [], arguments: [], constraints: [] };
}

/** The options of a node the invocation may give once. The parsers collect their values, as a repeatable option's, so that a second one is seen. */
function givenOnce(node: NodeSpec): ConstraintSpec["members"] {
  let once = node.constraints.find((c) => c.kind === "givenOnce");
  if (!once) node.constraints.push((once = { kind: "givenOnce", members: [] }));
  return once.members;
}

/** buildProgramModel の順を保ち、同一 path のグループとその action を同じ節にまとめる。 */
function registrations(model: ProgramModel): Pick<RuntimeSpec, "nodes" | "global" | "registrations"> {
  const commands: CommandRegistration[] = [];
  const options: OptionRegistration[] = [];
  const args: ArgumentInput[] = [];
  const global = emptyNode(model.executable);
  const nodes: NodeSpec[] = [];
  const byPath = new Map<string, number>();
  function add(path: string[], name: string, description: string): number {
    const key = path.join("\0");
    const found = byPath.get(key);
    if (found !== undefined) return found;
    const node = commands.length;
    const parent = path.length ? byPath.get(path.slice(0, -1).join("\0"))! : -1;
    if (parent >= 0) commands[parent]!.hasChildren = true;
    byPath.set(key, node);
    nodes.push(emptyNode(name));
    commands.push({ node, parent, name, path, description, action: "", commandId: "", hasChildren: false, longHelp: false });
    return node;
  }
  function option(node: number, reg: OptionModel, target: NodeSpec): void {
    const { short, long, takesValue } = splitFlags(reg.flags);
    const negate = long.startsWith("--no-");
    const key = reg.kind === "declared" ? reg.key : camelCase(long.slice(negate ? "--no-".length : "--".length));
    const kind = takesValue ? "value" : reg.kind !== "declared" && negate ? "negate" : "flag";
    const description = reg.description ?? "";
    const once = model.rejectsRepeated && kind === "value" && reg.repeatable !== true;
    const suffix = reg.defaultValue === undefined ? "" : " (default: " + JSON.stringify(reg.defaultValue) + ")";
    options.push({ node, global: target === global, shadowedAt: -1, key, flags: reg.flags, short, long,
      kind, numeric: !!(reg.integer || reg.number), repeatable: reg.repeatable === true || once, description: description + suffix });
    if (once) givenOnce(target).push({ key, flags: reg.flags, argument: -1, name: "" });
    if (reg.defaultValue !== undefined) target.initial.push(entryOf(key, reg.defaultValue));
    if (reg.mandatory || reg.mustExist || reg.choices || reg.pattern !== undefined || reg.integer || reg.number) {
      target.options.push(optionSpec(reg, key, commands[node]!.path.join(" ")));
    }
  }
  add([], model.executable, model.description);
  const short = "-" + PROGRAM_VERSION_OPTION.alias;
  const long = PROGRAM_VERSION_OPTION.long;
  options.push({node: 0, global: true, shadowedAt: -1, key: "version", flags: short + ", " + long, short, long,
    kind: "version", numeric: false, repeatable: false, description: "output the version number"});
  for (const reg of model.globalOptions) option(0, reg, global);
  const globals = options.slice();
  const globalHelp = globals.some(o => o.short === "-h");
  for (const step of model.steps) {
    const path = step.kind === "extract" ? [step.name] : step.path;
    const node = add(path, path.at(-1) ?? model.executable, step.description ?? "");
    if (step.kind === "group") continue;
    const command = commands[node]!;
    const spec = nodes[node]!;
    if (path.length) command.description = step.description ?? "";
    command.action = spec.action = step.kind;
    command.commandId = spec.commandId = step.kind === "command" ? step.action.command.id : "";
    spec.name = step.name;
    spec.llm = step.kind === "command" && step.action.llm;
    spec.introspect = step.kind === "command" && step.action.introspect;
    spec.constraints = step.constraints.map(constraintSpec);
    const first = options.length;
    for (const reg of step.options) option(node, reg, spec);
    // 宣言したコマンドとの重複は assertProgramOptions が扱う。組み込みだけは子の綴りを優先する。
    if (step.kind === "extract") {
      const local = new Set(options.slice(first).flatMap(o => [o.short, o.long]).filter(Boolean));
      const keys = new Set(globals.filter(o => local.has(o.short) || local.has(o.long)).map(o => o.key));
      for (const o of globals) if (keys.has(o.key)) o.shadowedAt = node;
    }
    for (const arg of step.arguments) {
      args.push({node, numeric: !!(arg.integer || arg.number), name: arg.name, description: arg.description, required: arg.required, variadic: arg.variadic});
      spec.arguments.push(argumentSpec(arg, path.join(" ")));
    }
  }
  if (globalHelp) {
    for (const c of commands) c.longHelp = true;
  } else {
    for (const o of options) if (o.short === "-h") commands[o.node]!.longHelp = true;
  }
  return { registrations: {commands, options, args}, nodes, global };
}

/** The contract's commands, one per id (a later command of the same id replaces an earlier one, as in TypeScript). */
export function uniqueCommands(spec: RuntimeSpec): SpecCommand[] {
  return [...new Map(spec.commands.map((cmd) => [cmd.id, cmd])).values()];
}

/** The value a handler receives for an option: a boolean, the string as given, or the strings of a repeatable option. */
function handlerOptionType(opt: import("../generated/contract-types.js").Option): HandlerOptionType {
  return opt.schema?.type === "boolean" ? "boolean" : optionTakesManyValues(opt) ? "strings" : "string";
}

/** An option as a handler receives it (the options of a command, and the global options of the command set). */
export function handlerOptionSpec(opt: NormalizedOption): HandlerOptionSpec {
  return {
    name: opt.name,
    key: optionFlags(opt).key,
    type: handlerOptionType(opt),
    present: opt.required === true || opt.schema?.default !== undefined,
  };
}

function specCommand(ctx: NormalizedContext, cmd: NormalizedCommand): SpecCommand {
  return {
    id: cmd.id,
    fullId: cmd.full_id,
    arguments: cmd.arguments.map((arg) => ({
      name: arg.name,
      required: arg.required === true,
      variadic: arg.variadic === true,
    })),
    options: commandOptions(ctx, cmd).map(handlerOptionSpec),
    llm: commandIsLlmPowered(cmd),
    exitCodes: cmd.exits.map((e) => e.exit_code),
    declaredExits: cmd.exits.map((e) => ({ code: e.exit_code, stdout: e.stdout !== undefined, stderr: e.stderr !== undefined, stderrFormat: e.stderr?.format ?? "" })),
  };
}

/** `JSON.stringify(value, null, 2)` written at a nesting depth. */
function jsonAt(value: unknown, depth: number): string {
  return JSON.stringify(value, null, 2).replace(/\n/g, `\n${"  ".repeat(depth)}`);
}

/** An object entry at a depth: indent, key and value. */
function entryAt(key: string, value: unknown, depth: number): string {
  return `${"  ".repeat(depth)}${JSON.stringify(key)}: ${jsonAt(value, depth)}`;
}

// The extract output, computed as the TypeScript program's extract action
// computes it (typescript.ts generateBuiltinExtractCommand), with EXTRACTED_AT
// for the time.
function buildExtract(ctx: NormalizedContext, contractYaml: string): ExtractSpec {
  const doc = contractDocument(contractYaml);
  const executable = ctx.command_sets[0].executable;
  const allFullIds = ctx.command_sets.flatMap((cs) => cs.commands.map((c) => c.full_id));
  const specVersion = doc.cli_contracts ?? "0.1.0";

  const yamlHead = [`# ${executable} extract`, "# source: embedded", "# type: cli-contracts/command-extract"];
  const yamlMeta = [
    "---",
    "source: embedded",
    "type: cli-contracts/command-extract",
    "extractedAt: " + EXTRACTED_AT,
    "spec_version: " + String(specVersion),
    "commands:",
    ...allFullIds.map((id) => "  - " + id),
  ];
  const yamlBody = ["---", contractYaml];

  const withMeta: Record<string, unknown> = {
    _meta: {
      source: "embedded",
      type: "cli-contracts/extract",
      extractedAt: EXTRACTED_AT,
      specVersion,
      commands: allFullIds,
    },
  };
  Object.assign(withMeta, doc);
  const withoutMeta: Record<string, unknown> = {};
  Object.assign(withoutMeta, doc);

  // The filtered document: its top-level entries, with the command sets in between.
  const headEntries: string[] = [];
  if (doc.cli_contracts !== undefined) headEntries.push(entryAt("cli_contracts", doc.cli_contracts, 1));
  if (doc.info !== undefined) headEntries.push(entryAt("info", doc.info, 1));
  const sets: ExtractSet[] = [];
  for (const [setId, cs] of Object.entries((doc.command_sets ?? {}) as Record<string, unknown>)) {
    const set = cs as Record<string, unknown>;
    const cmds = set.commands as Record<string, unknown> | undefined;
    if (!cmds) continue;
    const before: string[] = [];
    const after: string[] = [];
    let seenCommands = false;
    for (const [key, value] of Object.entries(set)) {
      if (key === "commands") {
        seenCommands = true;
        continue;
      }
      if (value === undefined) continue;
      (seenCommands ? after : before).push(entryAt(key, value, 3));
    }
    sets.push({
      id: setId,
      key: `    ${JSON.stringify(setId)}: `,
      before,
      after,
      commands: Object.entries(cmds).map(([cmdId, def]) => ({ id: cmdId, text: entryAt(cmdId, def, 4) })),
    });
  }

  return {
    yamlWithMeta: [...yamlHead, ...yamlMeta, ...yamlBody].join("\n") + "\n",
    yamlWithoutMeta: [...yamlHead, ...yamlBody].join("\n") + "\n",
    jsonWithMeta: JSON.stringify(withMeta, null, 2) + "\n",
    jsonWithoutMeta: JSON.stringify(withoutMeta, null, 2) + "\n",
    filterHead: "{\n" + [...headEntries, '  "command_sets": '].join(",\n"),
    filterTail: (doc.components ? ",\n" + entryAt("components", doc.components, 1) : "") + "\n}\n",
    sets,
  };
}

/**
 * The runtime spec of the program a contract generates. With `contractYaml`,
 * the program embeds the contract and gets the built-in extract command unless
 * the contract declares one.
 */
export function buildRuntimeSpec(ctx: NormalizedContext, contractYaml?: string): RuntimeSpec {
  const model = buildProgramModel(ctx, contractYaml !== undefined);
  const commands = ctx.command_sets.flatMap((cs) => cs.commands.map((cmd) => specCommand(ctx, cmd)));
  return {
    executable: model.executable,
    ...registrations(model),
    commands,
    ...(model.hasEffects ? { policyDefinitions: buildPolicyDefinitions(ctx) } : {}),
    ...(model.hasExtract && contractYaml !== undefined ? { extract: buildExtract(ctx, contractYaml) } : {}),
    ...(contractYaml !== undefined
      ? { contract: { yaml: contractYaml, json: JSON.stringify(contractDocument(contractYaml), null, 2) } }
      : {}),
  };
}
