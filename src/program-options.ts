import type { NormalizedCommand, NormalizedCommandSet, NormalizedContext, NormalizedOption, Option } from "./generated/contract-types.js";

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

export function contextHasEffects(ctx: NormalizedContext): boolean {
  return ctx.command_sets.some((cs) =>
    cs.commands.some((cmd) => Boolean(cmd.effects) || cmd.all_options.some((opt) => Boolean(opt.effects))),
  );
}

/** A command that takes `--adapter` calls an LLM. */
export function commandIsLlmPowered(cmd: NormalizedCommand): boolean {
  return cmd.options.some((o) => o.name === "adapter");
}

/** The program gets the built-in extract command unless the contract declares one. */
export function hasBuiltinExtract(ctx: NormalizedContext): boolean {
  return !ctx.command_sets.some((cs) => cs.commands.some((c) => c.id === BUILTIN_EXTRACT_COMMAND));
}

/** The global options of the program generated for a command set. */
export function programGlobalOptions(ctx: NormalizedContext, cs: NormalizedCommandSet): NormalizedOption[] {
  return contextHasEffects(ctx) ? [...cs.global_options, ctx.builtin_options.introspect] : cs.global_options;
}

/** A command's options in the generated program. */
export function commandOptions(ctx: NormalizedContext, cmd: NormalizedCommand): NormalizedOption[] {
  const showPrompt = ctx.builtin_options.show_prompt;
  const addsShowPrompt = commandIsLlmPowered(cmd) && !cmd.options.some((o) => o.name === showPrompt.name);
  return addsShowPrompt ? [...cmd.options, showPrompt] : cmd.options;
}

/**
 * The options the program generated from the contract, with the contract
 * embedded as `cli-contracts generate` does, accepts for a command: its
 * command set's global options and the command's own. Undefined when the
 * program has no such command.
 */
export function acceptedOptions(
  ctx: NormalizedContext,
  commandSetId: string,
  commandId: string,
): NormalizedOption[] | undefined {
  const cs = ctx.command_sets.find((c) => c.id === commandSetId);
  if (!cs) return undefined;
  const cmd = cs.commands.find((c) => c.id === commandId);
  if (cmd) return [...programGlobalOptions(ctx, cs), ...commandOptions(ctx, cmd)];
  if (commandId === BUILTIN_EXTRACT_COMMAND && hasBuiltinExtract(ctx)) {
    return [...programGlobalOptions(ctx, cs), ...ctx.builtin_options.extract];
  }
  return undefined;
}
