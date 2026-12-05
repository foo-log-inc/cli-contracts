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
  size: Int;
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
  /** The execution mode; "" when none is declared. */
  executionMode: string;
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
  /** The execution mode; "" when none is declared. */
  executionMode: string;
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
  /** The execution mode; "" when none is declared. */
  executionMode: string;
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
  /** A value option that collects every value given into a list. */
  variadic: boolean;
  /** The program's `-V, --version`. */
  version: boolean;
  /** The option has an enum: the values its contract allows are `choices`. */
  hasChoices: boolean;
  choices: string[];
}

/** An argument of a command. */
export interface ArgumentSpec {
  name: string;
  required: boolean;
  variadic: boolean;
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
 * - `run`: run the command `commandId` with `args`, `opts` and `globals` (`showPrompt`: write the prompt it returns).
 * - `introspect`: write the policy the command `commandId` derives (`--introspect`) from `globals`.
 * - `extract`: run the built-in extract command with `args` and `opts`.
 * - `help`, `version`: write `stdout` or `stderr`, and exit with `exitCode`.
 * - `usageError`: the invocation is rejected at the command `commandName` (`commandId` when it is a contract command)
 *   with `errorCode` (commander's code) and `message`; without a handler for it, write `stderr` and exit with `exitCode`.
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
  /** The flags of the variadic option that takes the values that follow; "" when none does. */
  variadic: string;
  values: Entry[];
  /** The keys of the options the invocation gave. */
  given: string[];
  /** `--` was read. */
  stop: boolean;
  halt: Halt;
}

/** An ancestor of a command, and the option values the invocation gave it. */
interface Frame {
  node: NodeSpec;
  values: Entry[];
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
  /** 0: the command's options are to be read; 1: what follows from them is to be worked out; 2: what comes of the command is to be decided. */
  phase: Int;
  scan: Scan;
  /** What follows from the options having been read; set in the second step. */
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

/** A number being incremented, its digits the lowest first. */
interface Carry {
  digits: string[];
  carry: boolean;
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

  /** Each distinct name with its size and its distance from the word. */
  private static _scoredAll(wordChars: string[], names: string[]): Scored[] {
    return names.reduce<Scored[]>(
      (acc, c) =>
        acc.some((s) => s.name === c)
          ? acc
          : [...acc, { name: c, size: [...c].length as Int, distance: this._editDistance(wordChars, [...c]) }],
      [],
    );
  }

  /** The names nearest the word: at most 3 away and more than 0.4 similar; those at the smallest distance. */
  private static _best(wordChars: string[], scored: Scored[]): Best {
    return scored.reduce<Best>(
      (acc, s) =>
        s.size > 1 && 5 * (this._max(wordChars.length as Int, s.size) - s.distance) > 2 * this._max(wordChars.length as Int, s.size)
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
   * The first option value outside the values its contract allows, as the
   * message of an invalid argument; "" when every value is allowed. The checks
   * are in the order the program tests them: the command's ancestors first,
   * then the command, each with its options in the contract's order.
   */
  private static _checkChoices(checks: ChoiceCheck[]): string {
    return checks.reduce<string>(
      (found, c) =>
        found !== ""
          ? found
          : c.given.filter((v) => !c.choices.includes(v)).length > 0
            ? "error: option '" +
              c.flags +
              "' argument '" +
              (c.given.filter((v) => !c.choices.includes(v))[0] ?? "") +
              "' is invalid. Allowed choices are " +
              c.choices.join(", ") +
              "."
            : "",
      "",
    );
  }

  /**
   * The output of the built-in extract command: the contract's document, with
   * or without its metadata, or filtered to the commands whose ids are given
   * (a command's id, `<set>.<id>`, or the prefix of an id before a `.`).
   * `extractedAt` stands where the time of the invocation goes; the caller
   * replaces it.
   */
  @behavior
  static extractDocument(spec: ExtractSpec, ids: string[], all: boolean, includeMeta: boolean, format: string): ExtractResult {
    const missing: boolean = ids.length === 0 && !all;
    const whole: string = this._wholeDocument(spec, includeMeta, format);
    const filtered: string = this._filteredDocument(spec, ids);
    const stdout: string = missing ? "" : all || ids.length === 0 ? whole : filtered;
    const stderr: string = missing ? '{"code":"INVALID_ARGS","message":"Specify command IDs or use --all"}\n' : "";
    const exitCode: Int = missing ? (2 as Int) : (0 as Int);
    return { stdout, stderr, exitCode };
  }

  /** The document of one of the four outputs, by format and metadata. */
  private static _wholeDocument(spec: ExtractSpec, includeMeta: boolean, format: string): string {
    const document: string =
      format === "json"
        ? includeMeta
          ? spec.jsonWithMeta
          : spec.jsonWithoutMeta
        : includeMeta
          ? spec.yamlWithMeta
          : spec.yamlWithoutMeta;
    return document;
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

  /** The policy a command derives, with the names of the options that are active (`--introspect`). */
  @behavior
  static introspect(commandId: string, def: PolicyDef, values: Record<string, OptionValue>): Introspection {
    return {
      command: commandId,
      activeOptions: def.options.reduce<string[]>((acc, o) => (this._active(o, values) ? [...acc, o.name] : acc), []),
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
      executionMode: "",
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
        executionMode: acc.executionMode !== "" ? acc.executionMode : s.effects.executionMode,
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
    const toStdout: boolean = exits.some((e) => e.code === outcome.exitCode && e.stdout);
    const toStderr: boolean = exits.some((e) => e.code === outcome.exitCode && e.stderr);
    const stream: string = failed ? "stderr" : toStdout ? "stdout" : toStderr ? "stderr" : "none";
    const textFailure: boolean = exits.some((e) => e.code === outcome.exitCode && e.stderrFormat === "text");
    const format: string = failed ? (textFailure ? "text" : "json") : toStdout && formatOption !== "json" ? "yaml" : "json";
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
   * the subcommand it names, which parses them again. `levels` has three items per
   * level of the tree (the generator writes `0` as many times as three times the tree's height plus three): a command's
   * options are read in the first step, what follows from them is worked out in the second, and what comes of the command
   * is decided in the third. The arguments of a command are read one by one in an
   * inner step per character of what is left (a combined short option's rest is
   * read again as an argument of its own).
   *
   * The helpers are single expressions with their values as parameters: a
   * helper that binds a value in a callback cannot be generated.
   */
  @behavior
  static parseInvocation(tree: NodeSpec[], levels: Int[], version: string, argv: string[]): Invocation {
    const end: Level = levels.reduce<Level>(
      (st, _l) => this._level(tree, version, st),
      this._levelOf(
        this._pending(),
        [],
        "",
        this._nodeAt(tree, ""),
        this._nodeAt(tree, "").initial,
        [],
        argv,
        0 as Int,
        this._noScan(),
        this._noFacts(),
      ),
    );
    return end.done;
  }

  /** The parse of the command the invocation has reached, unless it is decided: its options are read, then what follows is worked out, then it is decided. */
  private static _level(tree: NodeSpec[], version: string, st: Level): Level {
    return st.done.kind !== ""
      ? st
      : st.phase === 0
        ? this._scanned(st)
        : st.phase === 1
          ? this._prepared(st)
          : this._routed(tree, version, st);
  }

  /** The options of the command are read, into `scan`; the next step works out what follows from them. */
  private static _scanned(st: Level): Level {
    return this._levelOf(
      this._pending(),
      st.ancestors,
      st.path,
      st.node,
      st.values,
      st.operands,
      st.unknown,
      1 as Int,
      this._scan(st.node, st),
      st.facts,
    );
  }

  /**
   * What follows from the options of the command having been read, each worked
   * out once: the operands and the arguments, the error of the arguments, the
   * option values outside an enum, and what a handler receives.
   */
  private static _prepared(st: Level): Level {
    return this._levelOf(
      this._pending(),
      st.ancestors,
      st.path,
      st.node,
      st.values,
      st.operands,
      st.unknown,
      2 as Int,
      st.scan,
      this._factsOf(st, [...st.operands, ...st.scan.operands, ...st.scan.unknown]),
    );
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
        variadic: "",
        values: st.values,
        given: [],
        stop: false,
        halt: this._noHalt(),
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
      ? this._scanOf(
          [],
          sc.toUnknown ? sc.operands : [...sc.operands, ...rest],
          sc.toUnknown ? [...sc.unknown, arg, ...rest] : sc.unknown,
          sc.toUnknown,
          sc.variadic,
          sc.values,
          sc.given,
          true,
          sc.halt,
        )
      : sc.variadic !== "" && (!this._maybeOption(arg) || this._negativeNumber(node, arg))
        ? this._emit(sc, this._optionByFlags(node, sc.variadic), this._valueEntry(sc, this._optionByFlags(node, sc.variadic), arg), rest, sc.variadic)
        : this._plain(
            node,
            this._scanOf(sc.queue, sc.operands, sc.unknown, sc.toUnknown, "", sc.values, sc.given, sc.stop, sc.halt),
            arg,
            rest,
          );
  }

  /** Reads an argument that is not a value of a variadic option. */
  private static _plain(node: NodeSpec, sc: Scan, arg: string, rest: string[]): Scan {
    return this._maybeOption(arg) && this._find(node, arg).flags !== ""
      ? this._known(sc, this._find(node, arg), rest)
      : this._grouped(node, sc, arg, rest);
  }

  /** Reads an option the command has: the next argument is its value when it takes one. */
  private static _known(sc: Scan, opt: OptionSpec, rest: string[]): Scan {
    return opt.kind === "value"
      ? rest.length === 0
        ? this._scanOf(
            rest,
            sc.operands,
            sc.unknown,
            sc.toUnknown,
            sc.variadic,
            sc.values,
            sc.given,
            sc.stop,
            this._halt("usageError", "commander.optionMissingArgument", "error: option '" + opt.flags + "' argument missing"),
          )
        : this._emit(sc, opt, this._valueEntry(sc, opt, rest[0] ?? ""), this._drop(rest, 1 as Int), opt.variadic ? opt.flags : "")
      : this._emit(sc, opt, this._flagEntry(opt), rest, opt.variadic ? opt.flags : "");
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
      ? this._emit(sc, opt, this._valueEntry(sc, opt, tail), rest, "")
      : this._emit(sc, opt, this._flagEntry(opt), ["-" + tail, ...rest], "");
  }

  /** Reads a known long option with its value (`--foo=bar`), or else an argument no option takes. */
  private static _withValue(node: NodeSpec, sc: Scan, arg: string, rest: string[]): Scan {
    return arg.startsWith("--") && arg.indexOf("=") > 2 && this._find(node, arg.slice(0, arg.indexOf("="))).kind === "value"
      ? this._emit(
          sc,
          this._find(node, arg.slice(0, arg.indexOf("="))),
          this._valueEntry(sc, this._find(node, arg.slice(0, arg.indexOf("="))), arg.slice(arg.indexOf("=") + 1)),
          rest,
          "",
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
    return this._scanOf(
      rest,
      toUnknown ? sc.operands : [...sc.operands, arg],
      toUnknown ? [...sc.unknown, arg] : sc.unknown,
      toUnknown,
      "",
      sc.values,
      sc.given,
      false,
      sc.halt,
    );
  }

  /** An option's value taken (commander's addOption); the program's `--version` ends the parse. */
  private static _emit(sc: Scan, opt: OptionSpec, entry: Entry, queue: string[], variadic: string): Scan {
    return opt.version
      ? this._scanOf(queue, sc.operands, sc.unknown, sc.toUnknown, variadic, sc.values, sc.given, sc.stop, this._halt("version", "", ""))
      : this._scanOf(
          queue,
          sc.operands,
          sc.unknown,
          sc.toUnknown,
          variadic,
          this._setEntry(sc.values, entry),
          sc.given.includes(opt.key) ? sc.given : [...sc.given, opt.key],
          sc.stop,
          sc.halt,
        );
  }

  /** The value a flag sets: true, or false for a negated one. */
  private static _flagEntry(opt: OptionSpec): Entry {
    return this._entry(opt.key, "bool", opt.kind !== "negate", "", []);
  }

  /**
   * The value an option takes: a variadic option's value replaces the default
   * and is added to the values given before it.
   */
  private static _valueEntry(sc: Scan, opt: OptionSpec, value: string): Entry {
    return this._entry(
      opt.key,
      opt.variadic ? "strings" : "string",
      false,
      opt.variadic ? "" : value,
      opt.variadic
        ? sc.given.includes(opt.key) && this._isStrings(sc.values, opt.key)
          ? [...this._stringsOf(sc.values, opt.key), value]
          : [value]
        : [],
    );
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

  /** The option with these flags. */
  private static _optionByFlags(node: NodeSpec, flags: string): OptionSpec {
    return node.options.reduce<OptionSpec>((found, o) => (found.flags === "" && o.flags === flags ? o : found), this._noOption());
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
            ? this._finish(st, this._helpError(st.node.help))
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
        : this._finish(st, this._helpError(st.node.help));
  }

  /** The help command (`help [command]`): the help of the command it names, else an error. */
  private static _helpFor(tree: NodeSpec[], node: NodeSpec, name: string): Invocation {
    return name === ""
      ? this._help(node.help)
      : this._child(node, name).path !== ""
        ? this._help(this._nodeAt(tree, this._child(node, name).path).help)
        : this._helpError(node.help);
  }

  /** One of the arguments is the command's help flag. */
  private static _helpRequested(node: NodeSpec, args: string[]): boolean {
    return args.some((a) => (node.helpShort !== "" && a === node.helpShort) || (node.helpLong !== "" && a === node.helpLong));
  }

  /** The parse goes on in a subcommand, with what is left. */
  private static _descend(tree: NodeSpec[], st: Level, path: string, operands: string[], unknown: string[]): Level {
    return this._levelOf(
      this._pending(),
      [...st.ancestors, this._frame(st.node, st.scan.values)],
      path,
      this._nodeAt(tree, path),
      this._nodeAt(tree, path).initial,
      operands,
      unknown,
      0 as Int,
      this._noScan(),
      this._noFacts(),
    );
  }

  /** The parse ends with an outcome. */
  private static _finish(st: Level, done: Invocation): Level {
    return this._levelOf(
      done,
      st.ancestors,
      st.path,
      st.node,
      st.values,
      [],
      [],
      0 as Int,
      this._noScan(),
      this._noFacts(),
    );
  }

  /** The command has no subcommand to run: an unknown option or command, a wrong number of arguments, or its action. */
  private static _act(st: Level): Invocation {
    return st.node.action !== ""
      ? st.facts.rest.length > 0
        ? this._usage(st.node, "commander.unknownOption", st.facts.optionMessage)
        : st.facts.message !== ""
          ? this._usage(st.node, st.facts.code, st.facts.message)
          : st.facts.choice !== ""
            ? this._usage(st.node, "commander.invalidArgument", st.facts.choice)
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
            ? this._helpError(st.node.help)
            : this._ended(st);
  }

  /** A command without an action ends: the error of its arguments, else nothing to run. */
  private static _ended(st: Level): Invocation {
    return st.facts.message !== "" ? this._usage(st.node, st.facts.code, st.facts.message) : this._text("none", "", "", 0 as Int);
  }

  /** What the command's action is: extract, the policy of the command, or the command. */
  private static _ran(st: Level): Invocation {
    return st.node.action === "extract"
      ? this._invocation("extract", st.node, st.facts.processed, st.scan.values, st.facts.globals, false)
      : st.node.introspect && this._truthy(st.facts.globals, "introspect")
        ? this._invocation("introspect", st.node, st.facts.processed, st.scan.values, st.facts.globals, false)
        : this._invocation(
            "run",
            st.node,
            st.facts.processed,
            st.scan.values,
            st.facts.globals,
            st.node.llm && this._truthy(st.scan.values, "showPrompt"),
          );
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

  /** The arguments a handler receives: a string, a missing optional one, or the rest for a variadic one. */
  private static _processed(node: NodeSpec, args: string[]): Argument[] {
    return node.arguments.reduce<Processed>(
      (p, a) => ({
        index: (p.index + 1) as Int,
        items: [
          ...p.items,
          a.variadic
            ? this._argument("strings", "", this._drop(args, p.index))
            : p.index < args.length
              ? this._argument("string", args[p.index] ?? "", [])
              : this._argument("none", "", []),
        ],
      }),
      { index: 0 as Int, items: [] },
    ).items;
  }

  /** The message of the first argument a command requires that is missing, or else of too many arguments; "" when neither. */
  private static _argMessage(node: NodeSpec, sub: boolean, args: string[]): string {
    return this._argMessageOf(node, sub, args, this._missingName(node, args));
  }

  private static _argMessageOf(node: NodeSpec, sub: boolean, args: string[], missing: string): string {
    return missing !== ""
      ? "error: missing required argument '" + missing + "'"
      : !node.arguments.some((a) => a.variadic) && args.length > node.arguments.length
        ? this._excess(
            sub ? " for '" + node.name + "'" : "",
            this._decimal(node.arguments.map<string>((a) => a.name)),
            this._decimal(args),
            node.arguments.length === 1,
          )
        : "";
  }

  /** The code of the error `_argMessage` gives. */
  private static _argCode(node: NodeSpec, args: string[]): string {
    return this._missingName(node, args) !== "" ? "commander.missingArgument" : "commander.excessArguments";
  }

  /** The message of too many arguments; `one` when the command takes one argument (the noun is then singular). */
  private static _excess(forName: string, expected: string, got: string, one: boolean): string {
    return one
      ? "error: too many arguments" + forName + ". Expected " + expected + " argument but got " + got + "."
      : "error: too many arguments" + forName + ". Expected " + expected + " arguments but got " + got + ".";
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

  /** The number of items, in decimal (an integer has no text in the vocabulary, so the items are counted). */
  private static _decimal(items: string[]): string {
    return items
      .reduce<string[]>((digits, _x) => this._increment(digits), ["0"])
      .reduce<string[]>((acc, d) => [d, ...acc], [])
      .join("");
  }

  /** A number plus one, its digits the lowest first. */
  private static _increment(digits: string[]): string[] {
    return this._carried(
      digits.reduce<Carry>(
        (c, d) =>
          c.carry
            ? d === "9"
              ? { digits: [...c.digits, "0"], carry: true }
              : { digits: [...c.digits, this._next(d)], carry: false }
            : { digits: [...c.digits, d], carry: false },
        { digits: [], carry: true },
      ),
    );
  }

  private static _carried(c: Carry): string[] {
    return c.carry ? [...c.digits, "1"] : c.digits;
  }

  /** The digit after a digit below 9. */
  private static _next(d: string): string {
    return "0123456789".slice("0123456789".indexOf(d) + 1, "0123456789".indexOf(d) + 2);
  }

  /** The message of an unknown command, with the commands it may have meant. */
  private static _unknownCommand(node: NodeSpec, name: string): string {
    return "error: unknown command '" + name + "'" + this._suggest(name, node.commandSuggestions);
  }

  /** The message of an unknown option, with the options it may have meant. */
  private static _unknownOption(node: NodeSpec, flag: string): string {
    return (
      "error: unknown option '" + flag + "'" + (flag.startsWith("--") ? this._suggest(flag, node.optionSuggestions) : "")
    );
  }

  /** The items of a list from an index on. */
  private static _drop(items: string[], from: Int): string[] {
    return items.reduce<Dropped>(
      (d, x) => ({ seen: (d.seen + 1) as Int, items: d.seen >= from ? [...d.items, x] : d.items }),
      { seen: 0 as Int, items: [] },
    ).items;
  }

  // The values of the structures above.

  private static _entry(key: string, kind: string, bool: boolean, text: string, strings: string[]): Entry {
    return { key: key, kind: kind, bool: bool, text: text, strings: strings };
  }

  private static _scanOf(
    queue: string[],
    operands: string[],
    unknown: string[],
    toUnknown: boolean,
    variadic: string,
    values: Entry[],
    given: string[],
    stop: boolean,
    halt: Halt,
  ): Scan {
    return {
      queue: queue,
      operands: operands,
      unknown: unknown,
      toUnknown: toUnknown,
      variadic: variadic,
      values: values,
      given: given,
      stop: stop,
      halt: halt,
    };
  }

  /** The invocation of a command's action. */
  private static _invocation(
    kind: string,
    node: NodeSpec,
    args: Argument[],
    opts: Entry[],
    globals: Entry[],
    showPrompt: boolean,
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
    };
  }

  /** The help of a command, written to stdout; exit 0. */
  private static _help(text: string): Invocation {
    return this._text("help", text, "", 0 as Int);
  }

  /** The help of a command shown for an error, written to stderr; exit 1. */
  private static _helpError(text: string): Invocation {
    return this._text("help", "", text, 1 as Int);
  }

  /** An invocation rejected at a command. */
  private static _usage(node: NodeSpec, code: string, message: string): Invocation {
    return {
      kind: "usageError",
      commandId: node.commandId,
      commandName: node.name,
      args: [],
      opts: [],
      globals: [],
      showPrompt: false,
      stdout: "",
      stderr: message + "\n",
      exitCode: 1 as Int,
      errorCode: code,
      message: message,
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

  private static _levelOf(
    done: Invocation,
    ancestors: Frame[],
    path: string,
    node: NodeSpec,
    values: Entry[],
    operands: string[],
    unknown: string[],
    phase: Int,
    scan: Scan,
    facts: Facts,
  ): Level {
    return {
      done: done,
      ancestors: ancestors,
      path: path,
      node: node,
      values: values,
      operands: operands,
      unknown: unknown,
      phase: phase,
      scan: scan,
      facts: facts,
    };
  }

  /** The facts about a command whose options have been read: `args` are the command's operands and the arguments that are not options. */
  private static _factsOf(st: Level, args: string[]): Facts {
    return {
      ops: [...st.operands, ...st.scan.operands],
      rest: st.scan.unknown,
      args: args,
      message: this._argMessage(st.node, st.path !== "", args),
      code: this._argCode(st.node, args),
      choice: this._checkChoices(this._checks(st)),
      optionMessage: this._unknownOption(st.node, st.scan.unknown[0] ?? ""),
      commandMessage: this._unknownCommand(st.node, args[0] ?? ""),
      globals: this._globals(st),
      processed: this._processed(st.node, args),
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
      optionMessage: "",
      commandMessage: "",
      globals: [],
      processed: [],
    };
  }

  private static _noScan(): Scan {
    return this._scanOf([], [], [], false, "", [], [], false, this._noHalt());
  }

  private static _noHalt(): Halt {
    return this._halt("", "", "");
  }

  private static _halt(kind: string, code: string, message: string): Halt {
    return { kind: kind, code: code, message: message };
  }

  private static _frame(node: NodeSpec, values: Entry[]): Frame {
    return { node: node, values: values };
  }

  private static _argument(kind: string, value: string, values: string[]): Argument {
    return { kind: kind, value: value, values: values };
  }

  private static _noOption(): OptionSpec {
    return { flags: "", short: "", long: "", key: "", kind: "", variadic: false, version: false, hasChoices: false, choices: [] };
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
    };
  }
}
