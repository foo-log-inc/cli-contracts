import { parse as parseYaml } from "yaml";
import type { NormalizedCommand, NormalizedContext, NormalizedOption } from "../generated/contract-types.js";
import { optionFlags, optionTakesManyValues } from "../option-flags.js";
import { commandIsLlmPowered, commandOptions } from "../program-options.js";
import type { ArgumentSpec, ConstraintSpec, Entry, ExtractSet, ExtractSpec, NodeSpec, OptionSpec, PatternSpec } from "../bc/cli-program.js";
import type { PolicyDefinition as PolicyDef } from "../policy-leaf.js";
import { EXTRACTED_AT } from "../program-runtime.js";
import { buildPolicyDefinitions, buildProgramModel, type ConstraintRegistration } from "./cli-model.js";
import { buildCommandTree, type TreeArgument, type TreeNode, type TreeOption } from "./commander-tree.js";
import { compilePattern, PatternError } from "./pattern.js";

// What the generators of the languages other than TypeScript emit for their
// runtime: the program's command tree (commander-tree.ts), the contract's
// commands as the handlers see them, the policy definitions and the output of
// the built-in extract command. Everything the TypeScript program computes from
// the contract alone is computed here, once, so a runtime only parses the
// invocation and fills in what depends on it.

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

export interface RuntimeSpec {
  executable: string;
  /** The command tree, as the nodes the CliProgram.parseInvocation behavior reads (depth first; the program first). */
  nodes: NodeSpec[];
  /** One item per step of the parse: three for each level of the tree. */
  levels: number[];
  commands: SpecCommand[];
  /** Present when the contract declares effects (the program has `--introspect`). */
  policyDefinitions?: Array<[string, PolicyDef]>;
  /** Present when the program has the built-in extract command. */
  extract?: ExtractSpec;
  /** The contract, as embedded for extract (YAML source and its JSON). */
  contract?: { yaml: string; json: string };
}

// The order commander lists the candidates of "(Did you mean ...?)": it sorts
// the candidates that remain with `String.prototype.localeCompare`, whose order
// `Intl.Collator` gives. The candidates of a command are fixed by the contract,
// so they are sorted here, once; the CliProgram.parseInvocation behavior keeps
// the order of what it is given and only narrows it down.
const collator = new Intl.Collator();

/** An option's candidate is compared without its `--`, as commander compares it once the word's `--` is removed. */
function optionCandidateKey(flag: string): string {
  return flag.startsWith("--") ? flag.slice(2) : flag;
}

function sortSuggestions(node: TreeNode): TreeNode {
  return {
    ...node,
    optionSuggestions: [...node.optionSuggestions].sort((a, b) => collator.compare(optionCandidateKey(a), optionCandidateKey(b))),
    commandSuggestions: [...node.commandSuggestions].sort(collator.compare),
    commands: node.commands.map(sortSuggestions),
  };
}

// The command tree as the input of the CliProgram.parseInvocation behavior: the
// commands in a list, each with its path (the names from the program down,
// joined by a space; "" is the program) and the paths of its subcommands.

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

function optionSpec(opt: TreeOption, path: string): OptionSpec {
  return {
    flags: opt.flags,
    short: opt.short ?? "",
    long: opt.long ?? "",
    key: opt.key,
    kind: opt.kind,
    variadic: opt.variadic,
    version: opt.version,
    hasChoices: opt.choices !== undefined,
    choices: opt.choices ?? [],
    patterns: patternsOf(opt.pattern, `the option '${opt.flags}' of ${commandAt(path)}`),
    mustExist: opt.mustExist,
    integer: opt.integer,
    number: opt.number,
    minimum: opt.minimum ?? "",
    maximum: opt.maximum ?? "",
    exclusiveMinimum: opt.exclusiveMinimum ?? "",
    exclusiveMaximum: opt.exclusiveMaximum ?? "",
    mandatory: opt.mandatory,
  };
}

function argumentSpec(arg: TreeArgument, path: string): ArgumentSpec {
  return {
    name: arg.name,
    required: arg.required,
    variadic: arg.variadic,
    hasChoices: arg.choices !== undefined,
    choices: arg.choices ?? [],
    patterns: patternsOf(arg.pattern, `the argument '${arg.name}' of ${commandAt(path)}`),
    mustExist: arg.mustExist,
    integer: arg.integer,
    number: arg.number,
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
        ? { key: m.key, flags: m.flags, argument: -1n, name: "" }
        : { key: "", flags: "", argument: BigInt(m.index), name: m.name },
    ),
  };
}

function pathOf(parent: string, name: string): string {
  return parent === "" ? name : `${parent} ${name}`;
}

function nodeSpecs(node: TreeNode, path: string): NodeSpec[] {
  const own: NodeSpec = {
    path,
    name: node.name,
    options: node.options.map((opt) => optionSpec(opt, path)),
    initial: node.initialValues.map(([key, value]) => entryOf(key, value)),
    arguments: node.arguments.map((arg) => argumentSpec(arg, path)),
    children: node.commands.map((sub) => ({ name: sub.name, path: pathOf(path, sub.name) })),
    defaultCommand: node.defaultCommand ?? "",
    helpCommand: node.helpCommand ?? "",
    helpShort: node.helpShort ?? "",
    helpLong: node.helpLong ?? "",
    action: node.action?.kind ?? "",
    commandId: node.action?.kind === "command" ? node.action.commandId : "",
    llm: node.action?.kind === "command" ? node.action.llm : false,
    introspect: node.action?.kind === "command" ? node.action.introspect : false,
    help: node.help,
    optionSuggestions: node.optionSuggestions,
    commandSuggestions: node.commandSuggestions,
    digitShortOption: node.digitShortOption,
    constraints: node.constraints.map(constraintSpec),
  };
  return [own, ...node.commands.flatMap((sub) => nodeSpecs(sub, pathOf(path, sub.name)))];
}

function height(node: TreeNode): number {
  return node.commands.reduce((h, sub) => Math.max(h, 1 + height(sub)), 0);
}

/** The nodes and the steps of the parse (one for each of the `height + 1` levels a command can be reached at). */
function treeInput(tree: TreeNode): { nodes: NodeSpec[]; levels: number[] } {
  return { nodes: nodeSpecs(tree, ""), levels: Array.from({ length: height(tree) + 1 }, () => 0) };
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

/** The values of the texts of contract files: those that useContractValues gives, and the last text that contractValue parsed (`parsedText`). */
const contractValues = new Map<string, Record<string, unknown>>();
let parsedText: string | undefined;

/**
 * Gives contractValue the values of the texts of the contract files that a run of generate read (the text of each file, and its one document as
 * ssot-contracts parsed it when it read the file), instead of those of the run before: contractValue does not parse these texts again.
 */
export function useContractValues(values: Iterable<readonly [string, Record<string, unknown>]>): void {
  contractValues.clear();
  parsedText = undefined;
  for (const [text, value] of values) contractValues.set(text, value);
}

/**
 * The value of the text of a contract file as it is written (`contractYaml`, which a generated program embeds for extract): the value that
 * useContractValues gave for the text, else the text parsed, once for the last text. The generators of the program (the extract output and the
 * JSON of the contract, of each language) read the same text more than once in a run. The callers read the value and do not change it.
 */
export function contractValue(contractYaml: string): Record<string, unknown> {
  let value = contractValues.get(contractYaml);
  if (value === undefined) {
    if (parsedText !== undefined) contractValues.delete(parsedText);
    contractValues.set(contractYaml, (value = parseYaml(contractYaml) as Record<string, unknown>));
    parsedText = contractYaml;
  }
  return value;
}

// The extract output, computed as the TypeScript program's extract action
// computes it (typescript.ts generateBuiltinExtractCommand), with EXTRACTED_AT
// for the time.
function buildExtract(ctx: NormalizedContext, contractYaml: string): ExtractSpec {
  const doc = contractValue(contractYaml);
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
    ...treeInput(sortSuggestions(buildCommandTree(model))),
    commands,
    ...(model.hasEffects ? { policyDefinitions: buildPolicyDefinitions(ctx) } : {}),
    ...(model.hasExtract && contractYaml !== undefined ? { extract: buildExtract(ctx, contractYaml) } : {}),
    ...(contractYaml !== undefined
      ? { contract: { yaml: contractYaml, json: JSON.stringify(contractValue(contractYaml), null, 2) } }
      : {}),
  };
}
