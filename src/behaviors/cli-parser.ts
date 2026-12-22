import { behavior, leaf, type Int } from "behavior-contracts";
import type { Argument, Entry } from "./cli-program.js";

// buildProgramModel が親から子の順で決めた登録列。node は列内の位置。
// 各 program に閉じたライブラリの参照と action は Leaf の外へ渡さない。
export interface CommandRegistration {
  node: Int;
  /** root は -1。 */
  parent: Int;
  path: string[];
  name: string;
  description: string;
  /** "" はグループ、"command" は契約のコマンド、"extract" は組み込み。 */
  action: string;
  commandId: string;
  hasChildren: boolean;
  /** 契約に -h があるため help は --help のみ。 */
  longHelp: boolean;
}

export interface OptionRegistration {
  node: Int;
  /** root の global option と、空 path で実行するコマンドの option を区別する。 */
  global: boolean;
  /** 同じ綴りを優先する組み込みコマンドの node。衝突なしは -1。 */
  shadowedAt: Int;
  key: string;
  flags: string;
  short: string;
  long: string;
  /** flag, negate, value, version。宣言名 no-* の flag と否定形は別。 */
  kind: string;
  repeatable: boolean;
  numeric: boolean;
  /** 既定値は説明にのみ反映する。値の適用は解析後に行う。 */
  description: string;
}

export interface ArgumentRegistration {
  node: Int;
  name: string;
  required: boolean;
  variadic: boolean;
  numeric: boolean;
  description: string;
}

export interface Registered {
  node: Int;
}

/** ライブラリが受理した明示値。未指定の option は含めない。 */
export interface ParsedCommand {
  node: Int;
  /** action, help, version, usageError, none。 */
  kind: string;
  args: Argument[];
  opts: Entry[];
  /** 明示した global option のみ。祖先との合成は契約側で行う。 */
  globals: Entry[];
  /** 公開 API で分類できない構文エラーは commander.usageError。 */
  errorCode: string;
  /** help、version、または入力値を含まない診断。 */
  message: string;
}

// 各言語でバインドする同期の Leaf。解析まで handler は実行しない。
export class Parser {
  @leaf static AddCommand(command: CommandRegistration): Registered { throw new Error("AddCommand"); }
  @leaf static AddOption(option: OptionRegistration): Registered { throw new Error("AddOption"); }
  @leaf static AddArgument(argument: ArgumentRegistration): Registered { throw new Error("AddArgument"); }
  @leaf static Parse(argv: string[], version: string): ParsedCommand { throw new Error("Parse"); }
}

// 依存する登録を並列にしない。呼び出し順は commands、options、arguments、parse。
// argv は実行ファイル名とスクリプト名を除いた配列。
export class CliParser {
  @behavior static registerCommands(commands: CommandRegistration[]): Registered[] {
    return commands.map(command => Parser.AddCommand(command));
  }

  @behavior static registerOptions(options: OptionRegistration[]): Registered[] {
    return options.map(option => Parser.AddOption(option));
  }

  @behavior static registerArguments(args: ArgumentRegistration[]): Registered[] {
    return args.map(argument => Parser.AddArgument(argument));
  }

  @behavior static parse(argv: string[], version: string): ParsedCommand {
    return Parser.Parse(argv, version);
  }
}
