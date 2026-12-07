/**
 * Semantic validator for CLI Contracts documents.
 *
 * Structural validation (required fields, types, value constraints) is
 * handled by the Schema of the Contracts, checked by contract-source.ts, at parse time. The rules
 * that the Schema of the document declares with a code (unknown keys, the stream schema vs framing
 * conflict, the type and the Schema of x-agent) are diagnostics of the document that
 * contract-source.ts reports (schemaDiagnostics). This module adds them to the higher-level
 * semantic checks:
 *
 *  - duplicate command paths within a command set
 *  - duplicate argument / option names
 *  - duplicate option aliases
 *  - variadic argument placement
 *  - exit code range (0-255)
 *  - unresolved $ref targets
 *  - empty command set warnings
 *  - constraint references to unknown option / argument names
 *
 * Enforcement layer note (see also README "Constraints" section):
 * The `constraints` block (mutuallyExclusive / requiredOneOf / requiredTogether)
 * is enforced HERE, at contract-validation time, only as a *reference integrity*
 * check: every name it lists must resolve to a real option, alias, or argument
 * declared on the same command (or a global option of its command set). It is a
 * static check on the contract document. cli-contracts does NOT itself parse
 * end-user CLI invocations, so the *behavioral* semantics of the constraints
 * (rejecting a runtime invocation that supplies two mutually-exclusive options,
 * etc.) are the responsibility of the target CLI's own argument parser at
 * runtime; the contract merely declares them.
 */

import type { Diagnostic, ValidateResult } from "./generated/types.js";
import type { CliContractsDocument, CommandSet, Command, Option, Argument, Effects, XAgent } from "./generated/contract-types.js";
import { schemaDiagnostics, xagentViolations } from "./contract-source.js";
import { validateRefs } from "./ref-resolver.js";
import { optionSpellings } from "./option-flags.js";

/** The command's `x-agent` extension: any value, as validateContract takes a value that the Schema has not checked. */
function xAgentOf(cmd: Command): unknown {
  return cmd["x-agent"];
}

/** Whether `diagnostics` holds an error at `path` or below it: for an x-agent, a violation of its Schema. */
function hasErrorWithin(diagnostics: readonly Diagnostic[], path: string): boolean {
  return diagnostics.some(
    (d) => d.severity === "error" && (d.path === path || d.path.startsWith(`${path}/`)),
  );
}

export async function validateContract(
  doc: CliContractsDocument,
  options: { basePath?: string; resolveExternalRefs?: boolean } = {},
): Promise<ValidateResult> {
  // The diagnostics that the Schema of the document declares come first: the checks of an x-agent read them.
  const diagnostics: Diagnostic[] = await schemaDiagnostics("cli.document", doc);

  await validateCommandSets(doc, diagnostics);
  validateRefsIntegrity(doc, diagnostics, options);

  const errors = diagnostics.filter((d) => d.severity === "error");
  const warnings = diagnostics.filter((d) => d.severity === "warning");

  return {
    valid: errors.length === 0,
    error_count: errors.length,
    warning_count: warnings.length,
    errors,
    warnings,
  };
}

/**
 * The diagnostics of the x-agent `xAgent` of the command at `basePath`: the violations of its Schema (xagent-invalid-type,
 * xagent-schema-error, which the Schema of the document declares), else the warnings of an x-agent.
 */
export async function validateXAgent(
  xAgent: unknown,
  basePath: string,
): Promise<Diagnostic[]> {
  const path = `${basePath}/x-agent`;
  const diagnostics = (await xagentViolations(xAgent)).map((d) => ({ ...d, path: `${path}${d.path}` }));
  if (hasErrorWithin(diagnostics, path)) return diagnostics;
  return [...diagnostics, ...xAgentWarnings(xAgent as XAgent, path)];
}

/** The warnings of an x-agent that satisfies its Schema; `path` is the position of the x-agent. */
function xAgentWarnings(data: XAgent, path: string): Diagnostic[] {
  const diagnostics: Diagnostic[] = [];

  if (
    (data.risk_level === "high" || data.risk_level === "critical") &&
    data.requires_confirmation !== true
  ) {
    diagnostics.push({
      path,
      message: `risk_level is "${data.risk_level}" but requires_confirmation is not true`,
      rule: "xagent-high-risk-no-confirmation",
      severity: "warning",
    });
  }

  if (
    data.side_effects &&
    data.side_effects.length > 0 &&
    data.idempotent === undefined
  ) {
    diagnostics.push({
      path,
      message: "Command has side_effects but idempotent is not declared",
      rule: "xagent-side-effects-no-idempotent",
      severity: "warning",
    });
  }

  return diagnostics;
}

async function validateCommandSets(
  doc: CliContractsDocument,
  diagnostics: Diagnostic[],
): Promise<void> {
  for (const setId of Object.keys(doc.command_sets)) {
    const basePath = `/command_sets/${setId}`;
    const cs = doc.command_sets[setId];

    if (cs.global_options) {
      validateOptions(cs.global_options, `${basePath}/global_options`, diagnostics);
    }

    await validateCommands(doc, cs, setId, basePath, diagnostics);
  }
}

async function validateCommands(
  doc: CliContractsDocument,
  cs: CommandSet,
  setId: string,
  basePath: string,
  diagnostics: Diagnostic[],
): Promise<void> {
  const cmdIds = Object.keys(cs.commands);
  if (cmdIds.length === 0) {
    diagnostics.push({
      path: `${basePath}/commands`,
      message: `Command set "${setId}" has no commands`,
      rule: "empty-commands",
      severity: "warning",
    });
    return;
  }

  const pathMap = new Map<string, string>();
  for (const cmdId of cmdIds) {
    const cmd = cs.commands[cmdId];
    const cmdPath = (cmd.path ?? cmdId.split(".")).join(" ");
    if (pathMap.has(cmdPath)) {
      diagnostics.push({
        path: `${basePath}/commands/${cmdId}`,
        message: `Duplicate command path "${cmdPath}" (conflicts with "${pathMap.get(cmdPath)}")`,
        rule: "duplicate-command-path",
        severity: "error",
      });
    } else {
      pathMap.set(cmdPath, cmdId);
    }

    await validateCommand(
      doc,
      cmd,
      cmdId,
      `${basePath}/commands/${cmdId}`,
      cs.global_options ?? [],
      diagnostics,
    );
  }

  validateGroups(cs, setId, basePath, diagnostics);
}

/**
 * Warns when a `groups` entry references a dotted-path prefix that no command
 * is actually nested under, since such an entry produces no generated output.
 */
function validateGroups(
  cs: CommandSet,
  _setId: string,
  basePath: string,
  diagnostics: Diagnostic[],
): void {
  if (!cs.groups) return;

  // Collect every ancestor prefix of every command path (dotted).
  const prefixes = new Set<string>();
  for (const cmdId of Object.keys(cs.commands)) {
    const cmd = cs.commands[cmdId];
    const segments = cmd.path ?? cmdId.split(".");
    for (let depth = 1; depth < segments.length; depth++) {
      prefixes.add(segments.slice(0, depth).join("."));
    }
  }

  for (const groupPath of Object.keys(cs.groups)) {
    if (!prefixes.has(groupPath)) {
      diagnostics.push({
        path: `${basePath}/groups/${groupPath}`,
        message: `Group "${groupPath}" has no commands nested under it; the group description will not be emitted`,
        rule: "orphan-group",
        severity: "warning",
      });
    }
  }
}

async function validateCommand(
  doc: CliContractsDocument,
  cmd: Command,
  _cmdId: string,
  basePath: string,
  globalOptions: Option[],
  diagnostics: Diagnostic[],
): Promise<void> {
  validateExits(cmd, basePath, diagnostics);

  if (cmd.constraints) {
    validateConstraints(cmd, globalOptions, basePath, diagnostics);
  }

  if (cmd.arguments) {
    validateArguments(cmd.arguments, basePath, diagnostics);
  }

  if (cmd.options) {
    validateOptions(cmd.options, `${basePath}/options`, diagnostics);
  }

  // The Schema of the document reports the violations of an x-agent (validateContract); the warnings are for an x-agent without them.
  const xAgent = xAgentOf(cmd);
  const xAgentPath = `${basePath}/x-agent`;
  if (xAgent !== undefined && !hasErrorWithin(diagnostics, xAgentPath)) {
    diagnostics.push(...xAgentWarnings(xAgent as XAgent, xAgentPath));
  }

  if (cmd.effects || cmd.options?.some((o) => o.effects)) {
    diagnostics.push(...validateEffectsConsistency(cmd, _cmdId, basePath));
  }

  if (xAgent !== undefined && (cmd.effects || cmd.options?.some((o) => o.effects))) {
    diagnostics.push(
      ...validateXAgentDeprecation(xAgent as Record<string, unknown>, basePath),
    );
  }

  diagnostics.push(...validateMemoryRef(cmd, basePath));

  validateSlotReferences(doc, cmd, basePath, diagnostics);
}

export function validateMemoryRef(
  cmd: Command,
  basePath: string,
): Diagnostic[] {
  const diagnostics: Diagnostic[] = [];
  const memoryRef = cmd.memory_ref;
  if (!memoryRef?.output) {
    return diagnostics;
  }

  const xAgent = xAgentOf(cmd);
  if (commandDeclaresSideEffects(cmd, xAgent)) {
    return diagnostics;
  }

  diagnostics.push({
    path: `${basePath}/memory_ref`,
    message:
      "memory_ref.output is true but no side-effect declaration found; declare effects or x-agent side_effects for external memory store writes",
    rule: "memory-ref-output-no-side-effects",
    severity: "warning",
  });
  return diagnostics;
}

function commandDeclaresSideEffects(
  cmd: Command,
  xAgent: unknown,
): boolean {
  if (xAgent && typeof xAgent === "object" && xAgent !== null) {
    const agent = xAgent as Record<string, unknown>;
    if (Array.isArray(agent.side_effects) && agent.side_effects.length > 0) {
      return true;
    }
    if (Array.isArray(agent.writes) && agent.writes.length > 0) {
      return true;
    }
  }

  const effects = cmd.effects;
  if (!effects) {
    return false;
  }

  if (effects.writes && effects.writes.length > 0) {
    return true;
  }
  if (effects.reads && effects.reads.length > 0) {
    return true;
  }
  if (effects.network === true) {
    return true;
  }
  if (typeof effects.network === "object" && effects.network !== null) {
    return true;
  }
  if (effects.risk_level) {
    return true;
  }
  if (effects.description) {
    return true;
  }

  return false;
}

function effectsUseSlotReferences(effects: Effects): boolean {
  if (effects.reads?.length && typeof effects.reads[0] === "string") {
    return true;
  }
  if (effects.writes?.length && typeof effects.writes[0] === "string") {
    return true;
  }
  return false;
}

function validateSlotReferences(
  doc: CliContractsDocument,
  cmd: Command,
  basePath: string,
  diagnostics: Diagnostic[],
): void {
  const effects = cmd.effects;
  if (!effects) return;

  if (!doc.artifact_slots) {
    if (effectsUseSlotReferences(effects)) {
      diagnostics.push({
        path: `${basePath}/effects`,
        message:
          "Effects use slot references but artifact_slots is not declared on the document",
        rule: "slot-reference-without-artifact-slots",
        severity: "warning",
      });
    }
    return;
  }

  const slotNames = new Set(Object.keys(doc.artifact_slots));

  if (
    effects.reads &&
    effects.reads.length > 0 &&
    typeof effects.reads[0] === "string"
  ) {
    for (const slot of effects.reads as string[]) {
      if (!slotNames.has(slot)) {
        diagnostics.push({
          path: `${basePath}/effects/reads`,
          message: `Slot reference "${slot}" not found in artifact_slots`,
          rule: "undefined-slot-reference",
          severity: "error",
        });
      }
    }
  }

  if (
    effects.writes &&
    effects.writes.length > 0 &&
    typeof effects.writes[0] === "string"
  ) {
    for (const slot of effects.writes as string[]) {
      if (!slotNames.has(slot)) {
        diagnostics.push({
          path: `${basePath}/effects/writes`,
          message: `Slot reference "${slot}" not found in artifact_slots`,
          rule: "undefined-slot-reference",
          severity: "error",
        });
      }
    }
  }
}

function validateExits(
  cmd: Command,
  basePath: string,
  diagnostics: Diagnostic[],
): void {
  for (const [code, exit] of Object.entries(cmd.exits)) {
    const numCode = Number(code);
    if (!Number.isInteger(numCode) || numCode < 0 || numCode > 255) {
      diagnostics.push({
        path: `${basePath}/exits/${code}`,
        message: `Invalid exit code "${code}" (must be integer 0-255)`,
        rule: "invalid-exit-code",
        severity: "error",
      });
    }
  }
}

/**
 * Validates a command's `constraints` block at contract-validation time.
 *
 * This is a static reference-integrity check: every name listed in
 * `mutuallyExclusive`, `requiredOneOf`, or `requiredTogether` must resolve to a
 * real option name, option alias, or argument name declared on the same command
 * (or a global option of the command set). An unresolvable name is almost always
 * a typo or a renamed field and would make the declared constraint meaningless,
 * so it is reported as an error.
 *
 * The *behavioral* enforcement of constraints (rejecting an actual CLI
 * invocation) is out of scope: cli-contracts describes the interface, it does
 * not execute it. See the module header and README "Constraints" section.
 */
function validateConstraints(
  cmd: Command,
  globalOptions: Option[],
  basePath: string,
  diagnostics: Diagnostic[],
): void {
  const constraints = cmd.constraints;
  if (!constraints) return;

  // Build the set of names a constraint may legally reference.
  const known = new Set<string>();
  for (const arg of cmd.arguments ?? []) {
    known.add(arg.name);
  }
  for (const opt of [...(cmd.options ?? []), ...globalOptions]) {
    known.add(opt.name);
    for (const alias of opt.aliases ?? []) {
      known.add(alias);
    }
  }

  const checkName = (name: string, subPath: string): void => {
    if (!known.has(name)) {
      diagnostics.push({
        path: subPath,
        message: `Constraint references unknown option/argument name "${name}"; it does not match any option, alias, or argument on this command`,
        rule: "constraint-unknown-reference",
        severity: "error",
      });
    }
  };

  if (constraints.mutuallyExclusive) {
    constraints.mutuallyExclusive.forEach((group, gi) => {
      group.forEach((name, ni) => {
        checkName(name, `${basePath}/constraints/mutuallyExclusive/${gi}/${ni}`);
      });
    });
  }

  if (constraints.requiredOneOf) {
    constraints.requiredOneOf.forEach((name, ni) => {
      checkName(name, `${basePath}/constraints/requiredOneOf/${ni}`);
    });
  }

  if (constraints.requiredTogether) {
    constraints.requiredTogether.forEach((group, gi) => {
      group.forEach((name, ni) => {
        checkName(name, `${basePath}/constraints/requiredTogether/${gi}/${ni}`);
      });
    });
  }
}

function validateArguments(
  args: Argument[],
  basePath: string,
  diagnostics: Diagnostic[],
): void {
  const argNames = new Set<string>();
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    const argPath = `${basePath}/arguments/${i}`;

    if (argNames.has(arg.name)) {
      diagnostics.push({
        path: argPath,
        message: `Duplicate argument name "${arg.name}"`,
        rule: "duplicate-argument-name",
        severity: "error",
      });
    }
    argNames.add(arg.name);

    if (arg.variadic && i < args.length - 1) {
      diagnostics.push({
        path: argPath,
        message: `Variadic argument "${arg.name}" must be the last argument`,
        rule: "variadic-not-last",
        severity: "error",
      });
    }
  }
}

function validateOptions(
  opts: Option[],
  basePath: string,
  diagnostics: Diagnostic[],
): void {
  const optNames = new Set<string>();
  const aliasMap = new Map<string, string>();
  // Two options cannot share a long flag: commander refuses the second one,
  // and the flag could not mean both (e.g. "cache" with default true also
  // takes --no-cache).
  const spellingOwners = new Map<string, string>();

  for (let i = 0; i < opts.length; i++) {
    const opt = opts[i];
    const optPath = `${basePath}/${i}`;

    if (optNames.has(opt.name)) {
      diagnostics.push({
        path: optPath,
        message: `Duplicate option name "${opt.name}"`,
        rule: "duplicate-option-name",
        severity: "error",
      });
    }
    optNames.add(opt.name);

    for (const spelling of optionSpellings(opt)) {
      const owner = spellingOwners.get(spelling);
      if (owner === undefined) {
        spellingOwners.set(spelling, opt.name);
      } else if (owner !== opt.name) {
        diagnostics.push({
          path: optPath,
          message: `Option "${opt.name}" uses ${spelling}, which option "${owner}" already uses`,
          rule: "conflicting-option-flag",
          severity: "error",
        });
      }
    }

    // The program passes a boolean option's value as true or false and any
    // other option's as the string given, so a default is one of them too.
    const def = opt.schema?.default;
    if (def !== undefined) {
      const isBoolean = opt.schema?.type === "boolean";
      if (isBoolean !== (typeof def === "boolean")) {
        diagnostics.push({
          path: `${optPath}/schema/default`,
          message: isBoolean
            ? `The default of boolean option "${opt.name}" must be true or false`
            : `Option "${opt.name}" takes a value; its default must not be true or false`,
          rule: "option-default-type",
          severity: "error",
        });
      }
    }

    if (opt.aliases) {
      for (const alias of opt.aliases) {
        if (aliasMap.has(alias)) {
          diagnostics.push({
            path: optPath,
            message: `Duplicate alias "${alias}" (already used by "${aliasMap.get(alias)}")`,
            rule: "duplicate-option-alias",
            severity: "error",
          });
        } else {
          aliasMap.set(alias, opt.name);
        }
      }
    }
  }
}

const DEPRECATED_XAGENT_FIELDS: Record<string, string> = {
  risk_level: "effects.risk_level + max aggregation",
  side_effects: "effects.writes / effects.network + file.mode",
  sideEffectNote: "effects.writes[].description",
  requires_confirmation: "risk_level >= high (auto-derived from effects)",
  requiresConfirmationWhen: "option-level effects",
  dangerousOptions: "option-level effects.risk_level",
  safe_dry_run_option: "--introspect global option",
  requires_network: "effects.network",
  requires_secrets: "env[].sensitive",
  reads: "effects.reads / file.mode",
  writes: "effects.writes / file.mode",
  idempotent: "effects.writes[].idempotent / effects.network.idempotent",
  idempotent_note: "effects.writes[].idempotent_note / effects.network.idempotent_note",
};

const RISK_ORDER: Record<string, number> = {
  low: 0,
  medium: 1,
  high: 2,
  critical: 3,
};

export function validateXAgentDeprecation(
  xAgent: Record<string, unknown>,
  basePath: string,
): Diagnostic[] {
  const diagnostics: Diagnostic[] = [];
  const path = `${basePath}/x-agent`;

  for (const [field, replacement] of Object.entries(DEPRECATED_XAGENT_FIELDS)) {
    if (field in xAgent) {
      diagnostics.push({
        path: `${path}/${field}`,
        message: `x-agent.${field} is deprecated when effects are declared; use ${replacement} instead`,
        rule: "xagent-deprecated-field",
        severity: "warning",
      });
    }
  }

  return diagnostics;
}

export function validateEffectsConsistency(
  cmd: Command,
  cmdId: string,
  basePath: string,
): Diagnostic[] {
  const diagnostics: Diagnostic[] = [];

  const xAgent = xAgentOf(cmd) as
    | Record<string, unknown>
    | undefined;
  if (!xAgent) return diagnostics;

  const cmdEffects = cmd.effects;
  const riskLevels: string[] = [];

  if (cmdEffects?.risk_level) {
    riskLevels.push(cmdEffects.risk_level);
  }
  for (const opt of cmd.options ?? []) {
    if (opt.effects?.risk_level) {
      riskLevels.push(opt.effects.risk_level);
    }
  }

  if (riskLevels.length > 0 && typeof xAgent.risk_level === "string") {
    const derivedMax = riskLevels.reduce((a, b) =>
      (RISK_ORDER[a] ?? 0) >= (RISK_ORDER[b] ?? 0) ? a : b,
    );
    const xAgentRisk = xAgent.risk_level as string;
    if (
      derivedMax in RISK_ORDER &&
      xAgentRisk in RISK_ORDER &&
      (RISK_ORDER[derivedMax] ?? 0) > (RISK_ORDER[xAgentRisk] ?? 0)
    ) {
      diagnostics.push({
        path: `${basePath}/x-agent/risk_level`,
        message: `x-agent.risk_level "${xAgentRisk}" contradicts effects-derived risk_level "${derivedMax}"`,
        rule: "xagent-effects-contradiction",
        severity: "error",
      });
    }
  }

  return diagnostics;
}

function validateRefsIntegrity(
  doc: CliContractsDocument,
  diagnostics: Diagnostic[],
  options: { basePath?: string; resolveExternalRefs?: boolean },
): void {
  const { unresolvedRefs } = validateRefs(doc, options);
  for (const ref of unresolvedRefs) {
    diagnostics.push({
      path: ref,
      message: `Unresolved $ref "${ref}"`,
      rule: "unresolved-ref",
      severity: "error",
    });
  }
}
