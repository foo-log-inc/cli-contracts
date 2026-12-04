// Standalone program runtime. Copied by cli-contracts generate.
// This file is self-contained — no imports.
//
// The runtime of a generated TypeScript program: the types of the command tree
// the generator writes as a literal into program.ts, and the parsing of an
// invocation by the rules of commander 14 (lib/command.js: parseOptions,
// _parseCommand, _dispatchSubcommand, _dispatchHelpCommand, _processArguments,
// addOption's value handling, optsWithGlobals, version, _outputHelpIfRequested
// and the error messages; lib/suggestSimilar.js), over the parts of commander a
// generated program uses. The runtimes of the other languages parse by the same
// rules (python/cli_contracts_runtime/program.py); test/conformance compares
// them.

export interface TreeOption {
  flags: string;
  short?: string;
  long?: string;
  /** The name commander keys the option's events by (`--dry-run` → `dry-run`). */
  name: string;
  /** The key its value is kept under (`dry-run` → `dryRun`; `--no-color` → `color`). */
  key: string;
  /** `flag`: sets true. `negate`: sets false. `value`: takes the next argument. */
  kind: "flag" | "negate" | "value";
  /** A value option that collects every value given into an array. */
  variadic: boolean;
  /** The program's `-V, --version`. */
  version: boolean;
  /** The values the contract allows the option (its schema's enum); one outside them is an invalid argument. */
  choices?: string[];
}

export type TreeAction =
  | { kind: "command"; commandId: string; llm: boolean; introspect: boolean }
  | { kind: "extract" };

export interface TreeNode {
  name: string;
  options: TreeOption[];
  /** Option values before parsing (the defaults), in the order commander holds them. */
  initialValues: Array<[string, string | boolean | string[]]>;
  arguments: Array<{ name: string; required: boolean; variadic: boolean }>;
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

/** An invocation the program rejects. `code` is commander's code for the error. */
export interface UsageError {
  code: string;
  exitCode: number;
  message: string;
}

/** The command an invocation was rejected at. */
export interface UsageCommand {
  name(): string;
  /** The exit codes the contract declares for the command (none for a group or the program). */
  readonly exitCodes: readonly number[];
}

/** An argument as a handler receives it: a string, undefined for an optional one not given, a list for a variadic one. */
export type ProcessedArgument = string | string[] | undefined;

export interface ProgramHooks {
  /** The exit codes each contract command declares, by command id. */
  exitCodes: Readonly<Record<string, readonly number[]>>;
  /** Runs a contract command's handler; with `--show-prompt` its string result is the prompt. */
  command(
    commandId: string,
    args: ProcessedArgument[],
    opts: Record<string, unknown>,
    globals: Record<string, unknown>,
  ): Promise<unknown>;
  /** Writes the policy a command derives, for `--introspect`. */
  introspect?(commandId: string, globals: Record<string, unknown>): void;
  /** Runs the built-in extract command. */
  extract?(args: ProcessedArgument[], opts: Record<string, unknown>): Promise<void>;
  /** Ends an invocation the program rejects and returns the exit code; without it the message is written to stderr and the exit code is 1. */
  onUsageError?(error: UsageError, command: UsageCommand): number;
}

export interface Program {
  /** Parses an invocation (`argv` as process.argv: the first two elements are not arguments) and runs what it names. */
  parse(argv?: readonly string[]): Promise<void>;
}

class ExitSignal {
  constructor(readonly code: number) {}
}

const NEGATIVE_NUMBER = /^-(\d+|\d*\.\d+)(e[+-]?\d+)?$/;
const LONG_WITH_VALUE = /^--[^=]+=/;

function maybeOption(arg: string): boolean {
  return arg.length > 1 && arg[0] === "-";
}

/** JavaScript's truthiness of an option value. */
function truthy(values: Record<string, unknown>, key: string): boolean {
  return Boolean(values[key]);
}

class Invocation {
  private readonly parents = new Map<TreeNode, TreeNode>();
  private readonly values = new Map<TreeNode, Record<string, unknown>>();
  /** The keys of each command the invocation set. */
  private readonly given = new Map<TreeNode, Set<string>>();

  constructor(
    private readonly root: TreeNode,
    private readonly version: string,
    private readonly hooks: ProgramHooks,
  ) {
    this.prepare(root);
  }

  private prepare(cmd: TreeNode): void {
    const values: Record<string, unknown> = {};
    for (const [key, value] of cmd.initialValues) values[key] = Array.isArray(value) ? [...value] : value;
    this.values.set(cmd, values);
    this.given.set(cmd, new Set());
    for (const sub of cmd.commands) {
      this.parents.set(sub, cmd);
      this.prepare(sub);
    }
  }

  async run(argv: string[]): Promise<void> {
    try {
      await this.parseCommand(this.root, [], argv);
    } catch (e) {
      if (e instanceof ExitSignal) {
        process.exit(e.code);
        return;
      }
      throw e;
    }
  }

  private valuesOf(cmd: TreeNode): Record<string, unknown> {
    return this.values.get(cmd)!;
  }

  private help(cmd: TreeNode, isError: boolean): never {
    if (isError) {
      process.stderr.write(cmd.help);
      throw new ExitSignal(1);
    }
    process.stdout.write(cmd.help);
    throw new ExitSignal(0);
  }

  private error(cmd: TreeNode, message: string, code: string): never {
    const { onUsageError } = this.hooks;
    if (onUsageError) {
      const exitCodes = (cmd.action?.kind === "command" && this.hooks.exitCodes[cmd.action.commandId]) || [];
      throw new ExitSignal(onUsageError({ code, exitCode: 1, message }, { name: () => cmd.name, exitCodes }));
    }
    process.stderr.write(message + "\n");
    throw new ExitSignal(1);
  }

  private negativeNumberArg(cmd: TreeNode, arg: string): boolean {
    return NEGATIVE_NUMBER.test(arg) && !cmd.digitShortOption;
  }

  private emitOption(cmd: TreeNode, opt: TreeOption, value: string | undefined): void {
    if (opt.version) {
      process.stdout.write(this.version + "\n");
      throw new ExitSignal(0);
    }
    const values = this.valuesOf(cmd);
    const given = this.given.get(cmd)!;
    const givenBefore = given.has(opt.key);
    given.add(opt.key);
    if (value === undefined) {
      values[opt.key] = opt.kind !== "negate";
    } else if (opt.variadic) {
      // A value given replaces the default and is added to the values given before it.
      const previous = values[opt.key];
      values[opt.key] = givenBefore && Array.isArray(previous) ? [...previous, value] : [value];
    } else {
      values[opt.key] = value;
    }
  }

  private findOption(cmd: TreeNode, arg: string): TreeOption | undefined {
    return cmd.options.find((opt) => opt.short === arg || opt.long === arg);
  }

  private parseOptions(cmd: TreeNode, args: string[]): { operands: string[]; unknown: string[] } {
    const operands: string[] = [];
    const unknown: string[] = [];
    let toUnknown = false;
    let activeVariadic: TreeOption | undefined;
    let activeGroup: string | undefined;
    let i = 0;
    while (i < args.length || activeGroup !== undefined) {
      let arg: string;
      if (activeGroup !== undefined) {
        arg = activeGroup;
        activeGroup = undefined;
      } else {
        arg = args[i++]!;
      }

      if (arg === "--") {
        if (toUnknown) unknown.push(arg, ...args.slice(i));
        else operands.push(...args.slice(i));
        break;
      }

      if (activeVariadic !== undefined && (!maybeOption(arg) || this.negativeNumberArg(cmd, arg))) {
        this.emitOption(cmd, activeVariadic, arg);
        continue;
      }
      activeVariadic = undefined;

      if (maybeOption(arg)) {
        const opt = this.findOption(cmd, arg);
        if (opt !== undefined) {
          if (opt.kind === "value") {
            if (i >= args.length) this.error(cmd, `error: option '${opt.flags}' argument missing`, "commander.optionMissingArgument");
            this.emitOption(cmd, opt, args[i++]!);
          } else {
            this.emitOption(cmd, opt, undefined);
          }
          if (opt.variadic) activeVariadic = opt;
          continue;
        }
      }

      // Combined short options, like -abc: the first one if known.
      if (arg.length > 2 && arg[0] === "-" && arg[1] !== "-") {
        const opt = this.findOption(cmd, `-${arg[1]}`);
        if (opt !== undefined) {
          if (opt.kind === "value") {
            this.emitOption(cmd, opt, arg.slice(2));
          } else {
            this.emitOption(cmd, opt, undefined);
            activeGroup = `-${arg.slice(2)}`;
          }
          continue;
        }
      }

      // A known long option with its value, like --foo=bar.
      if (LONG_WITH_VALUE.test(arg)) {
        const index = arg.indexOf("=");
        const opt = this.findOption(cmd, arg.slice(0, index));
        if (opt !== undefined && opt.kind === "value") {
          this.emitOption(cmd, opt, arg.slice(index + 1));
          continue;
        }
      }

      // An unknown option makes the arguments after it unknown too, so a
      // subcommand parses them again. A negative number in a leaf command is
      // not an option.
      if (!toUnknown && maybeOption(arg) && !(cmd.commands.length === 0 && this.negativeNumberArg(cmd, arg))) {
        toUnknown = true;
      }
      (toUnknown ? unknown : operands).push(arg);
    }
    return { operands, unknown };
  }

  private findCommand(cmd: TreeNode, name: string | undefined): TreeNode | undefined {
    return name ? cmd.commands.find((sub) => sub.name === name) : undefined;
  }

  private async parseCommand(cmd: TreeNode, operandsIn: string[], unknownIn: string[]): Promise<void> {
    const parsed = this.parseOptions(cmd, unknownIn);
    const operands = [...operandsIn, ...parsed.operands];
    const unknown = parsed.unknown;
    const args = [...operands, ...unknown];

    if (operands.length > 0 && this.findCommand(cmd, operands[0]) !== undefined) {
      return this.dispatchSubcommand(cmd, operands[0]!, operands.slice(1), unknown);
    }
    if (cmd.helpCommand !== undefined && operands[0] === cmd.helpCommand) {
      return this.dispatchHelpCommand(cmd, operands[1] ?? "");
    }
    if (cmd.defaultCommand !== undefined) {
      this.outputHelpIfRequested(cmd, unknown);
      return this.dispatchSubcommand(cmd, cmd.defaultCommand, operands, unknown);
    }
    if (cmd.commands.length > 0 && args.length === 0 && cmd.action === undefined) this.help(cmd, true);

    this.outputHelpIfRequested(cmd, unknown);

    if (cmd.action !== undefined) {
      this.checkForUnknownOptions(cmd, unknown);
      const processed = this.processArguments(cmd, args);
      return this.runAction(cmd, processed);
    }
    if (operands.length > 0) {
      if (cmd.commands.length > 0) this.unknownCommand(cmd, args[0]!);
      this.checkForUnknownOptions(cmd, unknown);
      this.processArguments(cmd, args);
      return;
    }
    this.checkForUnknownOptions(cmd, unknown);
    if (cmd.commands.length > 0) this.help(cmd, true);
    this.processArguments(cmd, args);
  }

  private async dispatchSubcommand(cmd: TreeNode, name: string, operands: string[], unknown: string[]): Promise<void> {
    const sub = this.findCommand(cmd, name);
    if (sub === undefined) this.help(cmd, true);
    return this.parseCommand(sub, operands, unknown);
  }

  private async dispatchHelpCommand(cmd: TreeNode, name: string): Promise<void> {
    if (!name) this.help(cmd, false);
    const sub = this.findCommand(cmd, name);
    if (sub !== undefined) this.help(sub, false);
    return this.dispatchSubcommand(cmd, name, [], [cmd.helpLong ?? cmd.helpShort ?? "--help"]);
  }

  private outputHelpIfRequested(cmd: TreeNode, args: string[]): void {
    if (args.some((a) => (cmd.helpShort !== undefined && a === cmd.helpShort) || (cmd.helpLong !== undefined && a === cmd.helpLong))) {
      process.stdout.write(cmd.help);
      throw new ExitSignal(0);
    }
  }

  private checkForUnknownOptions(cmd: TreeNode, unknown: string[]): void {
    if (unknown.length > 0) this.unknownOption(cmd, unknown[0]!);
  }

  private processArguments(cmd: TreeNode, args: string[]): ProcessedArgument[] {
    cmd.arguments.forEach((arg, i) => {
      if (arg.required && i >= args.length) {
        this.error(cmd, `error: missing required argument '${arg.name}'`, "commander.missingArgument");
      }
    });
    const n = cmd.arguments.length;
    if (!(n > 0 && cmd.arguments[n - 1]!.variadic) && args.length > n) {
      const forSubcommand = this.parents.has(cmd) ? ` for '${cmd.name}'` : "";
      this.error(
        cmd,
        `error: too many arguments${forSubcommand}. Expected ${n} argument${n === 1 ? "" : "s"} but got ${args.length}.`,
        "commander.excessArguments",
      );
    }
    return cmd.arguments.map((arg, i) => (arg.variadic ? args.slice(i) : args[i]));
  }

  private unknownOption(cmd: TreeNode, flag: string): never {
    const suggestion = flag.startsWith("--") ? suggestSimilar(flag, cmd.optionSuggestions) : "";
    return this.error(cmd, `error: unknown option '${flag}'${suggestion}`, "commander.unknownOption");
  }

  private unknownCommand(cmd: TreeNode, name: string): never {
    return this.error(cmd, `error: unknown command '${name}'${suggestSimilar(name, cmd.commandSuggestions)}`, "commander.unknownCommand");
  }

  // From the command up, so an ancestor's value replaces the command's (commander's optsWithGlobals).
  private optsWithGlobals(cmd: TreeNode): Record<string, unknown> {
    const combined: Record<string, unknown> = {};
    for (let at: TreeNode | undefined = cmd; at; at = this.parents.get(at)) Object.assign(combined, this.valuesOf(at));
    return combined;
  }

  /**
   * The first value of an option of the command or an ancestor outside the
   * values its contract allows, as an invalid argument.
   */
  private checkChoices(cmd: TreeNode): void {
    const chain: TreeNode[] = [];
    for (let at: TreeNode | undefined = cmd; at; at = this.parents.get(at)) chain.unshift(at);
    for (const node of chain) {
      const values = this.valuesOf(node);
      for (const opt of node.options) {
        if (opt.choices === undefined) continue;
        const value = values[opt.key];
        const given = value === undefined ? [] : Array.isArray(value) ? value : [value];
        const outside = given.find((v) => !opt.choices!.includes(String(v)));
        if (outside !== undefined) {
          this.error(
            cmd,
            `error: option '${opt.flags}' argument '${String(outside)}' is invalid. Allowed choices are ${opt.choices.join(", ")}.`,
            "commander.invalidArgument",
          );
        }
      }
    }
  }

  private async runAction(cmd: TreeNode, args: ProcessedArgument[]): Promise<void> {
    const action = cmd.action!;
    this.checkChoices(cmd);
    const opts = this.valuesOf(cmd);
    if (action.kind === "extract") {
      await this.hooks.extract!(args, { ...opts });
      return;
    }
    const globals = this.optsWithGlobals(cmd);
    if (action.introspect && truthy(globals, "introspect")) {
      this.hooks.introspect!(action.commandId, globals);
      return;
    }
    const showPrompt = action.llm && truthy(opts, "showPrompt");
    const result = await this.hooks.command(action.commandId, args, { ...opts }, globals);
    if (showPrompt && typeof result === "string") process.stdout.write(result + "\n");
  }
}

// ─── suggestions (lib/suggestSimilar.js) ─────────────────────────────

const MAX_DISTANCE = 3;

function editDistance(a: string, b: string): number {
  if (Math.abs(a.length - b.length) > MAX_DISTANCE) return Math.max(a.length, b.length);
  const d: number[][] = [];
  for (let i = 0; i <= a.length; i++) d[i] = [i];
  for (let j = 0; j <= b.length; j++) d[0]![j] = j;
  for (let j = 1; j <= b.length; j++) {
    for (let i = 1; i <= a.length; i++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i]![j] = Math.min(d[i - 1]![j]! + 1, d[i]![j - 1]! + 1, d[i - 1]![j - 1]! + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        d[i]![j] = Math.min(d[i]![j]!, d[i - 2]![j - 2]! + 1);
      }
    }
  }
  return d[a.length]![b.length]!;
}

function suggestSimilar(word: string, candidates: string[]): string {
  if (candidates.length === 0) return "";
  let unique = Array.from(new Set(candidates));
  const searchingOptions = word.startsWith("--");
  if (searchingOptions) {
    word = word.slice(2);
    unique = unique.map((candidate) => candidate.slice(2));
  }
  let similar: string[] = [];
  let bestDistance = MAX_DISTANCE;
  const minSimilarity = 0.4;
  for (const candidate of unique) {
    if (candidate.length <= 1) continue;
    const distance = editDistance(word, candidate);
    const length = Math.max(word.length, candidate.length);
    const similarity = (length - distance) / length;
    if (similarity > minSimilarity) {
      if (distance < bestDistance) {
        bestDistance = distance;
        similar = [candidate];
      } else if (distance === bestDistance) {
        similar.push(candidate);
      }
    }
  }
  similar.sort((a, b) => a.localeCompare(b));
  if (searchingOptions) similar = similar.map((candidate) => `--${candidate}`);
  if (similar.length > 1) return `\n(Did you mean one of ${similar.join(", ")}?)`;
  if (similar.length === 1) return `\n(Did you mean ${similar[0]}?)`;
  return "";
}

/** Creates the program for a command tree. `version` is what `--version` writes. */
export function createProgramRuntime(tree: TreeNode, version: string, hooks: ProgramHooks): Program {
  return {
    parse: (argv = process.argv) => new Invocation(tree, version, hooks).run(argv.slice(2)),
  };
}
