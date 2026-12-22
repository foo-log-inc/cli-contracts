import { dirname, resolve, relative } from "node:path";
import { stringifyYaml } from "ssot-contracts/yaml";
import { parseContractFile, resolveRefs } from "../contract-source.js";
import type { CliContractsDocument, CommandSet, Command, Components } from "../generated/contract-types.js";
import type { JsonSchema } from "../json-schema.js";
import type { OutputFormat } from "../output.js";
import { InvalidArgsError } from "./invalid-args.js";

/** Exit code the contract declares for extract when a requested command is not found. */
const EXIT_COMMANDS_NOT_FOUND = 8;

export interface ExtractOptions {
  commandSet?: string;
  format?: OutputFormat;
  /** Whether the output carries the extraction metadata. Defaults to true. */
  includeMeta?: boolean;
}

export interface ExtractResult {
  output: string;
  commandCount: number;
  commandIds: string[];
}

export async function runExtract(
  contractFiles: string[],
  commandIds: string[],
  options: ExtractOptions = {},
): Promise<ExtractResult> {
  if (contractFiles.length === 0) {
    throw new Error("No contract files specified");
  }

  const filePath = resolve(contractFiles[0]);
  let doc = await parseContractFile(filePath);
  doc = resolveRefs(doc, { basePath: dirname(filePath) });

  const matched = findCommands(doc, commandIds, options.commandSet);
  const notFound = commandIds.filter((id) => !matched.some((m) => commandMatches(id, m.cmdId, m.full_id)));
  if (notFound.length > 0) {
    throw new InvalidArgsError(
      "COMMANDS_NOT_FOUND",
      `The contract declares no command ${notFound.map((id) => JSON.stringify(id)).join(", ")}`,
      EXIT_COMMANDS_NOT_FOUND,
    );
  }
  const subset = buildSubset(doc, matched);

  const format = options.format ?? "yaml";
  const meta = options.includeMeta === false ? undefined : buildMeta(filePath, commandIds, matched);
  const output = renderExtract(meta, subset, format);

  return {
    output,
    commandCount: matched.length,
    commandIds: matched.map((m) => m.full_id),
  };
}

interface MatchedCommand {
  setId: string;
  cmdId: string;
  full_id: string;
  command: Command;
  commandSet: CommandSet;
}

function findCommands(
  doc: CliContractsDocument,
  commandIds: string[],
  commandSetFilter?: string,
): MatchedCommand[] {
  const results: MatchedCommand[] = [];

  for (const [setId, cs] of Object.entries(doc.command_sets)) {
    if (commandSetFilter && setId !== commandSetFilter) continue;

    for (const [cmdId, cmd] of Object.entries(cs.commands)) {
      const fullId = `${setId}.${cmdId}`;
      const matches = commandIds.length === 0 || commandIds.some((id) => commandMatches(id, cmdId, fullId));
      if (matches) {
        results.push({ setId, cmdId, full_id: fullId, command: cmd, commandSet: cs });
      }
    }
  }

  return results;
}

function buildSubset(
  doc: CliContractsDocument,
  matched: MatchedCommand[],
): Record<string, unknown> {
  const commandSetMap: Record<string, Record<string, unknown>> = {};

  for (const m of matched) {
    if (!commandSetMap[m.setId]) {
      commandSetMap[m.setId] = {};
    }
    commandSetMap[m.setId][m.cmdId] = m.command;
  }

  const subsetCommandSets: Record<string, unknown> = {};
  for (const [setId, commands] of Object.entries(commandSetMap)) {
    const original = matched.find((m) => m.setId === setId)!.commandSet;
    const cs: Record<string, unknown> = {
      commands,
    };
    if (original.executable) cs.executable = original.executable;
    if (original.summary) cs.summary = original.summary;
    if (original.global_options && original.global_options.length > 0) {
      cs.global_options = original.global_options;
    }
    subsetCommandSets[setId] = cs;
  }

  const subset: Record<string, unknown> = {
    cli_contracts: doc.cli_contracts,
    info: doc.info,
    command_sets: subsetCommandSets,
  };

  const usedSchemas = collectUsedSchemas(matched, doc.components);
  if (usedSchemas && Object.keys(usedSchemas).length > 0) {
    subset.components = { schemas: usedSchemas };
  }

  return subset;
}

function collectUsedSchemas(
  matched: MatchedCommand[],
  components?: Components,
): Record<string, JsonSchema> | undefined {
  if (!components?.schemas) return undefined;

  const allSchemas = components.schemas;
  const used = new Set<string>();

  for (const m of matched) {
    collectRefsFromValue(m.command, used);
  }

  // Since $ref is resolved, inline schemas may reference component names
  // Include all schemas referenced from matched commands
  const result: Record<string, JsonSchema> = {};
  for (const name of used) {
    if (allSchemas[name]) {
      result[name] = allSchemas[name];
    }
  }

  return Object.keys(result).length > 0 ? result : undefined;
}

function collectRefsFromValue(value: unknown, refs: Set<string>): void {
  if (!value || typeof value !== "object") return;

  if (Array.isArray(value)) {
    for (const item of value) collectRefsFromValue(item, refs);
    return;
  }

  const obj = value as Record<string, unknown>;
  if (typeof obj.$ref === "string") {
    const ref = obj.$ref as string;
    const match = ref.match(/^#\/components\/schemas\/(.+)$/);
    if (match) refs.add(match[1]);
  }

  for (const v of Object.values(obj)) {
    collectRefsFromValue(v, refs);
  }
}

interface ExtractMeta {
  source: string;
  type: string;
  extractedAt: string;
  spec_version: string;
  commands: string[];
}

function buildMeta(
  filePath: string,
  requestedIds: string[],
  matched: MatchedCommand[],
): ExtractMeta {
  return {
    source: relative(process.cwd(), filePath) || filePath,
    type: "cli-contracts/command-extract",
    extractedAt: new Date().toISOString(),
    spec_version: "0.1.0",
    commands: matched.map((m) => m.full_id),
  };
}

function renderExtract(
  meta: ExtractMeta | undefined,
  subset: Record<string, unknown>,
  format: OutputFormat,
): string {
  if (format === "json") {
    return JSON.stringify(meta === undefined ? subset : { _meta: meta, ...subset }, null, 2) + "\n";
  }

  const subsetYaml = stringifyYaml(subset, { lineWidth: 120 });
  if (meta === undefined) return subsetYaml;

  // YAML with metadata: multi-document format
  //   Document 1: metadata
  //   Document 2: contract subset
  const metaYaml = stringifyYaml(meta, { lineWidth: 120 });

  const lines: string[] = [];
  lines.push("# cli-contracts extract");
  lines.push(`# source: ${meta.source}`);
  lines.push(`# type: ${meta.type}`);
  lines.push("---");
  lines.push(metaYaml.trimEnd());
  lines.push("---");
  lines.push(subsetYaml.trimEnd());
  lines.push("");

  return lines.join("\n");
}

/** Whether a requested ID names a command: its ID, its full ID (`<set>.<id>`), or a group the command is under. */
function commandMatches(id: string, cmdId: string, fullId: string): boolean {
  return id === cmdId || id === fullId || cmdId.startsWith(id + ".");
}
