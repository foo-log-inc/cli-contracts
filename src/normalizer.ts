import type {
  Argument,
  BuiltinOptions,
  CliContractsDocument,
  CommandSet,
  NormalizedCommand,
  NormalizedCommandSet,
  NormalizedContext,
  NormalizedExit,
  NormalizedOption,
  Option,
} from "./generated/contract-types.js";
import { knownKeys, optionSpellings } from "./contract-source.js";
import { BUILTIN_OPTIONS } from "./program-options.js";

// The types of the normalized context (the input of the generators and of the renderers) are generated from
// schemas/cli-reference-view.schema.json (the Contract cli.reference-view).

// Argument/Option schemas accept unknown keys so the validator can warn on
// unknown-key typos (#83). To keep normalized output — and therefore all
// generated artifacts — free of those passthrough'd keys, strip each object
// down to its known schema fields here (identical to the pre-passthrough
// behavior, where a plain z.object() dropped unknown keys at parse time).
const KNOWN_ARGUMENT_KEYS = knownKeys("Argument");
const KNOWN_OPTION_KEYS = knownKeys("Option");

function pickKnown<T extends object>(obj: T, knownKeys: Set<string>): T {
  return Object.fromEntries(Object.entries(obj).filter(([key]) => knownKeys.has(key))) as T;
}

function stripArgument(arg: Argument): Argument {
  return pickKnown(arg, KNOWN_ARGUMENT_KEYS);
}

/**
 * The known keys of each option of a list, and the spellings it is given on the command line: `spellings` holds those of each option
 * of the list, in its order (optionSpellings, the output of the operation that declares the rule of the spellings).
 */
function normalizeOptionList(options: Option[], spellings: string[][]): NormalizedOption[] {
  if (spellings.length !== options.length) {
    throw new Error(`the spellings of ${spellings.length} options were given for a list of ${options.length} options`);
  }
  return options.map((opt, i) => ({ ...pickKnown(opt, KNOWN_OPTION_KEYS), spellings: spellings[i]! }));
}

/** The name of the one command set of the document that normalizeOptions builds. */
const OPTIONS_SET = "options";

/** Options that no document declares, with the spellings that the same options of a document would be given. */
export async function normalizeOptions(options: Option[]): Promise<NormalizedOption[]> {
  const doc: CliContractsDocument = {
    cli_contracts: "0.1.0",
    info: { title: OPTIONS_SET, version: "0.0.0" },
    // The type of an option of a document also admits the `x-` members, which an Option does not declare.
    command_sets: { [OPTIONS_SET]: { global_options: options as CommandSet["global_options"], commands: {} } },
  };
  return normalizeOptionList(options, (await optionSpellings(doc)).of(OPTIONS_SET));
}

/** The options that a program generated from a contract adds (src/program-options.ts), normalized once: they are the same for every contract. */
let builtinOptions: Promise<BuiltinOptions> | undefined;

function normalizedBuiltinOptions(): Promise<BuiltinOptions> {
  builtinOptions ??= normalizeOptions([BUILTIN_OPTIONS.introspect, BUILTIN_OPTIONS.show_prompt, ...BUILTIN_OPTIONS.extract]).then(
    ([introspect, show_prompt, ...extract]) => ({ introspect: introspect!, show_prompt: show_prompt!, extract }),
    (error: unknown) => {
      builtinOptions = undefined;
      throw error;
    },
  );
  return builtinOptions;
}

/**
 * Converts a parsed contract document into a normalized generator context.
 * Maps are converted to arrays for template iteration. Derived fields
 * (path, invocation, full_id, the spellings of the options) are computed.
 * The document satisfies the Schema of the document.
 */
export async function normalizeContract(
  doc: CliContractsDocument,
): Promise<NormalizedContext> {
  const spellings = await optionSpellings(doc);
  const command_sets: NormalizedCommandSet[] = [];

  for (const [setId, cs] of Object.entries(doc.command_sets)) {
    const executable = cs.executable ?? setId;
    const global_options = normalizeOptionList(cs.global_options ?? [], spellings.of(setId));

    const commands: NormalizedCommand[] = [];
    for (const [cmdId, cmd] of Object.entries(cs.commands)) {
      const pathSegments = cmd.path ?? cmdId.split(".");
      const invocation = [executable, ...pathSegments].join(" ");

      const exits: NormalizedExit[] = [];
      for (const [code, exit] of Object.entries(cmd.exits)) {
        exits.push({
          exit_code: Number(code),
          description: exit.description,
          stdout: exit.stdout,
          stderr: exit.stderr,
          files: exit.files,
        });
      }
      exits.sort((a, b) => a.exit_code - b.exit_code);

      const extensions: Record<string, unknown> = {};
      for (const [key, val] of Object.entries(cmd)) {
        if (key.startsWith("x-")) {
          extensions[key] = val;
        }
      }

      const options = normalizeOptionList(cmd.options ?? [], spellings.of(setId, cmdId));
      commands.push({
        id: cmdId,
        full_id: `${setId}.${cmdId}`,
        path: pathSegments,
        invocation,
        summary: cmd.summary,
        description: cmd.description,
        usage: cmd.usage,
        arguments: (cmd.arguments ?? []).map(stripArgument),
        options,
        all_options: [...global_options, ...options],
        effects: cmd.effects,
        constraints: cmd.constraints,
        streams: cmd.streams,
        signals: cmd.signals,
        exits,
        examples: cmd.examples,
        deprecated: cmd.deprecated,
        extensions,
      });
    }

    const setExtensions: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(cs)) {
      if (key.startsWith("x-")) {
        setExtensions[key] = val;
      }
    }

    command_sets.push({
      id: setId,
      executable,
      summary: cs.summary,
      description: cs.description,
      global_options,
      env: cs.env ?? {},
      commands,
      groups: cs.groups ?? {},
      extensions: setExtensions,
    });
  }

  return {
    spec_version: doc.cli_contracts,
    info: doc.info,
    command_sets,
    components: doc.components ?? {},
    builtin_options: await normalizedBuiltinOptions(),
  };
}
