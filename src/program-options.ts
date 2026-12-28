import type { Argument, NormalizedCommand, NormalizedCommandSet, NormalizedContext, NormalizedOption, Option } from "./generated/contract-types.js";

// The options a program generated from a contract accepts: the contract's
// own, and the ones the TypeScript generator adds to them. The normalizer
// gives the added ones their spellings (NormalizedContext.builtin_options).

/** The options a program adds to the options of its contract, as declared (normalizeContract adds their spellings). */
export const BUILTIN_OPTIONS: { introspect: Option; show_prompt: Option; extract: Option[] } = {
  /** Added to the program when the contract declares effects. */
  introspect: {
    name: "introspect",
    description: "Output derived policy as JSON without executing the command",
    schema: { type: "boolean" },
  },
  /** Added to an LLM-powered command that does not declare it. */
  show_prompt: {
    name: "show-prompt",
    description: "Output the constructed prompt without calling the LLM API.",
    schema: { type: "boolean", default: false },
  },
  /** The options of the built-in extract command. */
  extract: [
    { name: "all", aliases: ["a"], description: "Extract all commands.", schema: { type: "boolean", default: false } },
    { name: "include-meta", description: "Include extraction metadata.", schema: { type: "boolean", default: true } },
    { name: "format", aliases: ["F"], value_name: "format", description: "Output format (yaml or json).", schema: { type: "string", default: "yaml" } },
  ],
};

/** The command added to a program whose contract declares no command of that id. */
export const BUILTIN_EXTRACT_COMMAND = "extract";

/** The argument of the built-in extract command: the IDs of the commands to extract. */
export const BUILTIN_EXTRACT_ARGUMENT = "commands";

export function contextHasEffects(ctx: NormalizedContext): boolean {
  return ctx.command_sets.some((cs) =>
    cs.commands.some((cmd) => Boolean(cmd.effects) || cmd.all_options.some((opt) => Boolean(opt.effects))),
  );
}

/** A command that takes `--adapter` calls an LLM. */
export function commandIsLlmPowered(cmd: NormalizedCommand): boolean {
  return cmd.options.some((o) => o.name === "adapter");
}

/** The program gets the built-in extract command unless the contract declares one, or that the program has none. */
export function hasBuiltinExtract(ctx: NormalizedContext): boolean {
  return ctx.program.builtin_extract !== false && !ctx.command_sets.some((cs) => cs.commands.some((c) => c.id === BUILTIN_EXTRACT_COMMAND));
}

/** The global options of the program generated for a command set. */
export function programGlobalOptions(ctx: NormalizedContext, cs: NormalizedCommandSet): NormalizedOption[] {
  return contextHasEffects(ctx) ? [...cs.global_options, ctx.builtin_options.introspect] : cs.global_options;
}

/**
 * The global options the program registers: those of its first command set
 * (the program takes its name and global options from it), without the
 * version and help options the program adds itself.
 */
export function registeredGlobalOptions(ctx: NormalizedContext): NormalizedOption[] {
  return programGlobalOptions(ctx, ctx.command_sets[0]!).filter((opt) => opt.name !== "version" && opt.name !== "help");
}

/** A command's options in the generated program. */
export function commandOptions(ctx: NormalizedContext, cmd: NormalizedCommand): NormalizedOption[] {
  const showPrompt = ctx.builtin_options.show_prompt;
  const addsShowPrompt = commandIsLlmPowered(cmd) && !cmd.options.some((o) => o.name === showPrompt.name);
  return addsShowPrompt ? [...cmd.options, showPrompt] : cmd.options;
}

/**
 * The contract with `repeatable` on every option whose values the TypeScript program collects into an array: one of a
 * command without arguments whose `value_name` ends with `...`, which also takes the values that follow.
 */
export function withCollectedOptions(ctx: NormalizedContext): NormalizedContext {
  const collected = (o: NormalizedOption): NormalizedOption =>
    o.schema?.type !== "boolean" && /\w\.\.\.$/.test(o.value_name ?? "") ? { ...o, repeatable: true } : o;
  return {
    ...ctx,
    command_sets: ctx.command_sets.map((cs) => ({
      ...cs,
      commands: cs.commands.map((cmd) => (cmd.arguments.length === 0 ? { ...cmd, options: cmd.options.map(collected) } : cmd)),
    })),
  };
}

/** A command of the program generated from the contract. */
export interface ProgramCommand {
  /** The words that name the command on the command line (the contract's `path` of the command). */
  path: string[];
  /** The options the command accepts: its command set's global options and the command's own. */
  options: NormalizedOption[];
  /** The command's arguments, in the order the command declares them. */
  arguments: Argument[];
}

/**
 * A command of the program generated from the contract, with the contract
 * embedded as `cli-contracts generate` does: a contract command, or the
 * built-in extract command. Undefined when the program has no such command.
 */
export function programCommand(
  ctx: NormalizedContext,
  commandSetId: string,
  commandId: string,
): ProgramCommand | undefined {
  const cs = ctx.command_sets.find((c) => c.id === commandSetId);
  if (!cs) return undefined;
  const cmd = cs.commands.find((c) => c.id === commandId);
  if (cmd) return { path: cmd.path, options: [...programGlobalOptions(ctx, cs), ...commandOptions(ctx, cmd)], arguments: cmd.arguments };
  if (commandId === BUILTIN_EXTRACT_COMMAND && hasBuiltinExtract(ctx)) {
    return {
      path: [BUILTIN_EXTRACT_COMMAND],
      options: [...programGlobalOptions(ctx, cs), ...ctx.builtin_options.extract],
      arguments: [{ name: BUILTIN_EXTRACT_ARGUMENT, variadic: true }],
    };
  }
  return undefined;
}
