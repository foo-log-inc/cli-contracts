import { behavior, type Int } from "behavior-contracts";

// The behaviors of a generated command line program, declared once and
// generated into the runtime of each language (`bc generate`, `npm run
// bc:generate`). A behavior is a pure function: it reads and writes no stream,
// starts no process and reads no clock. Everything a contract alone decides is
// computed when the program is generated and passed in as an input value.
//
// Lengths and characters are Unicode code points in every language.

// ─── input check (enum) ─────────────────────────────────────────────

/** An option with an enum, and the values the invocation gave it. */
export interface ChoiceCheck {
  /** The option's flags as the help writes them (`-F, --format <format>`). */
  flags: string;
  /** The values the contract allows. */
  choices: string[];
  /** The values given, as strings; none when the option was not given. */
  given: string[];
}

// ─── input check (pattern, an argument's enum, constraints, files) ──

/** The code points from `lo` to `hi` (each one code point), both included. */
export interface CharRange {
  lo: Int;
  hi: Int;
}

/** A state of the automaton of a pattern: it reads one code point. */
export interface PatternState {
  /** The code points it reads: those in `ranges`, or, when `negate`, those in none of them. */
  ranges: CharRange[];
  negate: boolean;
  /** The states the automaton is in once the state has read a code point: when more follow, and at the end of the value. */
  next: Int[];
  nextAtEnd: Int[];
}

/**
 * The pattern of a schema (a regular expression of ECMA-262, matched over code
 * points), as the automaton the generator compiles it into
 * (src/generators/pattern.ts). A value matches when a part of it does, as
 * `RegExp.prototype.test` decides. A list of states holds indexes of `states`,
 * and `accept` (the number of states) once a match has been found.
 */
export interface PatternSpec {
  /** The pattern as the contract writes it. */
  source: string;
  states: PatternState[];
  accept: Int;
  /** The states before the first code point of a value, and those of the empty value. */
  first: Int[];
  firstEmpty: Int[];
  /** The states a match that starts after the first code point begins in: when more follow, and at the end of the value. */
  later: Int[];
  laterAtEnd: Int[];
}

/** The values of an option or an argument checked against its schema's pattern and numeric range, or an argument's enum. */
interface ValueCheck {
  /** What the message names: `option '<flags>' argument` or `argument '<name>'`. */
  label: string;
  hasChoices: boolean;
  choices: string[];
  /** The schema's pattern: none, or one. */
  patterns: PatternSpec[];
  /**
   * A value is an integer (`integer`) or a number (`number`) in decimal, at
   * least `minimum`, at most `maximum`, above `exclusiveMinimum` and below
   * `exclusiveMaximum` (numbers in decimal; "" when the schema declares none).
   */
  integer: boolean;
  number: boolean;
  minimum: string;
  maximum: string;
  exclusiveMinimum: string;
  exclusiveMaximum: string;
  given: string[];
}

/** 値は 0.<significand> × 10^order。先頭のゼロを除き、ゼロは符号なしの空列で表す。 */
interface Magnitude {
  valid: boolean;
  negative: boolean;
  significand: string;
  order: Int;
}

interface Decimal {
  phase: string;
  digits: string;
  order: Int;
  exponent: Int;
  minusExponent: boolean;
}

/** A name a constraint lists: an option (`argument` is -1) or the argument at the position `argument`. */
export interface ConstraintMember {
  /** The key of the option's value; "" for an argument. */
  key: string;
  /** The option's flags as the help writes them; "" for an argument. */
  flags: string;
  argument: Int;
  /** The argument's name; "" for an option. */
  name: string;
}

/**
 * A constraint of a command: `mutuallyExclusive` (at most one of the members is
 * given), `requiredOneOf` (at least one is) or `requiredTogether` (all or none are);
 * or `givenOnce`, the options that take one value, each of which the invocation gives once at most.
 */
export interface ConstraintSpec {
  kind: string;
  members: ConstraintMember[];
}

/** The error of a constraint the invocation breaks: commander's code and the message; both "" when it breaks none. */
interface Violation {
  code: string;
  message: string;
}

/** A file an invocation names that must exist before its command runs, and the message of an invocation that names one that does not. */
export interface FileCheck {
  path: string;
  message: string;
}

/** A text built from the items of a list read so far, and the position of the item read next. */
interface Indexed {
  index: Int;
  text: string;
}

/** The files of the arguments read so far, and the position of the argument read next. */
interface ArgumentFiles {
  index: Int;
  files: FileCheck[];
}

/** The checks of the arguments read so far, and the position of the argument read next. */
interface ArgumentChecks {
  index: Int;
  checks: ValueCheck[];
}

/** The states of a pattern's automaton after the code points read so far, and whether it has found a match. */
interface Run {
  index: Int;
  found: boolean;
  states: Int[];
}

/** The states a step reaches, and the position of the state read next. */
interface Stepped {
  index: Int;
  states: Int[];
}

// ─── extract ────────────────────────────────────────────────────────

/** A command of the embedded contract, as JSON at its depth. */
export interface ExtractCommand {
  id: string;
  text: string;
}

/** A command set of the embedded contract: its entries before and after `commands`, and its commands. */
export interface ExtractSet {
  id: string;
  /** The set's JSON key, `    "<id>": `. */
  key: string;
  before: string[];
  after: string[];
  commands: ExtractCommand[];
}

/**
 * The output of the built-in extract command, computed from the embedded
 * contract when the program is generated. `filterHead + commandSets +
 * filterTail` is the document filtered to the commands given.
 */
export interface ExtractSpec {
  yamlWithMeta: string;
  yamlWithoutMeta: string;
  jsonWithMeta: string;
  jsonWithoutMeta: string;
  filterHead: string;
  filterTail: string;
  sets: ExtractSet[];
}

/** What the extract command writes and the exit code. */
export interface ExtractResult {
  stdout: string;
  stderr: string;
  exitCode: Int;
}

// ─── policy ─────────────────────────────────────────────────────────
//
// The effects a contract declares are computed into entries when the program is
// generated (`source` included); the derivation selects and orders them. An
// entry that has no value for a field holds null there.

/** A read of a command or an option, as the derived policy lists it. */
export interface ReadEffect {
  /** `semantic` (declared by effects) or `option-file` (an option's file contract). */
  kind: string;
  option: string | null;
  path: string | null;
  target: string | null;
  description: string | null;
  source: string;
}

/** A write of a command or an option, as the derived policy lists it. */
export interface WriteEffect {
  kind: string;
  option: string | null;
  path: string | null;
  mode: string | null;
  target: string | null;
  description: string | null;
  overwrite: boolean | null;
  destructive: boolean | null;
  idempotent: boolean | null;
  idempotencyKey: string | null;
  idempotentNote: string | null;
  source: string;
}

/** A network effect declared as an object, as the derived policy lists it. */
export interface NetworkEffect {
  description: string | null;
  domains: string[] | null;
  idempotent: boolean | null;
  idempotencyKey: string | null;
  idempotentNote: string | null;
  source: string;
}

/** The effects a command or an option declares. */
export interface EffectsDef {
  riskLevel: string;
  /** The rank of `riskLevel` (low 0, medium 1, high 2, critical 3). */
  riskRank: Int;
  /** The source's explicit requires_confirmation, or else whether its own risk level is high or above. */
  confirmation: boolean;
  reads: ReadEffect[];
  writes: WriteEffect[];
  /** The source declares network access (true, or an object). */
  network: boolean;
  /** The network effect as an object: none, or one. */
  networkEffects: NetworkEffect[];
  /** The execution mode; null when none is declared. */
  executionMode: string | null;
}

/** An option of a command, as the policy derivation reads it. */
export interface OptionDef {
  name: string;
  /** The key the option's value is kept under (`dry-run` is `dryRun`). */
  key: string;
  /** The option's schema type is boolean. */
  isBoolean: boolean;
  repeatable: boolean;
  /** What the option's file contract reads and writes, each without the path, which the invocation gives. */
  fileReads: ReadEffect[];
  fileWrites: WriteEffect[];
  effects: EffectsDef;
}

/** The parts of a command's contract its policy is derived from. */
export interface PolicyDef {
  effects: EffectsDef;
  options: OptionDef[];
  /** The names of the environment variables marked sensitive, in the contract's order. */
  secrets: string[];
}

/** An option value an invocation gave; an option it did not give has none. */
export interface OptionValue {
  /** `bool`, `string` or `strings`. */
  kind: string;
  bool: boolean;
  /** The value of a string option; null for the others. */
  string: string | null;
  strings: string[];
}

/** The policy of a command. `network` and `requiresSecrets` are listed only when not empty, `executionMode` when set. */
export interface DerivedPolicy {
  riskLevel: string;
  requiresConfirmation: boolean;
  idempotent: boolean;
  sideEffects: string[];
  reads: ReadEffect[];
  writes: WriteEffect[];
  network: NetworkEffect[];
  /** The execution mode; null when none is declared. */
  executionMode: string | null;
  requiresSecrets: string[];
}

export interface Introspection {
  command: string;
  activeOptions: string[];
  policy: DerivedPolicy;
}

/** One source of effects of a derivation: the command, or an active option. */
interface Source {
  fileReads: ReadEffect[];
  fileWrites: WriteEffect[];
  effects: EffectsDef;
}

/** What the derivation has collected from the sources read so far. */
interface Collected {
  riskLevel: string;
  riskRank: Int;
  confirmation: boolean;
  sideEffects: string[];
  reads: ReadEffect[];
  writes: WriteEffect[];
  network: NetworkEffect[];
  /** The execution mode; null when none is declared. */
  executionMode: string | null;
}

// ─── exit ───────────────────────────────────────────────────────────

/** An exit a command declares. */
export interface DeclaredExit {
  code: Int;
  /** The exit declares what the command writes to stdout. */
  stdout: boolean;
  /** The exit declares what the command writes to stderr. */
  stderr: boolean;
  /** The format the exit declares for stderr (`text`, `json`, ...); "" when it declares none. */
  stderrFormat: string;
}

interface ExitFlags {
  stdout: boolean;
  stderr: boolean;
  text: boolean;
}

/** What a handler ended with: the exit code and, for a failure, the error's code and message. */
export interface HandlerOutcome {
  exitCode: Int;
  /** "" when the handler produced its result. */
  errorCode: string;
  message: string;
}

/** Where, and in which format, the outcome is written, and the exit code. */
export interface ResolvedExit {
  /** `stdout`, `stderr`, or `none` (the exit declares no stdout). */
  stream: string;
  /** `json`, `yaml` or `text`. */
  format: string;
  exitCode: Int;
}


// ─── invocation ─────────────────────────────────────────────────────

/** An option of a command, as the parsing reads it. */
export interface OptionSpec {
  /** The flags as the help writes them (`-F, --format <format>`). */
  flags: string;
  /** The key the option's value is kept under (`--dry-run` is `dryRun`; `--no-color` is `color`). */
  key: string;
  /** The option has an enum: the values its contract allows are `choices`. */
  hasChoices: boolean;
  choices: string[];
  /** The pattern its schema declares: none, or one. */
  patterns: PatternSpec[];
  /** A value the invocation gives names a file that must exist (the contract's `file.exists`). */
  mustExist: boolean;
  /**
   * Its schema's type is `integer` or `number`: a value is an integer or a
   * number in decimal, at least `minimum`, at most `maximum`, above
   * `exclusiveMinimum` and below `exclusiveMaximum` ("" when the schema
   * declares none).
   */
  integer: boolean;
  number: boolean;
  minimum: string;
  maximum: string;
  exclusiveMinimum: string;
  exclusiveMaximum: string;
  /** The invocation must give the option (the contract's `required`): it has no value once the options are read. */
  mandatory: boolean;
}

/** An argument of a command. */
export interface ArgumentSpec {
  name: string;
  required: boolean;
  variadic: boolean;
  /** The argument has an enum: the values its contract allows are `choices`. */
  hasChoices: boolean;
  choices: string[];
  /** The pattern its schema declares: none, or one. */
  patterns: PatternSpec[];
  /** A value the invocation gives names a file that must exist (the contract's `file.exists`). */
  mustExist: boolean;
  /**
   * Its schema's type is `integer` or `number`: a value is an integer or a
   * number in decimal, at least `minimum`, at most `maximum`, above
   * `exclusiveMinimum` and below `exclusiveMaximum` ("" when the schema
   * declares none).
   */
  integer: boolean;
  number: boolean;
  minimum: string;
  maximum: string;
  exclusiveMinimum: string;
  exclusiveMaximum: string;
}

/** An option value: `bool` (the `bool` field), `string` (`text`) or `strings` (`strings`). */
export interface Entry {
  key: string;
  kind: string;
  bool: boolean;
  text: string;
  strings: string[];
}

export interface NodeSpec {
  name: string;
  options: OptionSpec[];
  /** The option values before parsing (the defaults), in the order commander holds them. */
  initial: Entry[];
  arguments: ArgumentSpec[];
  /** What the command runs: `command` (a contract command), `extract` (the built-in extract command) or "". */
  action: string;
  commandId: string;
  /** The command takes `--adapter` and `--show-prompt`. */
  llm: boolean;
  /** The command has `--introspect`. */
  introspect: boolean;
  /** The constraints the contract declares for the command, in the order they are checked. */
  constraints: ConstraintSpec[];
}

/** An argument as a handler receives it: `kind` is `string` (`value`), `strings` (`values`, for a variadic one) or `none` (an optional one not given). */
export interface Argument {
  kind: string;
  value: string;
  values: string[];
}

/**
 * What an invocation comes to.
 *
 * - `run`: run the command `commandId` with `args`, `opts` and `globals` (`showPrompt`: write the prompt it returns),
 *   once the files in `files` are found to exist (the `checkFiles` behavior).
 * - `introspect`: write the policy the command `commandId` derives (`--introspect`) from `globals`.
 * - `extract`: run the built-in extract command with `args` and `opts`.
 * - `help`, `version`: write `stdout` or `stderr`, and exit with `exitCode`.
 * - `usageError`: the invocation is rejected at the command `commandName` (`commandId` when it is a contract command)
 *   with `errorCode` (commander's code) and `message`; without a handler for it, write `stderr` and exit with `exitCode`.
 *   A command that has subcommands, invoked without one, is rejected with `commander.help` and its help as the message.
 * - `none` は子の指定漏れとして usageError に変換する。
 */
export interface Invocation {
  kind: string;
  commandId: string;
  commandName: string;
  args: Argument[];
  /** The option values of the command. */
  opts: Entry[];
  /** The option values of the command and its ancestors (an ancestor's value replaces the command's). */
  globals: Entry[];
  showPrompt: boolean;
  stdout: string;
  stderr: string;
  exitCode: Int;
  errorCode: string;
  message: string;
  /** For `run`: the files the invocation names that must exist before the command runs, in the order they are checked. */
  files: FileCheck[];
}

export class CliProgram {
  /**
   * The message of an invalid argument for the first option given a value
   * outside the values its contract allows; "" when every value is allowed. The
   * message does not repeat the value, which may be anything (a secret given in
   * the wrong place included). The checks are in the order the program tests
   * them: the command's ancestors first, then the command, each with its
   * options in the contract's order.
   */
  private static _checkChoices(checks: ChoiceCheck[]): string {
    return checks.reduce<string>(
      (found, c) =>
        found !== ""
          ? found
          : c.given.some((v) => !c.choices.includes(v))
            ? "error: option '" + c.flags + "' argument is invalid. Allowed choices are " + c.choices.join(", ") + "."
            : "",
      "",
    );
  }

  /**
   * The first value outside an argument's enum, that does not match its
   * pattern, or that is not an integer or a number in its range, as the
   * message of an invalid argument; "" when every value is valid. The message
   * does not repeat the value, which may be anything (a secret given in the
   * wrong place included). The checks are in the order the program tests them:
   * the options of the command's ancestors, then of the command, then the
   * command's arguments; the values of a check are tested against its enum
   * first, then its pattern, then its numeric range.
   */
  private static _checkValues(checks: ValueCheck[]): string {
    return checks.reduce<string>(
      (found, c) =>
        found !== ""
          ? found
          : c.hasChoices && c.given.some((v) => !c.choices.includes(v))
            ? "error: " + c.label + " is invalid. Allowed choices are " + c.choices.join(", ") + "."
            : this._orElse(
                c.patterns.reduce<string>(
                  (m, p) =>
                    m === "" && c.given.some((v) => !this._matches(p, v))
                      ? "error: " + c.label + " is invalid. It must match the pattern '" + p.source + "'."
                      : m,
                  "",
                ),
                this._numericMessage(c),
              ),
      "",
    );
  }

  /** The first of two messages that is not "". */
  private static _orElse(first: string, second: string): string {
    return first !== "" ? first : second;
  }

  /**
   * The message of the values of an integer or a number: one that is not an
   * integer in decimal (`-?[0-9]+`) or a number as JSON writes one
   * (`-?[0-9]+(\.[0-9]+)?([eE][+-]?[0-9]+)?`), then one
   * below the minimum, at or below the exclusive minimum, above the maximum, at
   * or above the exclusive maximum; "" when every value is in range, or the
   * check is not of an integer or a number. The bounds are numbers in decimal;
   * the values are compared exactly, whatever their number of digits and their
   * exponent.
   */
  private static _numericMessage(c: ValueCheck): string {
    return !c.integer && !c.number
      ? ""
      : this._rangeMessage(c, c.given.map((v) => this._magnitude(v, c.integer)));
  }

  /**
   * The message of the first bound a value breaks, in the order: the minimum,
   * the exclusive minimum, the maximum, the exclusive maximum; "" when none
   * does. Each value (`values`) and each bound is read once.
   */
  private static _rangeMessage(c: ValueCheck, values: Magnitude[]): string {
    return values.some((v) => !v.valid)
      ? "error: " + c.label + " is invalid. " + (c.integer ? "Expected an integer." : "Expected a number.")
      : this._orElse(
          this._orElse(
            c.minimum === "" ? "" : this._boundMessage(c.label, values, c.minimum, [-1 as Int], "at least "),
            c.exclusiveMinimum === "" ? "" : this._boundMessage(c.label, values, c.exclusiveMinimum, [-1 as Int, 0 as Int], "more than "),
          ),
          this._orElse(
            c.maximum === "" ? "" : this._boundMessage(c.label, values, c.maximum, [1 as Int], "at most "),
            c.exclusiveMaximum === "" ? "" : this._boundMessage(c.label, values, c.exclusiveMaximum, [0 as Int, 1 as Int], "less than "),
          ),
        );
  }

  /**
   * The message of a bound (in decimal; "" when the schema declares none) when
   * the order of a value to it (-1 below, 0 equal, 1 above) is one of
   * `breaks`; "" otherwise.
   */
  private static _boundMessage(label: string, values: Magnitude[], bound: string, breaks: Int[], expected: string): string {
    // cli-model の境界値は指数と不要な先頭ゼロのない十進表記。非負整数は桁列をそのまま使う。
    const b: Magnitude = bound.startsWith("-") || bound.indexOf(".") >= 0
      ? this._magnitude(bound, false)
      : { valid: true, negative: false, significand: bound === "0" ? "" : bound, order: [...bound].length as Int };
    return values.some((x) => breaks.includes(this._compareNumbers(x, b)))
      ? "error: " + label + " is invalid. Expected " + expected + bound + "."
      : "";
  }

  /** 符号、整数部、小数部、指数を一度に読み、各部が数字で終わったときだけ受理する。 */
  private static _magnitude(v: string, integer: boolean): Magnitude {
    const n: Decimal = [...v].reduce<Decimal>(
      (s, ch) => s.phase === "invalid" ? s : this._readDecimal(s, ch, ch.codePointAt(0) as Int, integer),
      { phase: "start", digits: "", order: 0 as Int, exponent: 0 as Int, minusExponent: false },
    );
    return {
      valid: n.phase === "whole" || n.phase === "fraction" || n.phase === "exponent",
      negative: n.digits !== "" && v.startsWith("-"),
      significand: n.digits,
      order: (n.minusExponent ? n.order - n.exponent : n.order + n.exponent) as Int,
    };
  }

  private static _readDecimal(s: Decimal, ch: string, point: Int, integer: boolean): Decimal {
    const p: string = s.phase;
    const numeric: boolean = "0123456789".indexOf(ch) >= 0;
    const fraction: boolean = p === "dot" || p === "fraction";
    const power: boolean = p === "e" || p === "sign" || p === "exponent";
    // 整数部では先頭ゼロを除く桁数を加え、小数部では先頭ゼロの数を引く。
    const leadingZero: boolean = s.digits === "" && ch === "0";
    // 先頭のゼロを除いて10桁以上の指数は、従来どおり絶対値を 10^9 に丸める。
    return {
      phase: numeric ? (power ? "exponent" : fraction ? "fraction" : "whole")
        : p === "start" && ch === "-" ? "minus"
        : !integer && p === "whole" && ch === "." ? "dot"
        : !integer && (p === "whole" || p === "fraction") && (ch === "e" || ch === "E") ? "e"
        : p === "e" && (ch === "+" || ch === "-") ? "sign" : "invalid",
      digits: numeric && !power && !leadingZero ? s.digits + ch : s.digits,
      order: (!numeric || power || fraction !== leadingZero ? s.order : fraction ? s.order - 1 : s.order + 1) as Int,
      exponent: (numeric && power ? (s.exponent >= 100000000 ? 1000000000 : s.exponent * 10 + (point - 48)) : s.exponent) as Int,
      minusExponent: s.minusExponent || (p === "e" && ch === "-"),
    };
  }

  /** The order of two numbers, as their magnitudes: -1 when `x` is less than `y`, 0 when equal, 1 when greater. */
  private static _compareNumbers(x: Magnitude, y: Magnitude): Int {
    const order: Int = x.significand === "" ? (y.significand === "" ? (0 as Int) : (-1 as Int))
      : y.significand === "" ? (1 as Int)
      : x.order < y.order ? (-1 as Int)
      : x.order > y.order ? (1 as Int)
      : x.significand === y.significand ? (0 as Int)
      : this._compareDigits([...x.significand], [...y.significand]);
    return x.negative !== y.negative ? (x.negative ? (-1 as Int) : (1 as Int)) : x.negative ? ((0 - order) as Int) : order;
  }

  /** 仮数の桁を左から比較し、短い方の末尾をゼロ（U+0030）で補う。 */
  private static _compareDigits(x: string[], y: string[]): Int {
    const diff: Int = (x.length >= y.length ? x : y).reduce<{ index: Int; diff: Int }>(
      (r, _) => r.diff !== 0 ? r : {
        index: (r.index + 1) as Int,
        diff: (this._point(x[r.index] ?? "0") - this._point(y[r.index] ?? "0")) as Int,
      },
      { index: 0 as Int, diff: 0 as Int },
    ).diff;
    return diff < 0 ? (-1 as Int) : diff > 0 ? (1 as Int) : (0 as Int);
  }

  /** The message of the first option of a command the invocation must give and that has no value; "" when none. */
  private static _mandatoryOf(node: NodeSpec, values: Entry[]): string {
    return node.options.reduce<string>(
      (found, o) =>
        found !== "" || !o.mandatory || values.some((x) => x.key === o.key)
          ? found
          : "error: required option '" + o.flags + "' not specified",
      "",
    );
  }

  /**
   * Whether a part of the value matches the pattern (`RegExp.prototype.test`):
   * the automaton reads the value's code points, a match being able to start
   * before each of them and at the end.
   */
  private static _matches(p: PatternSpec, value: string): boolean {
    const chars: Int[] = [...value].map((c) => c.codePointAt(0) as Int);
    const last: Int = (chars.length - 1) as Int;
    const end: Run = chars.reduce<Run>(
      (run, c) => ({
        index: (run.index + 1) as Int,
        found: run.found || run.states.includes(p.accept),
        states: this._union(
          this._step(p, run.states, c, run.index === last),
          run.index === last ? p.laterAtEnd : p.later,
        ),
      }),
      { index: 0 as Int, found: false, states: last < 0 ? p.firstEmpty : p.first },
    );
    return end.found || end.states.includes(p.accept);
  }

  /** The states the automaton reaches from `states` by reading the code point `c`; `atEnd` when `c` is the value's last. */
  private static _step(p: PatternSpec, states: Int[], c: Int, atEnd: boolean): Int[] {
    return p.states.reduce<Stepped>(
      (acc, s) => ({
        index: (acc.index + 1) as Int,
        states: states.includes(acc.index) && this._reads(s, c) ? this._union(acc.states, atEnd ? s.nextAtEnd : s.next) : acc.states,
      }),
      { index: 0 as Int, states: [] },
    ).states;
  }

  /** Whether a state of an automaton reads the code point `c`. */
  private static _reads(s: PatternState, point: Int): boolean {
    return s.negate !== s.ranges.some((r) => point >= r.lo && point <= r.hi);
  }

  private static _point(c: string): Int {
    return [...c].reduce<Int>((_, ch) => ch.codePointAt(0) as Int, 0 as Int);
  }

  /** The states of `a`, and those of `b` that `a` does not hold. */
  private static _union(a: Int[], b: Int[]): Int[] {
    return b.reduce<Int[]>((u, x) => (u.includes(x) ? u : [...u, x]), a);
  }

  /**
   * The first constraint of a command the invocation breaks, by the members it
   * gives (`given`: the keys of the options given to the command and its
   * ancestors; `args`: the command's arguments): at most one member of a
   * `mutuallyExclusive` constraint, at least one of a `requiredOneOf`, and all
   * or none of a `requiredTogether`.
   */
  private static _violated(node: NodeSpec, given: string[], args: Argument[]): Violation {
    return node.constraints.reduce<Violation>(
      (v, c) =>
        v.message !== ""
          ? v
          : this._violation(
              c,
              c.members.filter((m) => this._supplied(m, given, args)),
              c.members.filter((m) => !this._supplied(m, given, args)),
            ),
      { code: "", message: "" },
    );
  }

  /** The error of a constraint, by the members the invocation gives (`supplied`) and those it does not (`missing`). */
  private static _violation(c: ConstraintSpec, supplied: ConstraintMember[], missing: ConstraintMember[]): Violation {
    return c.kind === "mutuallyExclusive" && supplied.length > 1
      ? {
          code: "commander.conflictingOption",
          message:
            "error: " +
            this._memberLabel(supplied[0] ?? this._noMember()) +
            " cannot be used with " +
            this._memberLabel(supplied[1] ?? this._noMember()),
        }
      : c.kind === "requiredOneOf" && supplied.length === 0
        ? { code: "commander.missingMandatoryOptionValue", message: "error: " + this._either(c.members) + " is required" }
        : c.kind === "requiredTogether" && supplied.length > 0 && missing.length > 0
          ? {
              code: "commander.missingMandatoryOptionValue",
              message:
                "error: " +
                this._memberLabel(supplied[0] ?? this._noMember()) +
                " cannot be used without " +
                this._memberLabel(missing[0] ?? this._noMember()),
            }
          : { code: "", message: "" };
  }

  /** Whether the invocation gives a constraint's member: the option, or a value of the argument. */
  private static _supplied(m: ConstraintMember, given: string[], args: Argument[]): boolean {
    return m.argument < 0 ? given.includes(m.key) : this._argValues(args, m.argument).length > 0;
  }

  /** How a message names a constraint's member. */
  private static _memberLabel(m: ConstraintMember): string {
    return m.argument < 0 ? "option '" + m.flags + "'" : "argument '" + m.name + "'";
  }

  /** The members, as `a`, `a or b`, `a, b or c`. */
  private static _either(members: ConstraintMember[]): string {
    return members.reduce<Indexed>(
      (acc, m) => ({
        index: (acc.index + 1) as Int,
        text:
          acc.index === 0
            ? this._memberLabel(m)
            : acc.text + (acc.index === members.length - 1 ? " or " : ", ") + this._memberLabel(m),
      }),
      { index: 0 as Int, text: "" },
    ).text;
  }

  /**
   * The invocation once it is known whether the files it names exist
   * (`present` holds, for each of `inv.files`, whether it exists): the first
   * that does not rejects the invocation as an invalid argument, before its
   * command runs. The message does not repeat the path.
   */
  @behavior
  static checkFiles(inv: Invocation, present: boolean[]): Invocation {
    const missing: string = inv.files.reduce<Indexed>(
      (acc, f) => ({
        index: (acc.index + 1) as Int,
        text: acc.text !== "" || (present[acc.index] ?? false) ? acc.text : f.message,
      }),
      { index: 0 as Int, text: "" },
    ).text;
    return missing === "" ? inv : this._rejected(inv.commandId, inv.commandName, "commander.invalidArgument", missing);
  }

  /**
   * The output of the built-in extract command: the contract's document, with
   * or without its metadata, or filtered to the commands whose ids are given
   * (a command's id, `<set>.<id>`, or the prefix of an id before a `.`).
   * The options are `all` and `includeMeta` (true when they hold a true value)
   * and `format` (`yaml` unless it holds a text).
   * `extractedAt` stands where the time of the invocation goes; the caller
   * replaces it. The program runs the command only when it is given ids or
   * `all` (the command's requiredOneOf rejects any other invocation before).
   */
  @behavior
  static extractDocument(spec: ExtractSpec, ids: string[], opts: Entry[]): ExtractResult {
    return {
      stdout: this._truthy(opts, "all")
        ? this._wholeDocument(spec, this._truthy(opts, "includeMeta"), this._truthy(opts, "format") ? this._textOf(opts, "format") : "yaml")
        : this._filteredDocument(spec, ids),
      stderr: "",
      exitCode: 0 as Int,
    };
  }

  /** The document of one of the four outputs, by format and metadata. */
  private static _wholeDocument(spec: ExtractSpec, includeMeta: boolean, format: string): string {
    return format === "json"
      ? includeMeta
        ? spec.jsonWithMeta
        : spec.jsonWithoutMeta
      : includeMeta
        ? spec.yamlWithMeta
        : spec.yamlWithoutMeta;
  }

  /** The document filtered to the commands whose ids are given, as JSON. */
  private static _filteredDocument(spec: ExtractSpec, ids: string[]): string {
    const sets: string[] = spec.sets.reduce<string[]>(
      (acc, set) =>
        set.commands.filter((c) => this._selected(ids, set.id, c.id)).length > 0
          ? [
              ...acc,
              set.key +
                "{\n" +
                [
                  ...set.before,
                  '      "commands": {\n' +
                    set.commands
                      .filter((c) => this._selected(ids, set.id, c.id))
                      .map((c) => c.text)
                      .join(",\n") +
                    "\n      }",
                  ...set.after,
                ].join(",\n") +
                "\n    }",
            ]
          : acc,
      [],
    );
    return spec.filterHead + (sets.length > 0 ? "{\n" + sets.join(",\n") + "\n  }" : "{}") + spec.filterTail;
  }

  /** Whether one of the ids selects the command. */
  private static _selected(ids: string[], setId: string, commandId: string): boolean {
    return ids.some((id) => id === commandId || id === setId + "." + commandId || commandId.startsWith(id + "."));
  }

  // ─── policy ───────────────────────────────────────────────────────

  /** The policy a command derives from the options an invocation gave. */
  @behavior
  static derivePolicy(def: PolicyDef, values: Record<string, OptionValue>): DerivedPolicy {
    return this._derive(def, values);
  }

  /**
   * The policy a command derives, with the names of the options that are active (`--introspect`).
   * The definitions keyed `<name>` are the command's arguments, which are not options.
   */
  @behavior
  static introspect(commandId: string, def: PolicyDef, values: Record<string, OptionValue>): Introspection {
    return {
      command: commandId,
      activeOptions: def.options.reduce<string[]>((acc, o) => (!o.key.startsWith("<") && this._active(o, values) ? [...acc, o.name] : acc), []),
      policy: this._derive(def, values),
    };
  }

  /** The kind of the value an invocation gave an option; "" when it gave none. */
  private static _kind(o: OptionDef, values: Record<string, OptionValue>): string {
    return values[o.key]?.kind ?? "";
  }

  /**
   * Whether an option is active: a boolean option when it is true, a repeatable
   * one when it was given a value, any other when it was given.
   */
  private static _active(o: OptionDef, values: Record<string, OptionValue>): boolean {
    return o.isBoolean
      ? this._kind(o, values) === "bool" && (values[o.key]?.bool ?? false)
      : o.repeatable
        ? this._kind(o, values) === "strings" && (values[o.key]?.strings ?? []).length > 0
        : this._kind(o, values) !== "";
  }

  /** The policy: the effects of the command and of each active option, collected in that order. */
  private static _derive(def: PolicyDef, values: Record<string, OptionValue>): DerivedPolicy {
    const first: Source = { fileReads: [], fileWrites: [], effects: def.effects };
    const sources: Source[] = def.options.reduce<Source[]>(
      (acc, o) =>
        this._active(o, values)
          ? [
              ...acc,
              {
                fileReads: o.fileReads.map<ReadEffect>((t) => ({
                  kind: t.kind,
                  option: t.option,
                  path: values[o.key]?.string ?? null,
                  target: t.target,
                  description: t.description,
                  source: t.source,
                })),
                fileWrites: o.fileWrites.map<WriteEffect>((t) => ({
                  kind: t.kind,
                  option: t.option,
                  path: values[o.key]?.string ?? null,
                  mode: t.mode,
                  target: t.target,
                  description: t.description,
                  overwrite: t.overwrite,
                  destructive: t.destructive,
                  idempotent: t.idempotent,
                  idempotencyKey: t.idempotencyKey,
                  idempotentNote: t.idempotentNote,
                  source: t.source,
                })),
                effects: o.effects,
              },
            ]
          : acc,
      [first],
    );
    const none: Collected = {
      riskLevel: "low",
      riskRank: 0 as Int,
      confirmation: false,
      sideEffects: [],
      reads: [],
      writes: [],
      network: [],
      executionMode: null,
    };
    const collected: Collected = sources.reduce<Collected>(
      (acc, s) => ({
        riskLevel: s.effects.riskRank > acc.riskRank ? s.effects.riskLevel : acc.riskLevel,
        riskRank: s.effects.riskRank > acc.riskRank ? s.effects.riskRank : acc.riskRank,
        confirmation: acc.confirmation || s.effects.confirmation,
        sideEffects: this._addEffect(
          this._addEffect(acc.sideEffects, s.fileWrites.length > 0 || s.effects.writes.length > 0, "file_write"),
          s.effects.network,
          "network",
        ),
        reads: [...acc.reads, ...s.fileReads, ...s.effects.reads],
        writes: [...acc.writes, ...s.fileWrites, ...s.effects.writes],
        network: [...acc.network, ...s.effects.networkEffects],
        executionMode: acc.executionMode ?? s.effects.executionMode,
      }),
      none,
    );
    return {
      riskLevel: collected.riskLevel,
      requiresConfirmation: collected.confirmation,
      idempotent:
        !collected.writes.some((w) => w.kind === "semantic" && (w.idempotent ?? false) === false) &&
        !collected.network.some((n) => (n.idempotent ?? false) === false),
      sideEffects: collected.sideEffects,
      reads: collected.reads,
      writes: collected.writes,
      network: collected.network,
      executionMode: collected.executionMode,
      requiresSecrets: def.secrets,
    };
  }

  /** The side effects with `name` added at the end, when `added` and not yet listed. */
  private static _addEffect(list: string[], added: boolean, name: string): string[] {
    return added && !list.includes(name) ? [...list, name] : list;
  }

  // ─── exit ─────────────────────────────────────────────────────────

  /**
   * Where a handler's outcome is written, in which format, and the exit code.
   * A failure is written to stderr, as `text` when the exit declares stderr in
   * `text`, else as JSON. A result is written where the exit
   * declares it: to stdout in the format asked for (`json`, else `yaml`), else
   * to stderr as JSON; an exit that declares neither writes nothing.
   */
  @behavior
  static resolveExit(exits: DeclaredExit[], formatOption: string, outcome: HandlerOutcome): ResolvedExit {
    const failed: boolean = outcome.errorCode !== "";
    const flags: ExitFlags = exits.reduce<ExitFlags>(
      (acc, e) => e.code !== outcome.exitCode ? acc : {
        stdout: acc.stdout || e.stdout,
        stderr: acc.stderr || e.stderr,
        text: acc.text || e.stderrFormat === "text",
      },
      { stdout: false, stderr: false, text: false },
    );
    const stream: string = failed ? "stderr" : flags.stdout ? "stdout" : flags.stderr ? "stderr" : "none";
    const format: string = failed ? (flags.text ? "text" : "json") : flags.stdout && formatOption !== "json" ? "yaml" : "json";
    return { stream, format, exitCode: outcome.exitCode };
  }

  // ─── invocation ───────────────────────────────────────────────────

  /** 構文はライブラリが確定する。既定値は明示値に混ぜず、未指定のキーだけに適用する。 */
  @behavior
  static resolveInvocation(
    node: NodeSpec, globalOptions: NodeSpec, kind: string, args: Argument[],
    opts: Entry[], globals: Entry[], errorCode: string, message: string,
  ): Invocation {
    const given: string[] = opts.map(e => e.key);
    const globalGiven: string[] = globals.map(e => e.key);
    const repeated: string = this._orElse(this._repeated(globalOptions, globals), this._repeated(node, opts));
    const own: Entry[] = this._single(node, opts);
    const shared: Entry[] = this._single(globalOptions, globals);
    return kind === "usageError" || kind === "none"
      ? this._usage(node, kind === "none" ? "commander.help" : errorCode, message)
      : kind === "action"
        ? repeated !== ""
          ? this._usage(node, "commander.repeatedOption", repeated)
          : this._action(node, globalOptions, args, this._defaults(node, own), this._defaults(globalOptions, shared),
              given, globalGiven)
        : this._text(kind, message, "", 0 as Int);
  }

  /** The options of a node the invocation may give once. */
  private static _onceOf(node: NodeSpec): ConstraintMember[] {
    return node.constraints.reduce<ConstraintMember[]>((once, c) => (c.kind === "givenOnce" ? c.members : once), []);
  }

  /** The message of the first of them the invocation gives more than once; "" when there is none. */
  private static _repeated(node: NodeSpec, values: Entry[]): string {
    return this._onceOf(node).reduce<string>(
      (found, m) =>
        found === "" && values.reduce<string[]>((given, e) => (e.key === m.key ? [...given, ...e.strings] : given), []).length > 1
          ? "error: " + this._memberLabel(m) + " cannot be given more than once"
          : found,
      "",
    );
  }

  /** The values of the options, those of the options given once as one text (the parsers collect them). */
  private static _single(node: NodeSpec, values: Entry[]): Entry[] {
    const once: ConstraintMember[] = this._onceOf(node);
    return values.map((e) =>
      once.some((m) => m.key === e.key) ? { key: e.key, kind: "string", bool: false, text: e.strings[0] ?? "", strings: [] } : e,
    );
  }

  private static _defaults(node: NodeSpec, values: Entry[]): Entry[] {
    return node.initial.length === 0 ? values : [...node.initial.filter(d => !values.some(e => e.key === d.key)), ...values];
  }

  private static _action(
    node: NodeSpec, globalOptions: NodeSpec, args: Argument[], opts: Entry[], globals: Entry[],
    given: string[], globalGiven: string[],
  ): Invocation {
    const choice: string = this._checkChoices([...this._checksOf(globalOptions, globals), ...this._checksOf(node, opts)]);
    const invalid: string = this._checkValues([
      ...this._patternChecksOf(globalOptions, globals), ...this._patternChecksOf(node, opts), ...this._argumentChecks(node, args),
    ]);
    const all: Entry[] = [...globals, ...opts.filter(e => !globals.some(g => g.key === e.key))];
    const mandatory: string = this._orElse(this._mandatoryOf(node, opts), this._mandatoryOf(globalOptions, globals));
    const violation: Violation = this._violated(node, [...globalGiven, ...given], args);
    return choice !== "" || invalid !== ""
      ? this._usage(node, "commander.invalidArgument", this._orElse(choice, invalid))
      : node.introspect && this._truthy(all, "introspect")
        ? this._invocation("introspect", node, args, opts, [...all, ...this._argumentValues(node, args)], false, [])
        : mandatory !== ""
          ? this._usage(node, "commander.missingMandatoryOptionValue", mandatory)
          : violation.message !== ""
            ? this._usage(node, violation.code, violation.message)
            : node.action === "extract"
              ? this._invocation("extract", node, args, opts, all, false, [])
              : this._invocation("run", node, args, opts, all, node.llm && this._truthy(opts, "showPrompt"), [
                  ...this._optionFiles(globalOptions, globals, globalGiven),
                  ...this._optionFiles(node, opts, given), ...this._argumentFiles(node, args),
                ]);
  }

  /** The text an option holds; "" when it holds none. */
  private static _textOf(values: Entry[], key: string): string {
    return values.reduce<string>((acc, x) => (x.key === key && x.kind === "string" ? x.text : acc), "");
  }

  /** The values an option has, as strings (a boolean as `true` or `false`); none when it has none. */
  private static _givenOf(values: Entry[], key: string): string[] {
    return values.reduce<string[]>(
      (acc, x) => (x.key === key ? (x.kind === "bool" ? [x.bool ? "true" : "false"] : x.kind === "string" ? [x.text] : x.strings) : acc),
      [],
    );
  }

  /** The option values hold a true value (JavaScript's truthiness) for the key. */
  private static _truthy(values: Entry[], key: string): boolean {
    return values.some((x) => x.key === key && (x.kind === "bool" ? x.bool : x.kind === "string" ? x.text !== "" : true));
  }

  /** The values of the arguments an invocation gave, keyed `<name>` as the policy definitions key the arguments. */
  private static _argumentValues(node: NodeSpec, args: Argument[]): Entry[] {
    return node.arguments.reduce<{ index: Int; items: Entry[] }>(
      (acc, a) => ({
        index: (acc.index + 1) as Int,
        items:
          (args[acc.index]?.kind ?? "none") === "none"
            ? acc.items
            : [
                ...acc.items,
                {
                  key: "<" + a.name + ">",
                  kind: args[acc.index]?.kind ?? "none",
                  bool: false,
                  text: args[acc.index]?.value ?? "",
                  strings: args[acc.index]?.values ?? [],
                },
              ],
      }),
      { index: 0 as Int, items: [] },
    ).items;
  }

  /** The files the options of a command name that must exist, of those the invocation gave (`given`). */
  private static _optionFiles(node: NodeSpec, values: Entry[], given: string[]): FileCheck[] {
    return node.options
      .filter((o) => o.mustExist && given.includes(o.key))
      .reduce<FileCheck[]>(
        (acc, o) => [
          ...acc,
          ...this._givenOf(values, o.key).map<FileCheck>((v) => ({
            path: v,
            message: "error: option '" + o.flags + "' argument is invalid. It must name a file that exists.",
          })),
        ],
        [],
      );
  }

  /** The files the arguments of a command name that must exist. */
  private static _argumentFiles(node: NodeSpec, args: Argument[]): FileCheck[] {
    return node.arguments.reduce<ArgumentFiles>(
      (acc, a) => ({
        index: (acc.index + 1) as Int,
        files: a.mustExist
          ? [
              ...acc.files,
              ...this._argValues(args, acc.index).map<FileCheck>((v) => ({
                path: v,
                message: "error: argument '" + a.name + "' is invalid. It must name a file that exists.",
              })),
            ]
          : acc.files,
      }),
      { index: 0 as Int, files: [] },
    ).files;
  }

  /** The values the invocation gave the argument at a position: none for an optional one not given. */
  private static _argValues(args: Argument[], index: Int): string[] {
    return (args[index]?.kind ?? "none") === "string" ? [args[index]?.value ?? ""] : (args[index]?.values ?? []);
  }

  /** The options of a command that have an enum, and the values the invocation gave them. */
  private static _checksOf(node: NodeSpec, values: Entry[]): ChoiceCheck[] {
    return node.options.reduce<ChoiceCheck[]>((items, o) => o.hasChoices
      ? [...items, { flags: o.flags, choices: o.choices, given: this._givenOf(values, o.key) }]
      : items, []);
  }

  /** The options of a command that have a pattern or are integers or numbers, and the values they hold. */
  private static _patternChecksOf(node: NodeSpec, values: Entry[]): ValueCheck[] {
    return node.options.reduce<ValueCheck[]>((items, o) => o.patterns.length > 0 || o.integer || o.number ? [...items, {
        label: "option '" + o.flags + "' argument",
        hasChoices: false,
        choices: [],
        patterns: o.patterns,
        integer: o.integer,
        number: o.number,
        minimum: o.minimum,
        maximum: o.maximum,
        exclusiveMinimum: o.exclusiveMinimum,
        exclusiveMaximum: o.exclusiveMaximum,
        given: this._givenOf(values, o.key),
      }] : items, []);
  }

  /** The arguments of a command that have an enum or a pattern or are integers or numbers, and the values the invocation gave them. */
  private static _argumentChecks(node: NodeSpec, args: Argument[]): ValueCheck[] {
    return node.arguments.reduce<ArgumentChecks>(
      (acc, a) => ({
        index: (acc.index + 1) as Int,
        checks:
          a.hasChoices || a.patterns.length > 0 || a.integer || a.number
            ? [
                ...acc.checks,
                {
                  label: "argument '" + a.name + "'",
                  hasChoices: a.hasChoices,
                  choices: a.choices,
                  patterns: a.patterns,
                  integer: a.integer,
                  number: a.number,
                  minimum: a.minimum,
                  maximum: a.maximum,
                  exclusiveMinimum: a.exclusiveMinimum,
                  exclusiveMaximum: a.exclusiveMaximum,
                  given: this._argValues(args, acc.index),
                },
              ]
            : acc.checks,
      }),
      { index: 0 as Int, checks: [] },
    ).checks;
  }

  /** The invocation of a command's action. */
  private static _invocation(
    kind: string,
    node: NodeSpec,
    args: Argument[],
    opts: Entry[],
    globals: Entry[],
    showPrompt: boolean,
    files: FileCheck[],
  ): Invocation {
    return {
      kind: kind,
      commandId: node.commandId,
      commandName: node.name,
      args: args,
      opts: opts,
      globals: globals,
      showPrompt: showPrompt,
      stdout: "",
      stderr: "",
      exitCode: 0 as Int,
      errorCode: "",
      message: "",
      files: files,
    };
  }

  /** An invocation that writes text and exits. */
  private static _text(kind: string, stdout: string, stderr: string, exitCode: Int): Invocation {
    return {
      kind: kind,
      commandId: "",
      commandName: "",
      args: [],
      opts: [],
      globals: [],
      showPrompt: false,
      stdout: stdout,
      stderr: stderr,
      exitCode: exitCode,
      errorCode: "",
      message: "",
      files: [],
    };
  }

  /** An invocation rejected at a command. */
  private static _usage(node: NodeSpec, code: string, message: string): Invocation {
    return this._rejected(node.commandId, node.name, code, message);
  }

  /** An invocation rejected at the command `commandName` (`commandId` when it is a contract command). */
  private static _rejected(commandId: string, commandName: string, code: string, message: string): Invocation {
    return {
      kind: "usageError",
      commandId: commandId,
      commandName: commandName,
      args: [],
      opts: [],
      globals: [],
      showPrompt: false,
      stdout: "",
      stderr: message + "\n",
      exitCode: 1 as Int,
      errorCode: code,
      message: message,
      files: [],
    };
  }

  private static _noMember(): ConstraintMember {
    return { key: "", flags: "", argument: -1 as Int, name: "" };
  }
}
