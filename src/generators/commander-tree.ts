import { Argument, Command, Help, Option } from "commander";
import {
  HELP_WIDTH,
  PROGRAM_VERSION_OPTION,
  type ArgumentRegistration,
  type CommandStep,
  type ConstraintRegistration,
  type OptionRegistration,
  type ProgramModel,
  type ValueRules,
} from "./cli-model.js";

// The command tree of the program a contract generates, as commander builds
// it. The program's registrations (cli-model.ts) are replayed on commander and
// the tree commander holds is read back: its commands, options, initial option
// values and the help it writes. runtime-spec.ts turns it into the input of
// the CliProgram.parseInvocation behavior (src/behaviors/cli-program.ts), which
// parses an invocation by commander's rules in every language.

/** What the program checks of the values of an option or an argument (cli-model.ts ValueRules, read back). */
export interface TreeValueRules {
  /** The values the contract allows (its schema's enum); one outside them is an invalid argument. */
  choices?: string[];
  /** The pattern of its schema; a value that does not match it is an invalid argument. */
  pattern?: string;
  /** A value the invocation gives names a file that must exist. */
  mustExist: boolean;
  /** A value is an integer in decimal (`integer`) or a number as JSON writes one (`number`), from `minimum` to `maximum`, above `exclusiveMinimum` and below `exclusiveMaximum` (each when the schema declares it). */
  integer: boolean;
  number: boolean;
  minimum?: string;
  maximum?: string;
  exclusiveMinimum?: string;
  exclusiveMaximum?: string;
}

export interface TreeOption extends TreeValueRules {
  flags: string;
  short?: string;
  long?: string;
  /** The name commander keys the option's events by (`--dry-run` is `dry-run`). */
  name: string;
  /** The key its value is kept under (`dry-run` is `dryRun`; `--no-color` is `color`). */
  key: string;
  /** `flag`: sets true. `negate`: sets false. `value`: takes the next argument. */
  kind: "flag" | "negate" | "value";
  /** A value option given once per value (the contract's `repeatable`): its values are collected into an array. */
  repeatable: boolean;
  /** The program's `-V, --version`. */
  version: boolean;
  /** The invocation must give the option (the contract's `required`); a default gives it. */
  mandatory: boolean;
}

/** An argument of a command, and what the program checks of its values (as an option's). */
export interface TreeArgument extends TreeValueRules {
  name: string;
  required: boolean;
  variadic: boolean;
}

export type TreeAction =
  | { kind: "command"; commandId: string; llm: boolean; introspect: boolean }
  | { kind: "extract" };

export interface TreeNode {
  name: string;
  options: TreeOption[];
  /** Option values before parsing (the defaults), in the order commander holds them. */
  initialValues: Array<[string, string | boolean | string[]]>;
  arguments: TreeArgument[];
  /** The constraints the contract declares for the command, or those of the built-in extract command (none for a group). */
  constraints: ConstraintRegistration[];
  commands: TreeNode[];
  hidden: boolean;
  defaultCommand?: string;
  /** The implicit help command's name, when the command has one. */
  helpCommand?: string;
  helpShort?: string;
  helpLong?: string;
  action?: TreeAction;
  /** The help commander writes for the command (ends with a newline). */
  help: string;
  /** The long flags commander suggests from when an option is unknown. */
  optionSuggestions: string[];
  /** The command names commander suggests from when a command is unknown. */
  commandSuggestions: string[];
  /** An option of the command or an ancestor has a digit as its short flag (a negative number is then an option). */
  digitShortOption: boolean;
}

// commander reads a `--no-<x>` flag as negating `--<x>`. An option the
// contract declares under a `no-` name keeps that name: its flag sets it.
class DeclaredNameOption extends Option {
  readonly key: string;

  constructor(flags: string, description: string, key: string) {
    super(flags, description);
    this.key = key;
    this.negate = false;
  }

  override attributeName(): string {
    return this.key;
  }
}

// What the program checks of the values of an option or an argument, by the
// commander option or argument that holds them. commander's own `choices`
// would change the help the tree carries.
const rulesOf = new WeakMap<Option | Argument, ValueRules>();

/** The rules read back: what a tree option or argument carries. */
function readRules(holder: Option | Argument): TreeValueRules {
  const rules = rulesOf.get(holder) ?? {};
  return {
    ...(rules.choices !== undefined ? { choices: rules.choices } : {}),
    ...(rules.pattern !== undefined ? { pattern: rules.pattern } : {}),
    mustExist: rules.mustExist === true,
    integer: rules.integer === true,
    number: rules.number === true,
    ...(rules.minimum !== undefined ? { minimum: rules.minimum } : {}),
    ...(rules.maximum !== undefined ? { maximum: rules.maximum } : {}),
    ...(rules.exclusiveMinimum !== undefined ? { exclusiveMinimum: rules.exclusiveMinimum } : {}),
    ...(rules.exclusiveMaximum !== undefined ? { exclusiveMaximum: rules.exclusiveMaximum } : {}),
  };
}

// The options the contract declares repeatable. commander registers each with
// one value (`--tag <tag>`); the parse collects the values given into an array.
const repeatableOptions = new WeakSet<Option>();

// The constraints of a contract command or of the built-in extract command, by the commander command that runs it.
const constraintsOf = new WeakMap<Command, ConstraintRegistration[]>();

function addOption(cmd: Command, reg: OptionRegistration): void {
  addRegistration(cmd, reg);
  const opt = cmd.options[cmd.options.length - 1]!;
  rulesOf.set(opt, reg);
  if (reg.repeatable === true) repeatableOptions.add(opt);
}

function addRegistration(cmd: Command, reg: OptionRegistration): void {
  if (reg.kind === "declared") {
    const opt = new DeclaredNameOption(reg.flags, reg.description, reg.key);
    if (reg.defaultValue !== undefined) opt.default(reg.defaultValue);
    cmd.addOption(opt);
  } else if (reg.description === undefined) {
    cmd.option(reg.flags);
  } else if (reg.defaultValue === undefined) {
    cmd.option(reg.flags, reg.description);
  } else {
    cmd.option(reg.flags, reg.description, reg.defaultValue);
  }
}

function argumentToken(arg: ArgumentRegistration): string {
  const name = arg.variadic ? `${arg.name}...` : arg.name;
  return arg.required ? `<${name}>` : `[${name}]`;
}

function addArguments(cmd: Command, args: ArgumentRegistration[]): void {
  for (const arg of args) {
    cmd.argument(argumentToken(arg), arg.description);
    rulesOf.set(cmd.registeredArguments[cmd.registeredArguments.length - 1]!, arg);
  }
}

function prefixKey(segments: string[]): string {
  return segments.join("\0");
}

const noop = (): void => {};

/** Replays the program's registrations on commander. */
function replay(model: ProgramModel, version: string): { program: Command; actions: Map<Command, TreeAction> } {
  const program = new Command();
  program.configureOutput({
    getOutHelpWidth: () => HELP_WIDTH,
    getErrHelpWidth: () => HELP_WIDTH,
    getOutHasColors: () => false,
    getErrHasColors: () => false,
  });
  program.name(model.executable).version(version, `-${PROGRAM_VERSION_OPTION.alias}, ${PROGRAM_VERSION_OPTION.long}`).description(model.description);
  for (const reg of model.globalOptions) addOption(program, reg);

  const actions = new Map<Command, TreeAction>();
  const groups = new Map<string, Command>([[prefixKey([]), program]]);
  const receiver = (path: string[]): Command => {
    const cmd = groups.get(prefixKey(path.length <= 1 ? [] : path.slice(0, -1)));
    if (!cmd) throw new Error(`No command registered at ${path.slice(0, -1).join(" ")}`);
    return cmd;
  };

  const register = (step: CommandStep): Command => {
    if (step.form === "self") {
      const key = prefixKey(step.path);
      let group = groups.get(key);
      if (step.createsGroup || !group) {
        group = receiver(step.path).command(step.name);
        groups.set(key, group);
      }
      group.description(step.description);
      const self = group.command(step.name, { isDefault: true, hidden: true });
      const owner = group;
      group.configureHelp({ visibleOptions: (cmd) => new Help().visibleOptions(cmd === owner ? self : cmd) });
      return self;
    }
    return step.form === "default"
      ? receiver(step.path).command(step.name, { isDefault: true, hidden: true })
      : receiver(step.path).command(step.name);
  };

  for (const step of model.steps) {
    if (step.kind === "group") {
      const group = receiver(step.path).command(step.path[step.path.length - 1]!);
      if (step.description !== undefined) group.description(step.description);
      groups.set(prefixKey(step.path), group);
      continue;
    }
    const cmd = step.kind === "command" ? register(step) : program.command(step.name);
    cmd.description(step.description);
    addArguments(cmd, step.arguments);
    for (const reg of step.options) addOption(cmd, reg);
    constraintsOf.set(cmd, step.constraints);
    cmd.action(noop);
    actions.set(
      cmd,
      step.kind === "command"
        ? {
            kind: "command",
            commandId: step.action.command.id,
            llm: step.action.llm,
            introspect: step.action.introspect,
          }
        : { kind: "extract" },
    );
  }
  return { program, actions };
}

// commander's members the tree is read from. They are not part of its typed API.
interface CommanderInternals {
  _name: string;
  _hidden: boolean;
  _defaultCommandName: string | null;
  _actionHandler: unknown;
  _versionOptionName?: string;
  _enablePositionalOptions: boolean;
  parent: Command | null;
  _getHelpCommand(): Command | null;
  _getHelpOption(): Option | null;
}

function internals(cmd: Command): CommanderInternals {
  return cmd as unknown as CommanderInternals;
}

function readOption(cmd: Command, opt: Option): TreeOption {
  const version = internals(cmd)._versionOptionName !== undefined && opt.attributeName() === internals(cmd)._versionOptionName;
  if (opt.optional) throw new Error(`Option ${opt.flags} takes an optional value, which the generated program does not register`);
  return {
    flags: opt.flags,
    ...(opt.short !== undefined ? { short: opt.short } : {}),
    ...(opt.long !== undefined ? { long: opt.long } : {}),
    name: opt.name(),
    key: opt.attributeName(),
    kind: opt.required ? "value" : opt.negate ? "negate" : "flag",
    repeatable: repeatableOptions.has(opt),
    version,
    mandatory: rulesOf.get(opt)?.mandatory === true,
    ...readRules(opt),
  };
}

function readNode(cmd: Command, actions: Map<Command, TreeAction>): TreeNode {
  const c = internals(cmd);
  const help = cmd.createHelp();
  const helpCommand = c._getHelpCommand();
  const helpOption = c._getHelpOption();

  // The flags commander's unknownOption suggests from: the visible long flags
  // of the command and each ancestor (positional options are not used).
  const optionSuggestions: string[] = [];
  for (let at: Command | null = cmd; at; at = internals(at).parent) {
    optionSuggestions.push(
      ...at.createHelp().visibleOptions(at).filter((o) => o.long).map((o) => o.long!),
    );
    if (internals(at)._enablePositionalOptions) break;
  }

  let digitShortOption = false;
  for (let at: Command | null = cmd; at; at = internals(at).parent) {
    if (at.options.some((o) => o.short !== undefined && /^-\d$/.test(o.short))) digitShortOption = true;
  }

  const initialValues = Object.entries(cmd.opts()).filter(
    (entry): entry is [string, string | boolean | string[]] =>
      typeof entry[1] === "string" ||
      typeof entry[1] === "boolean" ||
      (Array.isArray(entry[1]) && entry[1].every((v) => typeof v === "string")),
  );
  if (initialValues.length !== Object.keys(cmd.opts()).length) {
    throw new Error(`Command ${cmd.name()} has a default that is not a string, a boolean or a list of strings`);
  }

  const action = actions.get(cmd);
  return {
    name: c._name,
    options: cmd.options.map((opt) => readOption(cmd, opt)),
    initialValues,
    arguments: cmd.registeredArguments.map((arg) => ({
      name: arg.name(),
      required: arg.required,
      variadic: arg.variadic,
      ...readRules(arg),
    })),
    constraints: constraintsOf.get(cmd) ?? [],
    commands: cmd.commands.map((sub) => readNode(sub, actions)),
    hidden: c._hidden,
    ...(c._defaultCommandName ? { defaultCommand: c._defaultCommandName } : {}),
    ...(helpCommand ? { helpCommand: helpCommand.name() } : {}),
    ...(helpOption?.short !== undefined ? { helpShort: helpOption.short } : {}),
    ...(helpOption?.long !== undefined ? { helpLong: helpOption.long } : {}),
    ...(action ? { action } : {}),
    help: cmd.helpInformation(),
    optionSuggestions,
    commandSuggestions: help.visibleCommands(cmd).flatMap((sub) => (sub.alias() ? [sub.name(), sub.alias()] : [sub.name()])),
    digitShortOption,
  };
}

/**
 * The command tree commander builds for the program. The version string is
 * not part of the tree (the program is given it when it is created); the
 * placeholder registers the version option.
 */
export function buildCommandTree(model: ProgramModel): TreeNode {
  const { program, actions } = replay(model, "0.0.0");
  return readNode(program, actions);
}
