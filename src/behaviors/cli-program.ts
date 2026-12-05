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
  /** `json` or `yaml`. */
  format: string;
  exitCode: Int;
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
  @behavior
  static suggestSimilar(word: string, candidates: string[]): string {
    const searchingOptions = word.startsWith("--");
    const wordChars: string[] = [...(searchingOptions ? word.slice(2) : word)];
    const unique: string[] = candidates.reduce<string[]>((acc, c) => (acc.includes(c) ? acc : [...acc, c]), []);
    const names: string[] = unique.map((c) => (searchingOptions ? c.slice(2) : c));
    const scored: Scored[] = names.reduce<Scored[]>(
      (acc, c) => [
        ...acc,
        { name: c, size: [...c].length as Int, distance: this._editDistance(wordChars, [...c]) },
      ],
      [],
    );
    const init: Best = { distance: 3 as Int, similar: [] };
    const best: Best = scored.reduce<Best>(
      (acc, s) =>
        s.size > 1 && 5 * (this._max(wordChars.length as Int, s.size) - s.distance) > 2 * this._max(wordChars.length as Int, s.size)
          ? s.distance < acc.distance
            ? { distance: s.distance, similar: [s.name] }
            : s.distance === acc.distance
              ? { distance: acc.distance, similar: [...acc.similar, s.name] }
              : acc
          : acc,
      init,
    );
    const shown: string[] = best.similar.map((c) => (searchingOptions ? "--" + c : c));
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
  @behavior
  static checkChoices(checks: ChoiceCheck[]): string {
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
   * A failure is written to stderr as JSON. A result is written where the exit
   * declares it: to stdout in the format asked for (`json`, else `yaml`), else
   * to stderr as JSON; an exit that declares neither writes nothing.
   */
  @behavior
  static resolveExit(exits: DeclaredExit[], formatOption: string, outcome: HandlerOutcome): ResolvedExit {
    const failed: boolean = outcome.errorCode !== "";
    const toStdout: boolean = exits.some((e) => e.code === outcome.exitCode && e.stdout);
    const toStderr: boolean = exits.some((e) => e.code === outcome.exitCode && e.stderr);
    const stream: string = failed ? "stderr" : toStdout ? "stdout" : toStderr ? "stderr" : "none";
    const format: string = !failed && toStdout && formatOption !== "json" ? "yaml" : "json";
    return { stream, format, exitCode: outcome.exitCode };
  }
}
