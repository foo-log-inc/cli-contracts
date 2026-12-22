import { behavior, type Int } from "behavior-contracts";

// The behaviors of a generated command line program, declared once and
// generated into the runtime of each language (`bc generate`, `npm run
// bc:generate`). A behavior is a pure function: it reads and writes no stream,
// starts no process and reads no clock. Everything a contract alone decides is
// computed when the program is generated and passed in as an input value.
//
// Lengths and characters are Unicode code points in every language.

/** The edit distance rows of the two previous candidate characters, and the number of candidate characters read. */
interface Rows {
  prev2: Int[];
  prev: Int[];
  read: Int;
}

/** The best distance found so far and the candidates at that distance. */
interface Best {
  distance: Int;
  similar: string[];
}

/** A candidate with its edit distance from the word. */
interface Scored {
  name: string;
  length: Int;
  distance: Int;
}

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
  lo: string;
  hi: string;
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

/**
 * The magnitude of a number: its significant digits, without leading and
 * trailing zeros ("" for zero), the position of its point before the first of
 * them (the number is 0.<significand> times 10 to the power of `order`), and
 * whether the number is below zero.
 */
interface Magnitude {
  significand: string;
  order: Int;
  negative: boolean;
}

/** The digits read so far: those kept, and the zeros read after them (kept once a digit other than zero follows). */
interface Trimmed {
  kept: string;
  zeros: string;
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
 * given), `requiredOneOf` (at least one is) or `requiredTogether` (all or none are).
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
//
// The command tree of a program is an input value: a `Record` of nodes keyed by
// the command's path (the names from the program down, joined by a space; ""
// is the program). The generator of each language writes it as a literal.

/** An option of a command, as the parsing reads it. */
export interface OptionSpec {
  /** The flags as the help writes them (`-F, --format <format>`). */
  flags: string;
  /** The short flag (`-F`); "" when the option has none. */
  short: string;
  /** The long flag (`--format`); "" when the option has none. */
  long: string;
  /** The key the option's value is kept under (`--dry-run` is `dryRun`; `--no-color` is `color`). */
  key: string;
  /** `flag` sets true, `negate` sets false, `value` takes the next argument. */
  kind: string;
  /**
   * A value option the invocation may give more than once (the contract's
   * `repeatable`): each time it takes the next argument, and its values are
   * collected into a list in the order given.
   */
  repeatable: boolean;
  /** The program's `-V, --version`. */
  version: boolean;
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

/** A command a command has, and its path in the tree. */
export interface ChildSpec {
  name: string;
  path: string;
}

/** An option value: `bool` (the `bool` field), `string` (`text`) or `strings` (`strings`). */
export interface Entry {
  key: string;
  kind: string;
  bool: boolean;
  text: string;
  strings: string[];
}

/** A command of the tree, as commander holds it. */
export interface NodeSpec {
  /** The command's path: the names from the program down, joined by a space; "" for the program. */
  path: string;
  name: string;
  options: OptionSpec[];
  /** The option values before parsing (the defaults), in the order commander holds them. */
  initial: Entry[];
  arguments: ArgumentSpec[];
  children: ChildSpec[];
  /** The name of the command that runs when none is named; "" when none does. */
  defaultCommand: string;
  /** The name of the implicit help command; "" when the command has none. */
  helpCommand: string;
  helpShort: string;
  helpLong: string;
  /** What the command runs: `command` (a contract command), `extract` (the built-in extract command) or "". */
  action: string;
  commandId: string;
  /** The command takes `--adapter` and `--show-prompt`. */
  llm: boolean;
  /** The command has `--introspect`. */
  introspect: boolean;
  /** The help commander writes for the command (ends with a newline). */
  help: string;
  /** The long flags commander suggests from when an option is unknown. */
  optionSuggestions: string[];
  /** The command names commander suggests from when a command is unknown. */
  commandSuggestions: string[];
  /** An option of the command or of an ancestor has a digit as its short flag (a negative number is then an option). */
  digitShortOption: boolean;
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
 * - `none`: nothing to run; exit 0.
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

/** What ends the parse of a command's options before its end: `version`, or a `usageError`. */
interface Halt {
  kind: string;
  code: string;
  message: string;
}

/** The options of a command parsed so far. */
interface Scan {
  /** The arguments not read yet (a combined short option's rest comes first). */
  queue: string[];
  operands: string[];
  unknown: string[];
  /** An unknown option was read: the arguments after it are unknown too. */
  toUnknown: boolean;
  values: Entry[];
  /** The keys of the options the invocation gave. */
  given: string[];
  /** `--` was read. */
  stop: boolean;
  halt: Halt;
}

/** An ancestor of a command, its option values, and the keys of the options the invocation gave it. */
interface Frame {
  node: NodeSpec;
  values: Entry[];
  given: string[];
}

/** The parse of the commands from the program down to the one that has been reached. */
interface Level {
  /** The invocation's outcome once it is decided; its `kind` is "" before that. */
  done: Invocation;
  ancestors: Frame[];
  path: string;
  /** The command at `path`. */
  node: NodeSpec;
  values: Entry[];
  operands: string[];
  unknown: string[];
  scan: Scan;
  /** What follows from the options having been read. */
  facts: Facts;
}

/** What follows from a command's options having been read, each worked out once. */
interface Facts {
  /** The command's operands (those handed down and those read), the arguments that are not read as options, and both. */
  ops: string[];
  rest: string[];
  args: string[];
  /** The error of the arguments (message "" when none) and its code. */
  message: string;
  code: string;
  /** The message of an option value outside its enum; "" when none. */
  choice: string;
  /** The message of a value that does not match its pattern or is not an integer or a number in its range, or of an argument outside its enum; "" when none. */
  invalid: string;
  /** The message of the first option the invocation must give and does not; "" when none. */
  mandatory: string;
  /** The constraint of the command the invocation breaks. */
  violation: Violation;
  /** The message of an unknown option (the first of `rest`) and of an unknown command (the first of `args`); "" when none. */
  optionMessage: string;
  commandMessage: string;
  /** What a handler receives: the option values of the command and its ancestors, and the arguments. */
  globals: Entry[];
  processed: Argument[];
}

/** The items of a list from an index on. */
interface Dropped {
  seen: Int;
  items: string[];
}

/** The first required argument that is missing. */
interface Missing {
  index: Int;
  name: string;
}

/** The arguments a command's handler receives. */
interface Processed {
  index: Int;
  items: Argument[];
}

export class CliProgram {
  /**
   * The "(Did you mean ...?)" of an unknown option or command, by the rules of
   * commander 14 (lib/suggestSimilar.js): the candidates whose edit distance
   * from the word is smallest and at most 3, and whose similarity is above 0.4.
   *
   * `candidates` are in the order the program's generator sorted them (by
   * `Intl.Collator`, the order `String.prototype.localeCompare` gives), so the
   * ones that remain are listed in that order. Returns "" when none is similar.
   */
  private static _suggest(word: string, candidates: string[]): string {
    return this._suggestFor(word.startsWith("--"), [...(word.startsWith("--") ? word.slice(2) : word)], candidates);
  }

  /** The suggestion for the characters of a word, which are an option's (without its `--`) when `searching`. */
  private static _suggestFor(searching: boolean, wordChars: string[], candidates: string[]): string {
    return this._didYouMean(
      this._best(wordChars, this._scoredAll(wordChars, this._names(searching, candidates))).similar.map<string>((c) =>
        searching ? "--" + c : c,
      ),
    );
  }

  /** The candidates as they are compared: an option's without its `--`. */
  private static _names(searching: boolean, candidates: string[]): string[] {
    return candidates.map<string>((c) => (searching ? c.slice(2) : c));
  }

  /** Each distinct name with its length and its distance from the word. */
  private static _scoredAll(wordChars: string[], names: string[]): Scored[] {
    return names.reduce<Scored[]>(
      (acc, c) =>
        acc.some((s) => s.name === c)
          ? acc
          : [...acc, { name: c, length: [...c].length as Int, distance: this._editDistance(wordChars, [...c]) }],
      [],
    );
  }

  /** The names nearest the word: at most 3 away and more than 0.4 similar; those at the smallest distance. */
  private static _best(wordChars: string[], scored: Scored[]): Best {
    return scored.reduce<Best>(
      (acc, s) =>
        s.length > 1 && 5 * (this._max(wordChars.length as Int, s.length) - s.distance) > 2 * this._max(wordChars.length as Int, s.length)
          ? s.distance < acc.distance
            ? { distance: s.distance, similar: [s.name] }
            : s.distance === acc.distance
              ? { distance: acc.distance, similar: [...acc.similar, s.name] }
              : acc
          : acc,
      { distance: 3 as Int, similar: [] },
    );
  }

  /** The text that follows an error message: the names to suggest, or "". */
  private static _didYouMean(shown: string[]): string {
    return shown.length > 1
      ? "\n(Did you mean one of " + shown.join(", ") + "?)"
      : shown.length === 1
        ? "\n(Did you mean " + (shown[0] ?? "") + "?)"
        : "";
  }

  /** The larger of two integers. */
  private static _max(a: Int, b: Int): Int {
    return a > b ? a : b;
  }

  /** The smaller of two integers. */
  private static _min2(a: Int, b: Int): Int {
    return a < b ? a : b;
  }

  /**
   * The Damerau-Levenshtein distance (adjacent transposition counts one) of
   * commander's editDistance, over code points. Rows are indexed by the
   * candidate's characters, the cells of a row by the word's.
   */
  private static _editDistance(a: string[], b: string[]): Int {
    return a.length - b.length > 3 || b.length - a.length > 3
      ? this._max(a.length as Int, b.length as Int)
      : (b.reduce<Rows>(
          (st, bj) => ({
            prev2: st.prev,
            prev: a.reduce<Int[]>(
              (row, ai) => [
                ...row,
                this._min2(
                  this._min2(
                    ((st.prev[row.length] ?? 0) + 1) as Int,
                    ((row[row.length - 1] ?? 0) + 1) as Int,
                  ),
                  this._min2(
                    ((st.prev[row.length - 1] ?? 0) + ((ai === bj ? 0 : 1) as Int)) as Int,
                    row.length > 1 && st.read > 0 && ai === (b[st.read - 1] ?? "") && (a[row.length - 2] ?? "") === bj
                      ? (((st.prev2[row.length - 2] ?? 0) + 1) as Int)
                      : (1000000 as Int),
                  ),
                ),
              ],
              [(st.read + 1) as Int],
            ),
            read: (st.read + 1) as Int,
          }),
          {
            prev2: [],
            prev: a.reduce<Int[]>((acc, _x) => [...acc, acc.length as Int], [0 as Int]),
            read: 0 as Int,
          },
        ).prev[a.length] ?? 0);
  }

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
      : c.given.some((v) => !this._decimal(v.startsWith("-") ? v.slice(1) : v, c.integer))
        ? "error: " + c.label + " is invalid. " + (c.integer ? "Expected an integer." : "Expected a number.")
        : this._rangeMessage(c, c.given.map((v) => this._magnitude(v)));
  }

  /**
   * The message of the first bound a value breaks, in the order: the minimum,
   * the exclusive minimum, the maximum, the exclusive maximum; "" when none
   * does. Each value (`values`) and each bound is read once.
   */
  private static _rangeMessage(c: ValueCheck, values: Magnitude[]): string {
    return this._orElse(
      this._orElse(
        this._boundMessage(c.label, values, c.minimum, [-1 as Int], "at least "),
        this._boundMessage(c.label, values, c.exclusiveMinimum, [-1 as Int, 0 as Int], "more than "),
      ),
      this._orElse(
        this._boundMessage(c.label, values, c.maximum, [1 as Int], "at most "),
        this._boundMessage(c.label, values, c.exclusiveMaximum, [0 as Int, 1 as Int], "less than "),
      ),
    );
  }

  /**
   * The message of a bound (in decimal; "" when the schema declares none) when
   * the order of a value to it (-1 below, 0 equal, 1 above) is one of
   * `breaks`; "" otherwise.
   */
  private static _boundMessage(label: string, values: Magnitude[], bound: string, breaks: Int[], expected: string): string {
    const b: Magnitude = this._magnitude(bound);
    return bound !== "" && values.some((x) => breaks.includes(this._compareNumbers(x, b)))
      ? "error: " + label + " is invalid. Expected " + expected + bound + "."
      : "";
  }

  /**
   * The text without its sign is an integer in decimal (`[0-9]+`), or, unless
   * `integer`, a number as JSON writes one: digits with an optional fraction
   * (`[0-9]+(\.[0-9]+)?`; the integer digits may begin with zeros, as an
   * integer's) and an optional exponent (`[eE][+-]?[0-9]+`).
   */
  private static _decimal(s: string, integer: boolean): boolean {
    const at: Int = this._exponentAt(s);
    return integer
      ? this._digits(s, 1 as Int)
      : at < 0
        ? this._fixed(s)
        : this._fixed(s.slice(0, at)) && this._exponent(s.slice(at + 1));
  }

  /** `[0-9]+(\.[0-9]+)?`. */
  private static _fixed(s: string): boolean {
    return s.indexOf(".") < 0
      ? this._digits(s, 1 as Int)
      : this._digits(s.slice(0, s.indexOf(".")), 1 as Int) && this._digits(s.slice(s.indexOf(".") + 1), 1 as Int);
  }

  /** The position of the first `e` of a number's text, else of its first `E`; -1 when it has neither. */
  private static _exponentAt(s: string): Int {
    return (s.indexOf("e") >= 0 ? s.indexOf("e") : s.indexOf("E")) as Int;
  }

  /** The order of two numbers, as their magnitudes: -1 when `x` is less than `y`, 0 when equal, 1 when greater. */
  private static _compareNumbers(x: Magnitude, y: Magnitude): Int {
    const byMagnitude: Int =
      x.significand === "" || y.significand === ""
        ? x.significand === y.significand
          ? (0 as Int)
          : x.significand === ""
            ? (-1 as Int)
            : (1 as Int)
        : x.order !== y.order
          ? x.order < y.order
            ? (-1 as Int)
            : (1 as Int)
          : x.significand < y.significand
            ? (-1 as Int)
            : x.significand > y.significand
              ? (1 as Int)
              : (0 as Int);
    return x.negative !== y.negative ? (x.negative ? (-1 as Int) : (1 as Int)) : x.negative ? ((0 - byMagnitude) as Int) : byMagnitude;
  }

  /**
   * A number (`-?[0-9]+(\.[0-9]+)?([eE][+-]?[0-9]+)?`) as its magnitude: its
   * digits without leading and trailing zeros (so that two numbers of the same
   * order compare as texts), the order its integer digits and its exponent give,
   * and whether it is below zero (`-0`, `-0.0` and `-0e5` are zero).
   */
  private static _magnitude(v: string): Magnitude {
    const body: string = v.startsWith("-") ? v.slice(1) : v;
    const at: Int = this._exponentAt(body);
    const mantissa: string = at < 0 ? body : body.slice(0, at);
    const dot: Int = mantissa.indexOf(".") as Int;
    const whole: string = dot < 0 ? mantissa : mantissa.slice(0, dot);
    const all: string = dot < 0 ? mantissa : whole + mantissa.slice(dot + 1);
    const significant: string = [...all].reduce<string>((acc, ch) => (acc === "" && ch === "0" ? "" : acc + ch), "");
    const significand: string = [...significant].reduce<Trimmed>(
      (acc, ch) => (ch === "0" ? { kept: acc.kept, zeros: acc.zeros + ch } : { kept: acc.kept + acc.zeros + ch, zeros: "" }),
      { kept: "", zeros: "" },
    ).kept;
    const order: Int = (whole.length - (all.length - significant.length) + this._exponentValue(at < 0 ? "0" : body.slice(at + 1))) as Int;
    return { significand, order, negative: v.startsWith("-") && significand !== "" };
  }

  /**
   * An exponent (`[+-]?[0-9]+`) as an integer. One of 10 digits or more (its
   * leading zeros aside) is read as 1000000000 with its sign: such a number is
   * above or below every bound and every number of fewer digits than that, as
   * a value given on a command line is, so the order of the two is kept.
   */
  private static _exponentValue(x: string): Int {
    const digits: string = [...(x.startsWith("+") || x.startsWith("-") ? x.slice(1) : x)].reduce<string>(
      (acc, ch) => (acc === "" && ch === "0" ? "" : acc + ch),
      "",
    );
    const value: Int =
      digits.length > 9
        ? (1000000000 as Int)
        : [...digits].reduce<Int>((n, ch) => (n * 10 + "0123456789".indexOf(ch)) as Int, 0 as Int);
    return (x.startsWith("-") ? 0 - value : value) as Int;
  }

  /**
   * The message of the first option the invocation must give and does not
   * (commander's missingMandatoryOptionValue), as commander checks them: the
   * options of the command, then of its ancestors from the nearest up, each in
   * the order the contract declares them. A default gives an option its value.
   */
  private static _mandatory(st: Level): string {
    const frames: Frame[] = [
      { node: st.node, values: st.scan.values, given: st.scan.given },
      ...st.ancestors.reduce<Frame[]>((acc, f) => [f, ...acc], []),
    ];
    return frames.reduce<string>((found, f) => (found !== "" ? found : this._mandatoryOf(f.node, f.values)), "");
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
    const chars: string[] = [...value];
    const end: Run = chars.reduce<Run>(
      (run, c) => ({
        index: (run.index + 1) as Int,
        found: run.found || run.states.includes(p.accept),
        states: this._union(
          this._step(p, run.states, c, run.index + 1 === chars.length),
          run.index + 1 === chars.length ? p.laterAtEnd : p.later,
        ),
      }),
      { index: 0 as Int, found: false, states: chars.length === 0 ? p.firstEmpty : p.first },
    );
    return end.found || end.states.includes(p.accept);
  }

  /** The states the automaton reaches from `states` by reading the code point `c`; `atEnd` when `c` is the value's last. */
  private static _step(p: PatternSpec, states: Int[], c: string, atEnd: boolean): Int[] {
    return p.states.reduce<Stepped>(
      (acc, s) => ({
        index: (acc.index + 1) as Int,
        states: states.includes(acc.index) && this._reads(s, c) ? this._union(acc.states, atEnd ? s.nextAtEnd : s.next) : acc.states,
      }),
      { index: 0 as Int, states: [] },
    ).states;
  }

  /** Whether a state of an automaton reads the code point `c`. */
  private static _reads(s: PatternState, c: string): boolean {
    return s.negate ? !s.ranges.some((r) => c >= r.lo && c <= r.hi) : s.ranges.some((r) => c >= r.lo && c <= r.hi);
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
                  path: values[o.key]?.string,
                  target: t.target,
                  description: t.description,
                  source: t.source,
                })),
                fileWrites: o.fileWrites.map<WriteEffect>((t) => ({
                  kind: t.kind,
                  option: t.option,
                  path: values[o.key]?.string,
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

  /**
   * How an invocation (`argv`: the arguments after the program's name) comes
   * out, by the rules of commander 14 (lib/command.js: parseOptions,
   * _parseCommand, _dispatchSubcommand, _dispatchHelpCommand,
   * _processArguments, addOption's value handling, optsWithGlobals, version,
   * _outputHelpIfRequested and the error messages), over the parts of commander
   * a generated program uses.
   *
   * commander parses a command's options, then hands what it did not read to
   * the subcommand it names, which parses them again. `levels` has an item per
   * level of the tree (the generator writes `0` as many times as the tree's height plus one): in a step a command's
   * options are read, what follows from them is worked out, and what comes of the command
   * is decided. The arguments of a command are read one by one in an
   * inner step per character of what is left (a combined short option's rest is
   * read again as an argument of its own).
   */
  @behavior
  static parseInvocation(tree: NodeSpec[], levels: Int[], version: string, argv: string[]): Invocation {
    const end: Level = levels.reduce<Level>(
      (st, _l) => this._level(tree, version, st),
      {
        done: this._pending(),
        ancestors: [],
        path: "",
        node: this._nodeAt(tree, ""),
        values: this._nodeAt(tree, "").initial,
        operands: [],
        unknown: argv,
        scan: this._noScan(),
        facts: this._noFacts(),
      },
    );
    return end.done;
  }

  /** The parse of the command the invocation has reached, unless it is decided: its options are read, then what follows is worked out, then it is decided. */
  private static _level(tree: NodeSpec[], version: string, st: Level): Level {
    return st.done.kind !== "" ? st : this._routed(tree, version, this._prepared(this._scanned(st)));
  }

  /** The options of the command are read, into `scan`. */
  private static _scanned(st: Level): Level {
    return {
      done: this._pending(),
      ancestors: st.ancestors,
      path: st.path,
      node: st.node,
      values: st.values,
      operands: st.operands,
      unknown: st.unknown,
      scan: this._scan(st.node, st),
      facts: st.facts,
    };
  }

  /**
   * What follows from the options of the command having been read, each worked
   * out once: the operands and the arguments, the error of the arguments, the
   * option values outside an enum, and what a handler receives.
   */
  private static _prepared(st: Level): Level {
    return {
      done: this._pending(),
      ancestors: st.ancestors,
      path: st.path,
      node: st.node,
      values: st.values,
      operands: st.operands,
      unknown: st.unknown,
      scan: st.scan,
      facts: this._factsOf(st, [...st.operands, ...st.scan.operands, ...st.scan.unknown]),
    };
  }

  /** The options of a command read from what the invocation has left (parseOptions). */
  private static _scan(node: NodeSpec, st: Level): Scan {
    return this._ticks(st.unknown).reduce<Scan>(
      (sc, _t) => this._tick(node, sc),
      {
        queue: st.unknown,
        operands: [],
        unknown: [],
        toUnknown: false,
        values: st.values,
        given: [],
        stop: false,
        halt: { kind: "", code: "", message: "" },
      },
    );
  }

  /** One item per step the reading of the arguments may take: a step reads an argument, or an argument's rest. */
  private static _ticks(args: string[]): string[] {
    return [...(args.join(" ") + " ")];
  }

  /** Reads the next argument, unless the reading has ended. */
  private static _tick(node: NodeSpec, sc: Scan): Scan {
    return sc.stop || sc.halt.kind !== "" || sc.queue.length === 0
      ? sc
      : this._arg(node, sc, sc.queue[0] ?? "", this._drop(sc.queue, 1 as Int));
  }

  /** Reads an argument; `rest` are the arguments after it. */
  private static _arg(node: NodeSpec, sc: Scan, arg: string, rest: string[]): Scan {
    return arg === "--"
      ? {
          queue: [],
          operands: sc.toUnknown ? sc.operands : [...sc.operands, ...rest],
          unknown: sc.toUnknown ? [...sc.unknown, arg, ...rest] : sc.unknown,
          toUnknown: sc.toUnknown,
          values: sc.values,
          given: sc.given,
          stop: true,
          halt: sc.halt,
        }
      : this._plain(node, sc, arg, rest);
  }

  /** Reads an argument other than `--`: an option the command has, or else an argument no option takes. */
  private static _plain(node: NodeSpec, sc: Scan, arg: string, rest: string[]): Scan {
    return this._maybeOption(arg) && this._find(node, arg).flags !== ""
      ? this._known(sc, this._find(node, arg), rest)
      : this._grouped(node, sc, arg, rest);
  }

  /** Reads an option the command has: the next argument is its value when it takes one. */
  private static _known(sc: Scan, opt: OptionSpec, rest: string[]): Scan {
    return opt.kind === "value"
      ? rest.length === 0
        ? {
            queue: rest,
            operands: sc.operands,
            unknown: sc.unknown,
            toUnknown: sc.toUnknown,
            values: sc.values,
            given: sc.given,
            stop: sc.stop,
            halt: { kind: "usageError", code: "commander.optionMissingArgument", message: "error: option '" + opt.flags + "' argument missing" },
          }
        : this._emit(sc, opt, this._valueEntry(sc, opt, rest[0] ?? ""), this._drop(rest, 1 as Int))
      : this._emit(sc, opt, this._flagEntry(opt), rest);
  }

  /** Reads combined short options (`-abc`): the first one if known. */
  private static _grouped(node: NodeSpec, sc: Scan, arg: string, rest: string[]): Scan {
    return arg.length > 2 && arg.startsWith("-") && !arg.startsWith("--") && this._find(node, "-" + arg.slice(1, 2)).flags !== ""
      ? this._combined(sc, this._find(node, "-" + arg.slice(1, 2)), arg.slice(2), rest)
      : this._withValue(node, sc, arg, rest);
  }

  /** A combined short option: its value is the rest of the argument, or else the rest is read as an argument. */
  private static _combined(sc: Scan, opt: OptionSpec, tail: string, rest: string[]): Scan {
    return opt.kind === "value"
      ? this._emit(sc, opt, this._valueEntry(sc, opt, tail), rest)
      : this._emit(sc, opt, this._flagEntry(opt), ["-" + tail, ...rest]);
  }

  /** Reads a known long option with its value (`--foo=bar`), or else an argument no option takes. */
  private static _withValue(node: NodeSpec, sc: Scan, arg: string, rest: string[]): Scan {
    return arg.startsWith("--") && arg.indexOf("=") > 2 && this._find(node, arg.slice(0, arg.indexOf("="))).kind === "value"
      ? this._emit(
          sc,
          this._find(node, arg.slice(0, arg.indexOf("="))),
          this._valueEntry(sc, this._find(node, arg.slice(0, arg.indexOf("="))), arg.slice(arg.indexOf("=") + 1)),
          rest,
        )
      : this._pushed(
          sc,
          rest,
          arg,
          sc.toUnknown || (this._maybeOption(arg) && !(node.children.length === 0 && this._negativeNumber(node, arg))),
        );
  }

  /**
   * An argument no option takes. An unknown option makes the arguments after it
   * unknown too, so a subcommand parses them again. A negative number in a leaf
   * command is not an option.
   */
  private static _pushed(sc: Scan, rest: string[], arg: string, toUnknown: boolean): Scan {
    return {
      queue: rest,
      operands: toUnknown ? sc.operands : [...sc.operands, arg],
      unknown: toUnknown ? [...sc.unknown, arg] : sc.unknown,
      toUnknown: toUnknown,
      values: sc.values,
      given: sc.given,
      stop: false,
      halt: sc.halt,
    };
  }

  /** An option's value taken (commander's addOption); the program's `--version` ends the parse. */
  private static _emit(sc: Scan, opt: OptionSpec, entry: Entry, queue: string[]): Scan {
    return opt.version
      ? {
          queue: queue,
          operands: sc.operands,
          unknown: sc.unknown,
          toUnknown: sc.toUnknown,
          values: sc.values,
          given: sc.given,
          stop: sc.stop,
          halt: { kind: "version", code: "", message: "" },
        }
      : {
          queue: queue,
          operands: sc.operands,
          unknown: sc.unknown,
          toUnknown: sc.toUnknown,
          values: this._setEntry(sc.values, entry),
          given: sc.given.includes(opt.key) ? sc.given : [...sc.given, opt.key],
          stop: sc.stop,
          halt: sc.halt,
        };
  }

  /** The value a flag sets: true, or false for a negated one. */
  private static _flagEntry(opt: OptionSpec): Entry {
    return { key: opt.key, kind: "bool", bool: opt.kind !== "negate", text: "", strings: [] };
  }

  /**
   * The value an option takes: a repeatable option's value replaces the default
   * and is added to the values given before it.
   */
  private static _valueEntry(sc: Scan, opt: OptionSpec, value: string): Entry {
    return {
      key: opt.key,
      kind: opt.repeatable ? "strings" : "string",
      bool: false,
      text: opt.repeatable ? "" : value,
      strings: opt.repeatable
        ? sc.given.includes(opt.key) && this._isStrings(sc.values, opt.key)
          ? [...this._stringsOf(sc.values, opt.key), value]
          : [value]
        : [],
    };
  }

  /** The option values with one set: replaced when the key is held, else added at the end. */
  private static _setEntry(values: Entry[], entry: Entry): Entry[] {
    return values.some((x) => x.key === entry.key)
      ? values.map<Entry>((x) => (x.key === entry.key ? entry : x))
      : [...values, entry];
  }

  /** The option holds a list. */
  private static _isStrings(values: Entry[], key: string): boolean {
    return values.some((x) => x.key === key && x.kind === "strings");
  }

  /** The list an option holds. */
  private static _stringsOf(values: Entry[], key: string): string[] {
    return values.reduce<string[]>((acc, x) => (x.key === key && x.kind === "strings" ? x.strings : acc), []);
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

  /** The option of a command a flag names; its flags are "" when it has none. */
  private static _find(node: NodeSpec, flag: string): OptionSpec {
    return node.options.reduce<OptionSpec>(
      (found, o) => (found.flags === "" && (o.short === flag || o.long === flag) ? o : found),
      this._noOption(),
    );
  }

  /** The command of the tree at a path. */
  private static _nodeAt(tree: NodeSpec[], path: string): NodeSpec {
    return tree.reduce<NodeSpec>((found, n) => (n.path === path ? n : found), this._noNode());
  }

  /** The command a command has with a name; its path is "" when it has none. */
  private static _child(node: NodeSpec, name: string): ChildSpec {
    return node.children.filter((c) => c.name === name)[0] ?? this._noChild();
  }

  /** Whether commander may read an argument as an option (commander's maybeOption). */
  private static _maybeOption(arg: string): boolean {
    return arg.length > 1 && arg.startsWith("-");
  }

  /** A negative number is an argument, unless an option has a digit as its short flag. */
  private static _negativeNumber(node: NodeSpec, arg: string): boolean {
    return arg.startsWith("-") && this._numberBody(arg.slice(1), arg.slice(1).indexOf("e")) && !node.digitShortOption;
  }

  /** `(\d+|\d*\.\d+)(e[+-]?\d+)?` over the text `s`, whose first `e` is at `at` (-1 when it has none). */
  private static _numberBody(s: string, at: Int): boolean {
    return at < 0
      ? this._mantissa(s, s.indexOf("."))
      : this._mantissa(s.slice(0, at), s.slice(0, at).indexOf(".")) && this._exponent(s.slice(at + 1));
  }

  /** `\d+|\d*\.\d+`, the text `m` having its first `.` at `dot` (-1 when it has none). */
  private static _mantissa(m: string, dot: Int): boolean {
    return dot < 0 ? this._digits(m, 1 as Int) : this._digits(m.slice(0, dot), 0 as Int) && this._digits(m.slice(dot + 1), 1 as Int);
  }

  /** `[+-]?\d+`. */
  private static _exponent(x: string): boolean {
    return x.startsWith("+") || x.startsWith("-") ? this._digits(x.slice(1), 1 as Int) : this._digits(x, 1 as Int);
  }

  /** The text is digits only, and at least `least` of them. */
  private static _digits(s: string, least: Int): boolean {
    return s.length >= least && [...s].reduce<boolean>((all, c) => all && "0123456789".indexOf(c) >= 0, true);
  }

  /** The parse of a command's options ended: the arguments after the options, and what to do with them. */
  private static _routed(tree: NodeSpec[], version: string, st: Level): Level {
    return st.scan.halt.kind !== ""
      ? this._finish(st, this._halted(st.node, version, st.scan.halt))
      : this._route(tree, st);
  }

  /** commander's _parseCommand after the options: a subcommand, the help command, the default command, help, or the action. */
  private static _route(tree: NodeSpec[], st: Level): Level {
    return st.facts.ops.length > 0 && this._child(st.node, st.facts.ops[0] ?? "").path !== ""
      ? this._descend(tree, st, this._child(st.node, st.facts.ops[0] ?? "").path, this._drop(st.facts.ops, 1 as Int), st.facts.rest)
      : st.node.helpCommand !== "" && st.facts.ops.length > 0 && (st.facts.ops[0] ?? "") === st.node.helpCommand
        ? this._finish(st, this._helpFor(tree, st.node, st.facts.ops[1] ?? ""))
        : st.node.defaultCommand !== ""
          ? this._defaulted(tree, st)
          : st.node.children.length > 0 && st.facts.args.length === 0 && st.node.action === ""
            ? this._finish(st, this._helpError(st.node))
            : this._helpRequested(st.node, st.facts.rest)
              ? this._finish(st, this._help(st.node.help))
              : this._finish(st, this._act(st));
  }

  /** The default command, unless help is asked for. */
  private static _defaulted(tree: NodeSpec[], st: Level): Level {
    return this._helpRequested(st.node, st.facts.rest)
      ? this._finish(st, this._help(st.node.help))
      : this._child(st.node, st.node.defaultCommand).path !== ""
        ? this._descend(tree, st, this._child(st.node, st.node.defaultCommand).path, st.facts.ops, st.facts.rest)
        : this._finish(st, this._helpError(st.node));
  }

  /** The help command (`help [command]`): the help of the command it names, else an error. */
  private static _helpFor(tree: NodeSpec[], node: NodeSpec, name: string): Invocation {
    return name === ""
      ? this._help(node.help)
      : this._child(node, name).path !== ""
        ? this._help(this._nodeAt(tree, this._child(node, name).path).help)
        : this._helpError(node);
  }

  /** One of the arguments is the command's help flag. */
  private static _helpRequested(node: NodeSpec, args: string[]): boolean {
    return args.some((a) => (node.helpShort !== "" && a === node.helpShort) || (node.helpLong !== "" && a === node.helpLong));
  }

  /** The parse goes on in a subcommand, with what is left. */
  private static _descend(tree: NodeSpec[], st: Level, path: string, operands: string[], unknown: string[]): Level {
    return {
      done: this._pending(),
      ancestors: [...st.ancestors, { node: st.node, values: st.scan.values, given: st.scan.given }],
      path: path,
      node: this._nodeAt(tree, path),
      values: this._nodeAt(tree, path).initial,
      operands: operands,
      unknown: unknown,
      scan: this._noScan(),
      facts: this._noFacts(),
    };
  }

  /** The parse ends with an outcome. */
  private static _finish(st: Level, done: Invocation): Level {
    return {
      done: done,
      ancestors: st.ancestors,
      path: st.path,
      node: st.node,
      values: st.values,
      operands: [],
      unknown: [],
      scan: this._noScan(),
      facts: this._noFacts(),
    };
  }

  /**
   * The command has no subcommand to run: an unknown option or command, a wrong number of arguments, or its action.
   * `--introspect` writes the policy before the options the invocation must give and the constraints are checked
   * (it does not run the command), and after the parsing, the arguments and the values are.
   */
  private static _act(st: Level): Invocation {
    return st.node.action !== ""
      ? st.facts.rest.length > 0
        ? this._usage(st.node, "commander.unknownOption", st.facts.optionMessage)
        : st.facts.message !== ""
          ? this._usage(st.node, st.facts.code, st.facts.message)
          : st.facts.choice !== ""
            ? this._usage(st.node, "commander.invalidArgument", st.facts.choice)
            : st.facts.invalid !== ""
              ? this._usage(st.node, "commander.invalidArgument", st.facts.invalid)
              : st.node.introspect && this._truthy(st.facts.globals, "introspect")
                ? this._invocation(
                    "introspect",
                    st.node,
                    st.facts.processed,
                    st.scan.values,
                    [...st.facts.globals, ...this._argumentValues(st.node, st.facts.processed)],
                    false,
                    [],
                  )
                : st.facts.mandatory !== ""
                  ? this._usage(st.node, "commander.missingMandatoryOptionValue", st.facts.mandatory)
                  : st.facts.violation.message !== ""
                    ? this._usage(st.node, st.facts.violation.code, st.facts.violation.message)
                    : this._ran(st)
      : st.facts.ops.length > 0
        ? st.node.children.length > 0
          ? this._usage(st.node, "commander.unknownCommand", st.facts.commandMessage)
          : st.facts.rest.length > 0
            ? this._usage(st.node, "commander.unknownOption", st.facts.optionMessage)
            : this._ended(st)
        : st.facts.rest.length > 0
          ? this._usage(st.node, "commander.unknownOption", st.facts.optionMessage)
          : st.node.children.length > 0
            ? this._helpError(st.node)
            : this._ended(st);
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

  /** A command without an action ends: the error of its arguments, else nothing to run. */
  private static _ended(st: Level): Invocation {
    return st.facts.message !== "" ? this._usage(st.node, st.facts.code, st.facts.message) : this._text("none", "", "", 0 as Int);
  }

  /** What the command's action is: extract, or the command (once the files it names are found). */
  private static _ran(st: Level): Invocation {
    return st.node.action === "extract"
      ? this._invocation("extract", st.node, st.facts.processed, st.scan.values, st.facts.globals, false, [])
      : this._invocation(
          "run",
          st.node,
          st.facts.processed,
          st.scan.values,
          st.facts.globals,
          st.node.llm && this._truthy(st.scan.values, "showPrompt"),
          this._files(st),
        );
  }

  /**
   * The files a command's invocation names that must exist: the values the
   * invocation gave the options of the command's ancestors, then of the
   * command (a default is not checked), then the command's arguments.
   */
  private static _files(st: Level): FileCheck[] {
    return [
      ...st.ancestors.reduce<FileCheck[]>((acc, f) => [...acc, ...this._optionFiles(f.node, f.values, f.given)], []),
      ...this._optionFiles(st.node, st.scan.values, st.scan.given),
      ...this._argumentFiles(st.node, st.facts.processed),
    ];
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

  /** The option values of the command and its ancestors: from the program down, the first value of a key holds. */
  private static _globals(st: Level): Entry[] {
    return [...st.ancestors.reduce<Entry[]>((acc, f) => [...acc, ...f.values], []), ...st.scan.values].reduce<Entry[]>(
      (acc, e) => (acc.some((x) => x.key === e.key) ? acc : [...acc, e]),
      [],
    );
  }

  /** The options with an enum of the command and its ancestors, and the values the invocation gave them (from the program down). */
  private static _checks(st: Level): ChoiceCheck[] {
    return [
      ...st.ancestors.reduce<ChoiceCheck[]>((acc, f) => [...acc, ...this._checksOf(f.node, f.values)], []),
      ...this._checksOf(st.node, st.scan.values),
    ];
  }

  /** The options of a command that have an enum, and the values the invocation gave them. */
  private static _checksOf(node: NodeSpec, values: Entry[]): ChoiceCheck[] {
    return node.options
      .filter((o) => o.hasChoices)
      .map<ChoiceCheck>((o) => ({ flags: o.flags, choices: o.choices, given: this._givenOf(values, o.key) }));
  }

  /**
   * The values checked against a pattern, or an argument's enum: of the options
   * of the command's ancestors and of the command (from the program down), then
   * of the command's arguments.
   */
  private static _valueChecks(st: Level, args: Argument[]): ValueCheck[] {
    return [
      ...st.ancestors.reduce<ValueCheck[]>((acc, f) => [...acc, ...this._patternChecksOf(f.node, f.values)], []),
      ...this._patternChecksOf(st.node, st.scan.values),
      ...this._argumentChecks(st.node, args),
    ];
  }

  /** The options of a command that have a pattern or are integers or numbers, and the values they hold. */
  private static _patternChecksOf(node: NodeSpec, values: Entry[]): ValueCheck[] {
    return node.options
      .filter((o) => o.patterns.length > 0 || o.integer || o.number)
      .map<ValueCheck>((o) => ({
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
      }));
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

  /** The keys of the options the invocation gave the command and its ancestors. */
  private static _givenKeys(st: Level): string[] {
    return [...st.ancestors.reduce<string[]>((acc, f) => [...acc, ...f.given], []), ...st.scan.given];
  }

  /** The arguments a handler receives: a string, a missing optional one, or the rest for a variadic one. */
  private static _processed(node: NodeSpec, args: string[]): Argument[] {
    return node.arguments.reduce<Processed>(
      (p, a) => ({
        index: (p.index + 1) as Int,
        items: [
          ...p.items,
          a.variadic
            ? { kind: "strings", value: "", values: this._drop(args, p.index) }
            : p.index < args.length
              ? { kind: "string", value: args[p.index] ?? "", values: [] }
              : { kind: "none", value: "", values: [] },
        ],
      }),
      { index: 0 as Int, items: [] },
    ).items;
  }

  /** The message of the first argument a command requires that is missing, or else of too many arguments; "" when neither. */
  private static _argMessage(node: NodeSpec, sub: boolean, args: string[]): string {
    const missing: string = this._missingName(node, args);
    return missing !== ""
      ? "error: missing required argument '" + missing + "'"
      : !node.arguments.some((a) => a.variadic) && args.length > node.arguments.length
        ? "error: too many arguments" +
          (sub ? " for '" + node.name + "'" : "") +
          ". Expected " +
          String(node.arguments.length as Int) +
          (node.arguments.length === 1 ? " argument" : " arguments") +
          " but got " +
          String(args.length as Int) +
          "."
        : "";
  }

  /** The code of the error `_argMessage` gives. */
  private static _argCode(node: NodeSpec, args: string[]): string {
    return this._missingName(node, args) !== "" ? "commander.missingArgument" : "commander.excessArguments";
  }

  /** The name of the first required argument that `args` does not reach; "" when there is none. */
  private static _missingName(node: NodeSpec, args: string[]): string {
    return node.arguments.reduce<Missing>(
      (m, a) => ({
        index: (m.index + 1) as Int,
        name: m.name !== "" ? m.name : a.required && m.index >= args.length ? a.name : "",
      }),
      { index: 0 as Int, name: "" },
    ).name;
  }

  /**
   * The message of an unknown command. The word is written only when it is in
   * the form of a name (`_named`) and a known command is suggested for it
   * ("Did you mean …"); otherwise it may be a value given in the wrong place,
   * which may be anything (a secret included), and is not written.
   */
  private static _unknownCommand(node: NodeSpec, name: string): string {
    return this._unknownWord("command", name, this._named(name) ? this._suggest(name, node.commandSuggestions) : "");
  }

  /**
   * The message of an unknown option. `--name=value` whose `--name` is an
   * option that takes no value (`_noValueFlags`) is named by that option's
   * flags as one that takes no value. Otherwise its name is written only when
   * it is a long option in the form of a name (`--` and `_named`, what comes
   * before `=` of `--name=value`) and a known option is suggested for it ("Did
   * you mean …"). Otherwise (a short option such as `-k` of `-kvalue`, a word
   * not in the form of a name such as a private key in PEM, or one no known
   * option is near) the argument is not written: it may hold a value, which may
   * be anything (a secret included). The value after `=` is never written.
   */
  private static _unknownOption(st: Level, arg: string): string {
    const flag: string = arg.indexOf("=") >= 0 ? arg.slice(0, arg.indexOf("=")) : arg;
    const noValue: string = flag.length > 2 && flag.length < arg.length && flag.startsWith("--") ? this._noValueFlags(st, flag) : "";
    return noValue !== ""
      ? "error: option '" + noValue + "' does not take a value"
      : this._unknownWord(
          "option",
          flag,
          flag.startsWith("--") && this._named(flag.slice(2)) ? this._suggest(flag, st.node.optionSuggestions) : "",
        );
  }

  /**
   * The flags of the option a long flag names that takes no value (a flag, a
   * negated flag, the version option, the help option), of the command or else
   * of its ancestors from the nearest up; "" when none does.
   */
  private static _noValueFlags(st: Level, flag: string): string {
    return [st.node, ...st.ancestors.reduce<NodeSpec[]>((acc, f) => [f.node, ...acc], [])].reduce<string>(
      (found, n) => (found !== "" ? found : this._noValueFlagsOf(n, flag)),
      "",
    );
  }

  /** The flags of the command's option a long flag names when it takes no value, its help option included; "" when none does. */
  private static _noValueFlagsOf(node: NodeSpec, flag: string): string {
    return node.helpLong === flag
      ? node.helpShort !== ""
        ? node.helpShort + ", " + flag
        : flag
      : this._find(node, flag).kind !== "value"
        ? this._find(node, flag).flags
        : "";
  }

  /** The message of an unknown command or option (`what`): the word, with the known names suggested for it, only when there are some. */
  private static _unknownWord(what: string, word: string, suggestion: string): string {
    return suggestion !== "" ? "error: unknown " + what + " '" + word + "'" + suggestion : "error: unknown " + what;
  }

  /** The word is in the form of a name: letters and digits of ASCII and `-`, the first not `-`. */
  private static _named(word: string): boolean {
    return (
      word.length > 0 &&
      this._nameChar(word.slice(0, 1), false) &&
      [...word].reduce<boolean>((all, c) => all && this._nameChar(c, true), true)
    );
  }

  /** The character is an ASCII letter or digit, or (when `hyphen`) `-`. */
  private static _nameChar(c: string, hyphen: boolean): boolean {
    return "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789".indexOf(c) >= 0 || (hyphen && c === "-");
  }

  /** The items of a list from an index on. */
  private static _drop(items: string[], from: Int): string[] {
    return items.reduce<Dropped>(
      (d, x) => ({ seen: (d.seen + 1) as Int, items: d.seen >= from ? [...d.items, x] : d.items }),
      { seen: 0 as Int, items: [] },
    ).items;
  }

  // The values of the structures above.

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

  /** The help of a command, written to stdout; exit 0. */
  private static _help(text: string): Invocation {
    return this._text("help", text, "", 0 as Int);
  }

  /**
   * An invocation that names no command to run at a command that has subcommands (or a help command naming none of them):
   * rejected at the command with commander's code `commander.help`; its message is the command's help (without the newline
   * it ends with), which the program writes to stderr without a handler for it, and exits 1.
   */
  private static _helpError(node: NodeSpec): Invocation {
    return this._usage(node, "commander.help", node.help.slice(0, node.help.length - 1));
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

  /** The end of a parse that was stopped: the version, or an error at the command. */
  private static _halted(node: NodeSpec, version: string, halt: Halt): Invocation {
    return halt.kind === "version" ? this._text("version", version + "\n", "", 0 as Int) : this._usage(node, halt.code, halt.message);
  }

  /** The outcome of an invocation not yet decided. */
  private static _pending(): Invocation {
    return this._text("", "", "", 0 as Int);
  }

  /** The facts about a command whose options have been read: `args` are the command's operands and the arguments that are not options. */
  private static _factsOf(st: Level, args: string[]): Facts {
    const processed: Argument[] = this._processed(st.node, args);
    return {
      ops: [...st.operands, ...st.scan.operands],
      rest: st.scan.unknown,
      args: args,
      message: this._argMessage(st.node, st.path !== "", args),
      code: this._argCode(st.node, args),
      choice: this._checkChoices(this._checks(st)),
      invalid: this._checkValues(this._valueChecks(st, processed)),
      mandatory: this._mandatory(st),
      violation: this._violated(st.node, this._givenKeys(st), processed),
      optionMessage: this._unknownOption(st, st.scan.unknown[0] ?? ""),
      commandMessage: this._unknownCommand(st.node, args[0] ?? ""),
      globals: this._globals(st),
      processed: processed,
    };
  }

  private static _noFacts(): Facts {
    return {
      ops: [],
      rest: [],
      args: [],
      message: "",
      code: "",
      choice: "",
      invalid: "",
      mandatory: "",
      violation: { code: "", message: "" },
      optionMessage: "",
      commandMessage: "",
      globals: [],
      processed: [],
    };
  }

  private static _noScan(): Scan {
    return {
      queue: [],
      operands: [],
      unknown: [],
      toUnknown: false,
      values: [],
      given: [],
      stop: false,
      halt: { kind: "", code: "", message: "" },
    };
  }

  private static _noOption(): OptionSpec {
    return {
      flags: "",
      short: "",
      long: "",
      key: "",
      kind: "",
      repeatable: false,
      version: false,
      hasChoices: false,
      choices: [],
      patterns: [],
      mustExist: false,
      integer: false,
      number: false,
      minimum: "",
      maximum: "",
      exclusiveMinimum: "",
      exclusiveMaximum: "",
      mandatory: false,
    };
  }

  private static _noMember(): ConstraintMember {
    return { key: "", flags: "", argument: -1 as Int, name: "" };
  }

  private static _noChild(): ChildSpec {
    return { name: "", path: "" };
  }

  /** A command the tree does not have (the tree is complete, so this is never read). */
  private static _noNode(): NodeSpec {
    return {
      path: "",
      name: "",
      options: [],
      initial: [],
      arguments: [],
      children: [],
      defaultCommand: "",
      helpCommand: "",
      helpShort: "",
      helpLong: "",
      action: "",
      commandId: "",
      llm: false,
      introspect: false,
      help: "",
      optionSuggestions: [],
      commandSuggestions: [],
      digitShortOption: false,
      constraints: [],
    };
  }
}
