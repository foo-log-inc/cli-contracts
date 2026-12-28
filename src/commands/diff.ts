import { resolve, dirname } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { parseContractFile, resolveRefs } from "../contract-source.js";
import { normalizeContract } from "../normalizer.js";
import { hasBuiltinExtract } from "../program-options.js";
import type { DiffChange, DiffResult } from "../generated/types.js";
import type { Argument, NormalizedContext, NormalizedExit, NormalizedOption } from "../generated/contract-types.js";
import type { JsonSchema } from "../json-schema.js";

export interface DiffOptions {
  breakingOnly?: boolean;
}

export async function runDiff(
  oldFile: string,
  newFile: string,
  options: DiffOptions = {},
): Promise<DiffResult> {
  const changes = diffContracts(await readContract(oldFile), await readContract(newFile));
  const filtered = options.breakingOnly
    ? changes.filter((c) => c.breaking)
    : changes;

  return {
    has_breaking_changes: filtered.some((c) => c.breaking),
    breaking_count: filtered.filter((c) => c.breaking).length,
    non_breaking_count: filtered.filter((c) => !c.breaking).length,
    changes: filtered,
  };
}

async function readContract(file: string): Promise<NormalizedContext> {
  const path = resolve(file);
  return normalizeContract(resolveRefs(await parseContractFile(path), { basePath: dirname(path) }));
}

type Report = (type: DiffChange["type"], path: string, breaking: boolean, description: string) => void;

function diffContracts(oldCtx: NormalizedContext, newCtx: NormalizedContext): DiffChange[] {
  const changes: DiffChange[] = [];
  const record: Report = (type, path, breaking, description) => changes.push({ type, path, breaking, description });

  if (oldCtx.program.repeated_options !== "reject" && newCtx.program.repeated_options === "reject") {
    record("changed", "/program/repeated_options", true, "The program no longer accepts an option that takes one value given more than once");
  }
  if (hasBuiltinExtract(oldCtx) && newCtx.program.builtin_extract === false) {
    record("removed", "/program/builtin_extract", true, "The program no longer has the built-in extract command");
  }

  for (const oldCs of oldCtx.command_sets) {
    const setPath = `/command_sets/${oldCs.id}`;
    const newCs = newCtx.command_sets.find((cs) => cs.id === oldCs.id);
    if (!newCs) {
      record("removed", setPath, true, `Command set "${oldCs.id}" was removed`);
      continue;
    }
    if (oldCs.executable !== newCs.executable) {
      record("changed", `${setPath}/executable`, true, `Executable changed from "${oldCs.executable}" to "${newCs.executable}"`);
    }
    diffOptions(record, `${setPath}/global_options`, `the global options of "${oldCs.id}"`, oldCs.global_options, newCs.global_options);

    for (const oldCmd of oldCs.commands) {
      const cmdPath = `${setPath}/commands/${oldCmd.id}`;
      const newCmd = newCs.commands.find((c) => c.id === oldCmd.id);
      if (!newCmd) {
        record("removed", cmdPath, true, `Command "${oldCmd.id}" was removed from "${oldCs.id}"`);
        continue;
      }
      if (!isDeepStrictEqual(oldCmd.path, newCmd.path)) {
        record("changed", `${cmdPath}/path`, true, `The path of "${oldCmd.id}" changed from "${oldCmd.path.join(" ")}" to "${newCmd.path.join(" ")}"`);
      }
      diffArguments(record, cmdPath, oldCmd.id, oldCmd.arguments, newCmd.arguments);
      diffOptions(record, `${cmdPath}/options`, `"${oldCmd.id}"`, oldCmd.options, newCmd.options);
      diffExits(record, cmdPath, oldCmd.id, oldCmd.exits, newCmd.exits);
    }
    for (const newCmd of newCs.commands) {
      if (!oldCs.commands.some((c) => c.id === newCmd.id)) {
        record("added", `${setPath}/commands/${newCmd.id}`, false, `Command "${newCmd.id}" added to "${oldCs.id}"`);
      }
    }
  }

  for (const newCs of newCtx.command_sets) {
    if (!oldCtx.command_sets.some((cs) => cs.id === newCs.id)) {
      record("added", `/command_sets/${newCs.id}`, false, `Command set "${newCs.id}" was added`);
    }
  }

  return changes;
}

/** The position of each argument on the command line: its place in the list, as the generated program reads it. */
function positions(args: Argument[]): Map<string, number> {
  return new Map(args.map((a, i) => [a.name, i]));
}

function diffArguments(record: Report, cmdPath: string, cmdId: string, oldArgs: Argument[], newArgs: Argument[]): void {
  const oldAt = positions(oldArgs);
  const newAt = positions(newArgs);
  for (const oldArg of oldArgs) {
    const path = `${cmdPath}/arguments/${oldArg.name}`;
    const newArg = newArgs.find((a) => a.name === oldArg.name);
    if (!newArg) {
      record("removed", path, true, `Argument "${oldArg.name}" removed from "${cmdId}"`);
      continue;
    }
    if (oldAt.get(oldArg.name) !== newAt.get(oldArg.name)) {
      record("changed", path, true, `Argument "${oldArg.name}" of "${cmdId}" moved from position ${oldAt.get(oldArg.name)} to ${newAt.get(oldArg.name)}`);
    }
    if (!oldArg.required && newArg.required) record("changed", path, true, `Argument "${oldArg.name}" of "${cmdId}" became required`);
    if (oldArg.variadic && !newArg.variadic) record("changed", path, true, `Argument "${oldArg.name}" of "${cmdId}" is no longer variadic`);
    if (!covers(newArg.schema, oldArg.schema)) {
      record("changed", path, true, `The schema of argument "${oldArg.name}" of "${cmdId}" no longer accepts every value it accepted`);
    }
  }
  for (const newArg of newArgs) {
    if (!oldArgs.some((a) => a.name === newArg.name)) {
      record("added", `${cmdPath}/arguments/${newArg.name}`, !!newArg.required, `Argument "${newArg.name}" added to "${cmdId}"${newArg.required ? " (required — breaking)" : ""}`);
    }
  }
}

/** The options of a command or the global options of a command set (`of` names them). */
function diffOptions(record: Report, listPath: string, of: string, oldOpts: NormalizedOption[], newOpts: NormalizedOption[]): void {
  for (const oldOpt of oldOpts) {
    const path = `${listPath}/${oldOpt.name}`;
    const newOpt = newOpts.find((o) => o.name === oldOpt.name);
    if (!newOpt) {
      record("removed", path, true, `Option "--${oldOpt.name}" removed from ${of}`);
      continue;
    }
    const removed = [
      ...(oldOpt.aliases ?? []).filter((a) => !(newOpt.aliases ?? []).includes(a)).map((a) => `-${a}`),
      ...oldOpt.spellings.filter((s) => !newOpt.spellings.includes(s)),
    ];
    if (removed.length > 0) record("changed", path, true, `Option "--${oldOpt.name}" of ${of} no longer accepts ${removed.join(", ")}`);
    if (oldOpt.repeatable && !newOpt.repeatable) record("changed", path, true, `Option "--${oldOpt.name}" of ${of} is no longer repeatable`);
    if (!oldOpt.required && newOpt.required) record("changed", path, true, `Option "--${oldOpt.name}" of ${of} became required`);
    if (!covers(newOpt.schema, oldOpt.schema)) {
      record("changed", path, true, `The schema of option "--${oldOpt.name}" of ${of} no longer accepts every value it accepted`);
    }
  }
  for (const newOpt of newOpts) {
    if (!oldOpts.some((o) => o.name === newOpt.name)) {
      record("added", `${listPath}/${newOpt.name}`, !!newOpt.required, `Option "--${newOpt.name}" added to ${of}${newOpt.required ? " (required — breaking)" : ""}`);
    }
  }
}

function diffExits(record: Report, cmdPath: string, cmdId: string, oldExits: NormalizedExit[], newExits: NormalizedExit[]): void {
  for (const oldExit of oldExits) {
    const path = `${cmdPath}/exits/${oldExit.exit_code}`;
    const newExit = newExits.find((e) => e.exit_code === oldExit.exit_code);
    if (!newExit) {
      record("removed", path, true, `Exit code ${oldExit.exit_code} removed from "${cmdId}"`);
      continue;
    }
    for (const stream of ["stdout", "stderr"] as const) {
      const oldOut = oldExit[stream];
      const newOut = newExit[stream];
      if (!oldOut) continue;
      const of = `the ${stream} of exit code ${oldExit.exit_code} of "${cmdId}"`;
      if (!newOut) record("removed", `${path}/${stream}`, true, `The declaration of ${of} was removed`);
      else if (oldOut.format !== newOut.format) record("changed", `${path}/${stream}`, true, `The format of ${of} changed from "${oldOut.format}" to "${newOut.format}"`);
      else if (!covers(oldOut.schema, newOut.schema)) record("changed", `${path}/${stream}`, true, `The schema of ${of} allows values it did not`);
    }
  }
  for (const newExit of newExits) {
    if (!oldExits.some((e) => e.exit_code === newExit.exit_code)) {
      record("added", `${cmdPath}/exits/${newExit.exit_code}`, false, `Exit code ${newExit.exit_code} added to "${cmdId}"`);
    }
  }
}

/** Keywords that do not restrict the values. */
const ANNOTATIONS = new Set(["description", "title", "examples", "default"]);
/** Keywords that `covers` compares by what they allow; any other keyword of `wide` must be the same in `narrow`. */
const COMPARED = new Set(["type", "enum", "const", "required", "properties", "items", "additionalProperties", "minimum", "maximum"]);

/** Whether `wide` accepts every value that `narrow` accepts (an absent schema accepts every value). */
function covers(wide: JsonSchema | undefined, narrow: JsonSchema | undefined): boolean {
  if (narrow === NOTHING) return true;
  const w: JsonSchema = wide ?? {};
  const n: JsonSchema = narrow ?? {};
  if (w.type !== undefined) {
    const wideTypes = typeList(w.type);
    if (n.type === undefined || !typeList(n.type).every((t) => wideTypes.includes(t) || (t === "integer" && wideTypes.includes("number")))) return false;
  }
  const wideValues = allowedValues(w);
  if (wideValues !== undefined) {
    const narrowValues = allowedValues(n);
    if (narrowValues === undefined || !narrowValues.every((v) => wideValues.some((x) => isDeepStrictEqual(x, v)))) return false;
  }
  if (!(w.required ?? []).every((name) => (n.required ?? []).includes(name))) return false;
  // The schema of the properties a schema does not name: none for `true` or an absent one, NOTHING for `false`.
  const wideAdditional = additionalSchema(w);
  const narrowAdditional = additionalSchema(n);
  for (const [name, schema] of Object.entries(w.properties ?? {})) {
    if (!covers(schema, n.properties?.[name] ?? narrowAdditional)) return false;
  }
  if (wideAdditional !== undefined) {
    for (const [name, schema] of Object.entries(n.properties ?? {})) {
      if (!Object.hasOwn(w.properties ?? {}, name) && !covers(wideAdditional, schema)) return false;
    }
    if (!covers(wideAdditional, narrowAdditional)) return false;
  }
  if (w.items !== undefined && !covers(w.items, n.items)) return false;
  if (w.minimum !== undefined && (n.minimum === undefined || n.minimum < w.minimum)) return false;
  if (w.maximum !== undefined && (n.maximum === undefined || n.maximum > w.maximum)) return false;
  return Object.keys(w).every((key) => ANNOTATIONS.has(key) || COMPARED.has(key) || isDeepStrictEqual(w[key], n[key]));
}

/** The schema that accepts no value (`additionalProperties: false`). */
const NOTHING: JsonSchema = { not: {} };

function additionalSchema(schema: JsonSchema): JsonSchema | undefined {
  const additional = schema.additionalProperties;
  return additional === false ? NOTHING : additional === true ? undefined : additional;
}

function typeList(type: string | string[]): string[] {
  return Array.isArray(type) ? type : [type];
}

/** The values a schema's `const` or `enum` allows; undefined when it has neither. */
function allowedValues(schema: JsonSchema): unknown[] | undefined {
  return schema.const !== undefined ? [schema.const] : schema.enum;
}
