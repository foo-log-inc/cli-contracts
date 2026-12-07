/**
 * The semantic rules of a cli-contract.yaml document that the Contract cli.document does not check yet. validateContract
 * (contract-source.ts) adds their diagnostics to the violations of the Contract (the rules its Schema declares, its invariants and
 * its Relations):
 *
 *  - slot references without artifact_slots (slot-reference-without-artifact-slots) and memory_ref.output without a declaration of side
 *    effects (memory-ref-output-no-side-effects): both read the length and the first element of effects.reads / effects.writes, whose
 *    Schema is a union of an array of strings and an array of objects; behavior-contracts gives such a value the opaque type WireValue,
 *    which an invariant can neither index nor measure
 *
 * Each check reads the values it needs defensively, as validateContract takes a value that the Schema has not checked.
 */

import type { Diagnostic } from "./generated/types.js";
import type { CliContractsDocument, Command, Effects } from "./generated/contract-types.js";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** The diagnostics of the rules of this module for the document `doc`. */
export function validateDocumentRules(doc: CliContractsDocument): Diagnostic[] {
  const diagnostics: Diagnostic[] = [];
  const commandSets = isRecord(doc) && isRecord(doc.command_sets) ? doc.command_sets : {};
  for (const setId of Object.keys(commandSets)) {
    const commands = isRecord(commandSets[setId]) && isRecord(commandSets[setId].commands) ? commandSets[setId].commands : {};
    for (const cmdId of Object.keys(commands)) {
      const cmd = commands[cmdId];
      if (!isRecord(cmd)) continue;
      const basePath = `/command_sets/${setId}/commands/${cmdId}`;
      diagnostics.push(...validateMemoryRef(cmd, basePath));
      validateSlotDeclaration(doc, cmd, basePath, diagnostics);
    }
  }
  return diagnostics;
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

  if (commandDeclaresSideEffects(cmd, cmd["x-agent"])) {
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

/** A command whose effects use slot references (slot-reference-without-artifact-slots) in a document without artifact_slots. */
function validateSlotDeclaration(
  doc: CliContractsDocument,
  cmd: Command,
  basePath: string,
  diagnostics: Diagnostic[],
): void {
  const effects = cmd.effects;
  if (!effects || doc.artifact_slots) return;
  if (effectsUseSlotReferences(effects)) {
    diagnostics.push({
      path: `${basePath}/effects`,
      message:
        "Effects use slot references but artifact_slots is not declared on the document",
      rule: "slot-reference-without-artifact-slots",
      severity: "warning",
    });
  }
}
