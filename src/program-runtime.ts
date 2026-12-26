// Copied by cli-contracts generate
// 各 program の登録と解析を commander に委ね、結果を契約の検査に渡す。
import { Command, CommanderError, Help, Option } from "commander";
import { bindParser, type CommandRegistration, type OptionRegistration, type ArgumentRegistration, type ParsedCommand } from "./bc/cli-parser.js";
import { existsSync } from "node:fs";
import { CliProgram } from "./bc/cli-program.js";
import type { Entry, ExtractSpec, Invocation, NodeSpec } from "./bc/cli-program.js";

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

declare const __cliCommand: (() => void) | undefined;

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
  extract?(args: ProcessedArgument[], opts: Entry[]): Promise<void>;
  /** Ends an invocation the program rejects and returns the exit code; without it the message is written to stderr and the exit code is 1. */
  onUsageError?(error: UsageError, command: UsageCommand): number;
}

export interface Program {
  /** Parses an invocation (`argv` as process.argv: the first two elements are not arguments) and runs what it names. */
  parse(argv?: readonly string[]): Promise<void>;
}

/** The option values the behavior returns, as the record a handler receives. */
function record(entries: Entry[]): Record<string, unknown> {
  return Object.fromEntries(entries.map((e) => [e.key, e.kind === "bool" ? e.bool : e.kind === "string" ? e.text : e.strings]));
}

// ─── extract ────────────────────────────────────────────────────────

/** Stands where the time of the invocation goes in the extract output; the program writes the time in its place. */
export const EXTRACTED_AT = "\u0000cli-contracts:extractedAt\u0000";
/** `EXTRACTED_AT` as it appears inside a JSON string. */
export const EXTRACTED_AT_JSON = JSON.stringify(EXTRACTED_AT).slice(1, -1);

/** Runs the built-in extract command: writes what the CliProgram.extractDocument behavior returns, at the time of the invocation. */
export function runExtract(spec: ExtractSpec, args: ProcessedArgument[], opts: Entry[]): void {
  const result = CliProgram.extractDocument(spec, args[0] as string[], opts);
  const now = new Date().toISOString();
  if (result.stdout !== "") process.stdout.write(result.stdout.split(EXTRACTED_AT_JSON).join(now).split(EXTRACTED_AT).join(now));
  if (result.stderr !== "") process.stderr.write(result.stderr);
  process.exitCode = Number(result.exitCode);
}

// ─── invocation ─────────────────────────────────────────────────────

/** Carries out what the invocation came to. */
async function carryOut(inv: Invocation, hooks: ProgramHooks): Promise<void> {
  const args: ProcessedArgument[] = inv.args.map((a) => (a.kind === "strings" ? a.values : a.kind === "string" ? a.value : undefined));
  switch (inv.kind) {
    case "help":
    case "version":
      process.stdout.write(inv.stdout);
      process.stderr.write(inv.stderr);
      process.exit(Number(inv.exitCode));
      return;
    case "usageError": {
      const { onUsageError } = hooks;
      if (onUsageError) {
        const exitCodes = hooks.exitCodes[inv.commandId] ?? [];
        process.exit(onUsageError({ code: inv.errorCode, exitCode: Number(inv.exitCode), message: inv.message }, { name: () => inv.commandName, exitCodes }));
        return;
      }
      process.stderr.write(inv.stderr);
      process.exit(Number(inv.exitCode));
      return;
    }
    case "extract":
      await hooks.extract!(args, inv.opts);
      return;
    case "introspect":
      hooks.introspect!(inv.commandId, record(inv.globals));
      return;
    default: {
      // 共通 bin から起動した場合だけ、通常コマンドの実行を知らせる。
      if (typeof __cliCommand === "function") __cliCommand();
      const result = await hooks.command(inv.commandId, args, record(inv.opts), record(inv.globals));
      if (inv.showPrompt && typeof result === "string") process.stdout.write(result + "\n");
    }
  }
}

/**
 * The invocation once the files it names that must exist have been looked for
 * (the CliProgram.checkFiles behavior): rejected when one does not exist.
 */
function withFiles(inv: Invocation): Invocation {
  return inv.files.length === 0
    ? inv
    : CliProgram.checkFiles(inv, inv.files.map(f => existsSync(f.path)));
}

export interface RuntimeInput {
  positional: boolean;
  commands: CommandRegistration[];
  options: OptionRegistration[];
  args: ArgumentRegistration[];
  nodes: NodeSpec[];
  global: NodeSpec;
}

function entries(command: Command): Entry[] {
  return Object.entries(command.opts())
    .filter(([key]) => command.getOptionValueSource(key) === "cli")
    .map(([key, value]) => ({
      key, kind: typeof value === "boolean" ? "bool" : Array.isArray(value) ? "strings" : "string",
      bool: value === true, text: typeof value === "string" ? value : "", strings: Array.isArray(value) ? value : [],
    }));
}

function parseCommand(input: RuntimeInput, version: string, argv: string[]): ParsedCommand {
  const root = new Command();
  const commands: Command[] = [];
  const receivers: Command[] = [];
  // 衝突時は commander に子の名前で親の解析を止めさせ、子で受け付けた global を区別する。
  const { positional } = input;
  const inherited = new Map<Command, Set<string>>();
  let output = "";
  let active = 0;
  const parsed: ParsedCommand = { node: 0, kind: "none", args: [], opts: [], globals: [], errorCode: "", message: "" };
  root.configureOutput({
    writeOut: text => { output += text; },
    writeErr: text => { output += text; },
    getOutHelpWidth: () => 80, getErrHelpWidth: () => 80,
    getOutHasColors: () => false, getErrHasColors: () => false,
  });
  const parser = bindParser({
    AddCommand({ node, parent, name, description, action, hasChildren, commandId, longHelp }) {
      const command = parent < 0 ? root.name(name) : commands[parent]!.command(name);
      commands.push(command);
      command.description(description);
      if (longHelp) command.helpOption("--help");
      const exit = (error: CommanderError): never => { active = node; throw error; };
      command.exitOverride(exit);
      // 親自身の option と子の option の同名衝突を避ける。
      const hidden = action !== "" && (parent < 0 || hasChildren);
      const receiver = hidden
        ? command.command(parent < 0 ? commandId.split(".").at(-1)! : name, { isDefault: true, hidden: true }).exitOverride(exit)
        : command;
      if (hidden && longHelp) receiver.helpOption("--help");
      if (hidden && parent >= 0) command.configureHelp({
        visibleOptions: cmd => new Help().visibleOptions(cmd === command ? receiver : cmd),
      });
      receivers.push(receiver);
      if (action !== "") receiver.action(() => {
        parsed.node = node;
        parsed.kind = "action";
        parsed.args = receiver.processedArgs.map((arg: ProcessedArgument) => ({
          kind: Array.isArray(arg) ? "strings" : arg === undefined ? "none" : "string",
          value: typeof arg === "string" ? arg : "", values: Array.isArray(arg) ? arg : [],
        }));
        parsed.opts = entries(receiver);
        parsed.globals = entries(root);
        if (positional) {
          let child = receiver;
          while (child.parent && child.parent !== root) child = child.parent;
          const keys = inherited.get(child);
          if (keys) {
            const supplied = entries(child).filter(e => keys.has(e.key));
            if (receiver === child) parsed.opts = parsed.opts.filter(e => !keys.has(e.key));
            parsed.globals = parsed.globals.filter(e => !supplied.some(v => v.key === e.key)).concat(supplied);
          }
        }
      });
    },
    AddOption({node, global, flags, description, kind, repeatable, key, shadowedAt}) {
      const target = global ? root : receivers[node]!;
      const children = positional && global ? root.commands.filter(c => c !== commands[shadowedAt]) : [];
      if (kind === "version") {
        target.version(version, flags, description);
        for (const child of children) {
          child.version(version, flags, description);
          child.options.at(-1)!.hideHelp();
        }
        return;
      }
      function makeOption() {
        const option = new Option(flags, description);
        // 宣言名 no-* と既定値 true の否定形を区別する。
        option.negate = kind === "negate";
        if (repeatable) option.argParser<string[]>((value, prior = []) => {
          prior.push(value);
          return prior;
        });
        return option;
      }
      target.addOption(makeOption());
      for (const child of children) {
        child.addOption(makeOption().hideHelp());
        if (!inherited.has(child)) inherited.set(child, new Set());
        inherited.get(child)!.add(key);
      }
    },
    AddArgument({node, name, required, variadic, description}) {
      const token = variadic ? name + "..." : name;
      receivers[node]!.argument(required ? "<" + token + ">" : "[" + token + "]", description);
    },
    Parse(args) {
      try {
        root.parse(args, { from: "user" });
      } catch (err) {
        if (!(err instanceof CommanderError)) throw err;
        parsed.node = active;
        if (err.code === "commander.version" || err.code === "commander.helpDisplayed" || (err.code === "commander.help" && err.exitCode === 0)) {
          parsed.kind = err.code === "commander.version" ? "version" : "help";
          parsed.message = output;
        } else {
          parsed.kind = "usageError";
          parsed.errorCode = err.code;
          // 未知の引数を含む文は渡さない。値の内容を解析して種類を推定しない。
          // commander の文は打った語を含むので渡さず、末尾の候補（宣言された名前だけ）を取り出す。値を取らないオプションに
          // `=値` を付けた時は、打ったのと同じ名前が候補になるので出さない。
          const [candidates = "", name = ""] = /\n\(Did you mean (?:one of )?([^\n]*)\?\)$/.exec(err.message) ?? [];
          const suggestion = err.message.includes(`'${name}=`) ? "" : candidates;
          switch (err.code) {
            case "commander.unknownOption": parsed.message = "error: unknown option" + suggestion; break;
            case "commander.unknownCommand": parsed.message = "error: unknown command" + suggestion; break;
            case "commander.help": parsed.kind = "none"; parsed.message = output.trimEnd(); break;
            case "commander.excessArguments": parsed.message = "error: too many arguments"; break;
            case "commander.missingArgument":
            case "commander.optionMissingArgument": parsed.message = err.message; break;
            default: parsed.message = "error: invalid arguments";
          }
        }
      }
      return parsed;
    },
  });
  parser.registerCommands(input.commands);
  if (positional) root.enablePositionalOptions();
  parser.registerOptions(input.options);
  parser.registerArguments(input.args);
  return parser.parse(argv, version);
}

export function createProgramRuntime(input: RuntimeInput, version: string, hooks: ProgramHooks): Program {
  return {
    async parse(argv = process.argv) {
      const p = parseCommand(input, version, argv.slice(2));
      const inv = CliProgram.resolveInvocation(input.nodes[p.node]!, input.global, p.kind, p.args, p.opts, p.globals, p.errorCode, p.message);
      await carryOut(withFiles(inv), hooks);
    },
  };
}
