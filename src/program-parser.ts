// Copied by cli-contracts generate
// 各 program の登録と解析を外部のパッケージなしで行う。
// 受理する構文、エラーの code、help の体裁は commander 14 と同じにする。
// 既定値の適用、値と制約の検査、出力、終了は行わない（bc/cli-program.ts と program-runtime.ts が担う）。
import { bindParser, type ArgumentRegistration, type OptionRegistration, type ParsedCommand } from "./bc/cli-parser.js";
import type { Entry } from "./bc/cli-program.js";
import type { RuntimeInput } from "./program-runtime.js";

interface LevelOption extends OptionRegistration {
  /** 短い綴りと長い綴り。 */
  names: string[];
  /** global option を子でも受け付けるための登録。help には表示しない。 */
  inherited: boolean;
}

/** コマンドの階層の 1 段。option はその段で受け付けた値を持つ。 */
interface Level {
  node: number;
  name: string;
  description: string;
  parent: Level | undefined;
  /** この段が handler を持つ。子もある場合は fallback が持つ。 */
  action: boolean;
  /** 子を指定しない場合に実行する、この段自身の action。親子の同名 option を分けるために別の段とする。 */
  fallback: Level | undefined;
  children: Level[];
  /** help を求める綴り。 */
  help: string[];
  options: LevelOption[];
  args: ArgumentRegistration[];
  values: Map<string, Entry>;
}

const HELP_DESCRIPTION = "display help for command";
const HELP_WIDTH = 80;
const MIN_WRAP_WIDTH = 40;

function subcommands(level: Level): Level[] {
  // 契約が宣言した子の名前を、隠し名より優先する。
  return level.fallback ? [...level.children, level.fallback] : level.children;
}

function findCommand(level: Level, name: string | undefined): Level | undefined {
  return subcommands(level).find((c) => c.name === name);
}

/** `help [command]` は、子を持ち、契約が help という子を宣言しない段で受け付ける。 */
function hasHelpCommand(level: Level): boolean {
  return subcommands(level).length > 0 && !findCommand(level, "help");
}

function findOption(level: Level, name: string): LevelOption | undefined {
  return level.options.find((o) => o.names.includes(name));
}

/** help に載せる option を持つ段。子を持つコマンドの option は fallback にある。 */
function optionLevel(level: Level): Level {
  return level.parent && level.fallback ? level.fallback : level;
}

// ─── help ───────────────────────────────────────────────────────────

/** 一覧の 1 行の綴りと説明。 */
type Row = [term: string, description: string];

function wrap(text: string, width: number): string {
  return text.split(/\r\n|\n/).map((line) => {
    const lines: string[] = [];
    let current = "";
    for (const word of line.match(/\s*\S+/g) ?? []) {
      if (current === "" || current.length + word.length <= width) {
        current += word;
      } else {
        lines.push(current);
        current = word.trimStart();
      }
    }
    return [...lines, current].join("\n");
  }).join("\n");
}

function argumentTerms(level: Level): string[] {
  return level.args.map(({ name, required, variadic }) => {
    const token = variadic ? name + "..." : name;
    return required ? "<" + token + ">" : "[" + token + "]";
  });
}

function helpText(level: Level): string {
  const path: string[] = [];
  for (let l: Level | undefined = level; l; l = l.parent) path.unshift(l.name);
  const own = optionLevel(level);
  const args: Row[] = level.args.some((a) => a.description !== "") ? level.args.map((a) => [a.name, a.description]) : [];
  const options: Row[] = own.options.filter((o) => !o.inherited).map((o) => [o.flags, o.description]);
  const helpFlags = own.help.filter((name) => !findOption(own, name)).join(", ");
  if (helpFlags !== "") options.push([helpFlags, HELP_DESCRIPTION]);
  const commands: Row[] = level.children.map((c) => [
    [c.name, ...(c.options.length > 0 ? ["[options]"] : []), ...argumentTerms(c)].join(" "), c.description,
  ]);
  if (hasHelpCommand(level)) commands.push(["help [command]", HELP_DESCRIPTION]);

  const termWidth = Math.max(0, ...[...args, ...options, ...commands].map(([term]) => term.length));
  const room = HELP_WIDTH - termWidth - 4;
  const row = ([term, description]: Row): string => {
    if (description === "") return "  " + term;
    // 字下げを含む説明は、書かれた改行のまま表示する。
    const text = room < MIN_WRAP_WIDTH || /\n[^\S\r\n]/.test(description)
      ? description
      : wrap(description, room).replace(/\n/g, "\n" + " ".repeat(termWidth + 2));
    return "  " + term.padEnd(termWidth) + "  " + text.replace(/\n/g, "\n  ");
  };
  const section = (title: string, rows: Row[]): string[] => (rows.length === 0 ? [] : [title, ...rows.map(row), ""]);
  return [
    ["Usage:", ...path, "[options]", ...(subcommands(level).length > 0 ? ["[command]"] : []), ...argumentTerms(level)].join(" "), "",
    ...(level.description === "" ? [] : [wrap(level.description, HELP_WIDTH), ""]),
    ...section("Arguments:", args), ...section("Options:", options), ...section("Commands:", commands),
  ].join("\n");
}

// ─── parse ──────────────────────────────────────────────────────────

function outcome(level: Level, kind: string, message: string, errorCode = ""): ParsedCommand {
  return { node: level.node, kind, args: [], opts: [], globals: [], errorCode, message };
}

/** 子の指定が要る段で、子が決まらない。 */
function commandNeeded(level: Level): ParsedCommand {
  return outcome(level, "none", helpText(level).trimEnd(), "commander.help");
}

/** 隣り合う 2 文字の入れ替えも 1 回と数える編集の距離。 */
function editDistance(a: string, b: string): number {
  const rows: number[][] = [Array.from({ length: b.length + 1 }, (_, j) => j)];
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(rows[i - 1]![j]! + 1, row[j - 1]! + 1, rows[i - 1]![j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j]!, rows[i - 2]![j - 2]! + 1);
    }
    rows.push(row);
  }
  return rows[a.length]![b.length]!;
}

/** 宣言された名前のうち、打った語に最も近いもの。近いとする基準は commander 14 と同じにする。打った語は含めない。 */
function didYouMean(typed: string, names: string[], prefix = ""): string {
  // 値を取らない option に `=値` を付けた場合。名前は合っている。
  if (names.includes(typed.split("=")[0]!)) return "";
  let best = 3;
  let near: string[] = [];
  for (const name of new Set(names)) {
    // 距離は長さの差より小さくならない。長い語では計算しない。
    if (name.length < 2 || Math.abs(typed.length - name.length) > best) continue;
    const distance = editDistance(typed, name);
    if (distance > best || 1 - distance / Math.max(typed.length, name.length) <= 0.4) continue;
    if (distance < best) near = [];
    best = distance;
    near.push(name);
  }
  if (near.length === 0) return "";
  return "\n(Did you mean " + (near.length > 1 ? "one of " : "") + near.sort((a, b) => a.localeCompare(b)).map((name) => prefix + name).join(", ") + "?)";
}

function similarCommands(level: Level, typed: string): string {
  return didYouMean(typed, [...level.children.map((c) => c.name), ...(hasHelpCommand(level) ? ["help"] : [])]);
}

/** 上の段の option も候補にする。 */
function similarOptions(level: Level, typed: string): string {
  if (!typed.startsWith("--")) return "";
  const names: string[] = [];
  for (let l: Level | undefined = level; l; l = l.parent) {
    const own = optionLevel(l);
    names.push(...own.options.filter((o) => !o.inherited).flatMap((o) => o.names), ...own.help);
  }
  return didYouMean(typed.slice(2), names.filter((name) => name.startsWith("--")).map((name) => name.slice(2)), "--");
}

/** 入力値は値の誤りや秘密を含み得るため、文に含めない。 */
function usageError(level: Level, code: string, message: string): ParsedCommand {
  return outcome(level, "usageError", "error: " + message, "commander." + code);
}

function store({ values }: Level, { key, kind, repeatable }: LevelOption, text: string): void {
  if (kind !== "value") {
    values.set(key, { key, kind: "bool", bool: kind !== "negate", text: "", strings: [] });
  } else if (!repeatable) {
    values.set(key, { key, kind: "string", bool: false, text, strings: [] });
  } else {
    const strings = values.get(key)?.strings ?? [];
    strings.push(text);
    values.set(key, { key, kind: "strings", bool: false, text: "", strings });
  }
}

/** 負数は option の綴りと区別する。数字 1 文字の別名を宣言した階層では option として扱う。 */
function isNegativeNumber(level: Level, arg: string): boolean {
  if (!/^-(\d+|\d*\.\d+)(e[+-]?\d+)?$/.test(arg)) return false;
  for (let l: Level | undefined = level; l; l = l.parent) {
    if (l.options.some((o) => o.names.some((name) => /^-\d$/.test(name)))) return false;
  }
  return true;
}

/**
 * この段の option を取り除き、位置引数と、最初の未知の option 以降の残りに分ける。
 * 残りは子の段が読み直す。version と値の不足は、見つけた時点で結果になる。
 */
function scan(level: Level, args: string[], version: string, positional: boolean): ParsedCommand | { operands: string[]; rest: string[] } {
  const queue = [...args];
  const operands: string[] = [];
  const rest: string[] = [];
  let target = operands;
  // value_name が ... で終わる反復の option は、子と位置引数の無い段では次の option の手前までの値を取る（commander と同じ）。
  const takesMany = level.children.length === 0 && (level.fallback ?? level).args.length === 0;
  let gathering: LevelOption | undefined;
  for (let arg = queue.shift(); arg !== undefined; arg = queue.shift()) {
    if (arg === "--") {
      if (target === rest) rest.push(arg);
      target.push(...queue);
      break;
    }
    const dashed = arg.length > 1 && arg.startsWith("-");
    if (gathering && (!dashed || isNegativeNumber(level, arg))) { store(level, gathering, arg); continue; }
    gathering = undefined;
    if (dashed) {
      // 綴りの全体、短い綴りの連結（-abc、-w80）、--name=value の順に照らす。
      const equals = arg.indexOf("=");
      let option = findOption(level, arg);
      let attached: string | undefined;
      if (!option && arg.length > 2 && arg[1] !== "-") {
        option = findOption(level, arg.slice(0, 2));
        attached = arg.slice(2);
        if (option && option.kind !== "value") queue.unshift("-" + attached);
      } else if (!option && equals > 2) {
        option = findOption(level, arg.slice(0, equals));
        attached = arg.slice(equals + 1);
        if (option?.kind !== "value") option = undefined;
      }
      if (option) {
        if (option.kind === "version") return outcome(level, "version", version + "\n");
        const text = option.kind === "value" ? attached ?? queue.shift() : "";
        if (text === undefined) return usageError(level, "optionMissingArgument", `option '${option.flags}' argument missing`);
        store(level, option, text);
        if (attached === undefined && takesMany && option.repeatable && /\w\.\.\.>$/.test(option.flags)) gathering = option;
        continue;
      }
      if (subcommands(level).length > 0 || !isNegativeNumber(level, arg)) target = rest;
    }
    // 子にも同じ綴りの option がある program では、子の名前以降を子に任せる。
    if (positional && operands.length === 0 && rest.length === 0) {
      if (findCommand(level, arg)) {
        operands.push(arg);
        rest.push(...queue);
        break;
      }
      if (arg === "help" && hasHelpCommand(level)) {
        operands.push(arg, ...queue);
        break;
      }
      if (level.fallback) {
        rest.push(arg, ...queue);
        break;
      }
    }
    target.push(arg);
  }
  return { operands, rest };
}

function run(level: Level, given: string[]): ParsedCommand {
  let top = level;
  while (top.parent?.parent) top = top.parent;
  const inheritedOf = (l: Level): Set<string> => new Set(l.options.filter((o) => o.inherited).map((o) => o.key));
  const inherited = inheritedOf(top);
  const supplied = [...top.values.values()].filter((e) => inherited.has(e.key));
  const own = inheritedOf(level);
  return {
    ...outcome(level, "action", ""),
    args: level.args.map(({ variadic }, i) => {
      const value = given[i];
      return variadic
        ? { kind: "strings", value: "", values: given.slice(i) }
        : { kind: value === undefined ? "none" : "string", value: value ?? "", values: [] };
    }),
    opts: [...level.values.values()].filter((e) => !own.has(e.key)),
    // The values collected before the name of a command stay, for the program to see an option given on both sides of it.
    globals: [...(top.parent?.values.values() ?? [])].filter((e) => e.kind === "strings" || !supplied.some((s) => s.key === e.key)).concat(supplied),
  };
}

function parseLevel(level: Level, operands: string[], args: string[], version: string, positional: boolean): ParsedCommand {
  const scanned = scan(level, args, version, positional);
  if ("kind" in scanned) return scanned;
  const given = [...operands, ...scanned.operands];
  const { rest } = scanned;
  const command = findCommand(level, given[0]);
  if (command) return parseLevel(command, given.slice(1), rest, version, false);
  if (given[0] === "help" && hasHelpCommand(level)) {
    const topic = given[1] ? findCommand(level, given[1]) : level;
    return topic ? outcome(topic, "help", helpText(topic)) : commandNeeded(level);
  }
  if (rest.some((arg) => level.help.includes(arg))) return outcome(level, "help", helpText(level));
  if (level.fallback) return parseLevel(level.fallback, given, rest, version, false);
  if (level.children.length > 0) {
    if (given.length > 0) return usageError(level, "unknownCommand", "unknown command" + similarCommands(level, given[0]!));
    if (rest.length === 0) return commandNeeded(level);
  }
  if (rest.length > 0) return usageError(level, "unknownOption", "unknown option" + similarOptions(level, rest[0]!));
  const missing = level.args.find((a, i) => a.required && given[i] === undefined);
  if (missing) return usageError(level, "missingArgument", `missing required argument '${missing.name}'`);
  if (given.length > level.args.length && !level.args.at(-1)?.variadic) {
    return usageError(level, "excessArguments", "too many arguments");
  }
  return level.action ? run(level, given) : outcome(level, "none", "");
}

export function parseCommand(input: RuntimeInput, version: string, argv: string[]): ParsedCommand {
  const levels: Level[] = [];
  /** handler の option と位置引数を登録する段。 */
  const receiver = (node: number): Level => levels[node]!.fallback ?? levels[node]!;
  const parser = bindParser({
    AddCommand({ node, parent, name, description, action, hasChildren, commandId, longHelp }) {
      const above = levels[parent];
      const split = action !== "" && (above === undefined || hasChildren);
      const level: Level = {
        node, name, description, parent: above, action: action !== "" && !split, fallback: undefined, children: [],
        help: longHelp ? ["--help"] : above?.help ?? ["-h", "--help"], options: [], args: [], values: new Map(),
      };
      if (split) {
        level.fallback = {
          ...level, name: above ? name : commandId.split(".").at(-1)!, description: "", parent: level, action: true,
          children: [], options: [], args: [], values: new Map(),
        };
      }
      levels.push(level);
      above?.children.push(level);
    },
    AddOption(option) {
      const names = option.flags.split(" <")[0]!.split(", ");
      const target = option.global ? levels[0]! : receiver(option.node);
      target.options.push({ ...option, names, inherited: false });
      if (!input.positional || !option.global) return;
      for (const child of subcommands(target)) {
        if (child !== levels[option.shadowedAt]) child.options.push({ ...option, names, inherited: true });
      }
    },
    AddArgument(argument) {
      receiver(argument.node).args.push(argument);
    },
    Parse(args) {
      return parseLevel(levels[0]!, [], args, version, input.positional);
    },
  });
  parser.registerCommands(input.commands);
  parser.registerOptions(input.options);
  parser.registerArguments(input.args);
  return parser.parse(argv, version);
}
