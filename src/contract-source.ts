/**
 * The one module that calls ssot-contracts. It reads a cli-contract.yaml document (a file, or a text placed at a path of the
 * memory) composed with the documents its `extends` names, checks a value against a Contract of contracts/ (the structure and the
 * semantic rules of a document, the structure of a configuration) and reports the violations of the Contract: a violation for which
 * the Contract declares a code (a rule of its Schema, an invariant) is a diagnostic of that rule, any other one a failure of the
 * structure. It also renders the markdown reference with the Renderer Contract of renderers/, the templates of a user with
 * Renderer Contracts that it builds for them, and the output of an operation of a Contract (the spellings of the options).
 *
 * The Contracts, the Schemas they refer to, the bindings, the Renderer Contracts and their templates are the files of
 * contracts/, schemas/ and renderers/. They are given to ssot-contracts as files of the memory (a mount of the source of the disk
 * that reads a document or checks a value, or a memory source for the rendering), so neither the check nor the rendering needs a
 * configuration file. The YAML and JSON files are the documents that `ssot-contracts compile-behaviors --documents` parsed when
 * the package was built (src/generated/behaviors/documents.js, `npm run behaviors:generate`), given with the resolutions of the
 * Contracts it recorded, so a run neither parses them nor resolves the Contracts again; the templates, which are not YAML, are
 * given as their texts, and the markdown reference is rendered with the templates that it precompiled (`templates`), so a run
 * does not compile them. A document given as a text or a value is read at the place of a file of the disk (a mount of one file), so
 * the relative paths that it names (`extends`, `$ref`) are read from the directory of that file, like those of a file of the disk.
 * The Behaviors of the Contracts run from the module that `ssot-contracts compile-behaviors` generates from
 * them (src/generated/behaviors/), so a check needs neither typescript nor the generator of behavior-contracts.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { dirname, parse as parsePath, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { parse as parseYamlText } from "yaml";
import {
  directorySource,
  generate,
  memorySource,
  readDocumentsOf,
  resolveInstance,
  ResolveError as SsotResolveError,
  resolveSchemaRefs,
  validate,
} from "ssot-contracts";
import type { Config, RuntimeOptions, SpecSource } from "ssot-contracts";
import type { CliContractsConfig, CliContractsDocument } from "./generated/contract-types.js";
import type { MarkdownGeneratorOptions, NormalizedContext } from "./generated/contract-types.js";
import type { Diagnostic, ValidateResult } from "./generated/types.js";
import { compiledBehaviors } from "./generated/behaviors/index.js";
import { documents, resolutions, templates } from "./generated/behaviors/documents.js";
import type { CustomEntry } from "./custom-templates.js";
import { cliHelpers } from "./render-helpers.js";

/** The path of the Instance in the memory source of a rendering (renderInstance). */
const INSTANCE_FILE = "instance.json";

/**
 * A violation of a Contract: where (a JSON Pointer into the value; empty for the value itself), why, and the code and
 * severity that the Contract declares for it (the `x-ssot-violation` of its Schema, or the `code` and `severity` of an
 * invariant). A violation with a code is a diagnostic of the rule the code names; one without a code is a failure of the
 * structure.
 */
export interface ContractViolation {
  path: string;
  message: string;
  code?: string;
  severity: "error" | "warning" | "info";
}

// <contract-sources> (esbuild.bundle.mjs replaces what is between these markers with the files themselves)
const __dirname = dirname(fileURLToPath(import.meta.url));

/**
 * The files of contracts/, schemas/ and renderers/ (below the subdirectories too) that `documents` does not hold (the templates), by
 * path relative to the package root, with their texts.
 */
function resourceTexts(): Record<string, string> {
  const root = resolve(__dirname, "..");
  return Object.fromEntries(
    (["contracts", "schemas", "renderers"] as const).flatMap((dir) =>
      readdirSync(resolve(root, dir), { recursive: true, encoding: "utf-8" })
        .map((path) => path.split(sep).join("/"))
        .filter((path) => statSync(resolve(root, dir, path)).isFile() && !Object.hasOwn(documents, `${dir}/${path}`))
        .sort()
        .map((path) => [`${dir}/${path}`, readFileSync(resolve(root, dir, path), "utf-8")] as const),
    ),
  );
}
// </contract-sources>

const BINDINGS_FILE = "contracts/bindings.yaml";

let staticFiles: Record<string, unknown> | undefined;
let bindings: Config["instances"] | undefined;

/**
 * The files of contracts/, schemas/ and renderers/ (the parsed documents, and the texts of the templates) and the bindings of
 * contracts/bindings.yaml: the same objects for every run of the process, so ssot-contracts checks each document once.
 */
function staticParts(): { files: Record<string, unknown>; bindings: Config["instances"] } {
  if (staticFiles === undefined || bindings === undefined) {
    staticFiles = { ...documents, ...resourceTexts() };
    bindings = (staticFiles[BINDINGS_FILE] as { instances: Config["instances"] }).instances;
  }
  return { files: staticFiles, bindings };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

const bindingSets = new Map<string, Config["instances"]>();

/**
 * The bindings of contracts/bindings.yaml of the Contracts `contracts` (ids such as `foo.log.contracts.cli.document`), in their order, with their `compose` unless
 * `compose` is false (a value that is checked as it is given). The same array for the same arguments, so the sources of the same bindings at the
 * same place have the same configuration object (sourceAt).
 */
function bindingsOf(contracts: readonly string[], compose: boolean): Config["instances"] {
  const key = JSON.stringify([contracts, compose]);
  let set = bindingSets.get(key);
  if (set === undefined) {
    set = contracts.flatMap((contract) => {
      const selected = staticParts().bindings.filter((b) => b.contract.startsWith(`${contract}@`));
      if (selected.length === 0) throw new Error(`contracts/bindings.yaml has no binding of the Contract "${contract}"`);
      return compose ? selected : selected.map(({ compose: _, ...b }) => b);
    });
    bindingSets.set(key, set);
  }
  return set;
}

/** The directory of the source (relative to its root) that holds contracts/, schemas/ and renderers/. */
const MOUNT = ".cli-contracts";
/**
 * The name of the file, in the directory that a text or a value is read in, at which it is read (a text of parseContractString, a value that is checked
 * or expanded). No file of the disk is read at that path, so the files of the directory that the input names (by `extends` or `$ref`) are read from the disk.
 */
const INPUT_FILE = ".cli-contracts-input.yaml";

/**
 * The source of the disk whose root is the root of the file system of the file `file` (an absolute path), with the files of contracts/, schemas/
 * and renderers/ at the mount MOUNT and the bindings `instances` selecting `file`. `content` (a text, or the value of one document), when given, is read
 * at the place of `file` instead of the disk: the relative paths that it names are read from the directory of `file`, like those of a file of the disk.
 * Returns the source and the path of `file` as the source spells it (SpecSource.resolve: the root is the root of the file system, so an
 * absolute path).
 *
 * The configuration is the same object for the same `instances` (bindingsOf) and `file`, and the source the same object for the same value
 * `content` (an object), `instances` and `file`: a run that checks a document and expands its references reads it through one source, and
 * ssot-contracts checks the configuration once (docs/api.md of ssot-contracts, "1 つの process の中で 1 回だけ行う処理"). A source of a file of the
 * disk or of a text is made for each call, so it reads the file as it is then.
 */
function sourceAt(file: string, instances: Config["instances"], content?: unknown): { source: SpecSource; path: string } {
  const byValue = typeof content === "object" && content !== null ? valueSources.get(content)?.get(instances)?.get(file) : undefined;
  if (byValue !== undefined) return byValue;
  const root = parsePath(file).root;
  const below = relative(root, file).split(sep).join("/");
  const source = directorySource(root, {
    config: configAt(instances, below),
    mounts: { [MOUNT]: { files: staticParts().files }, ...(content === undefined ? {} : { [below]: { file: content } }) },
    resolutions,
  });
  const path = source.resolve(".", below);
  // `file` is below the root by construction (the root is the root of its file system).
  if (path === undefined) throw new Error(`${file} is not inside the root directory ${root}`);
  if (typeof content === "object" && content !== null) {
    let byInstances = valueSources.get(content);
    if (byInstances === undefined) valueSources.set(content, (byInstances = new WeakMap()));
    let byFile = byInstances.get(instances);
    if (byFile === undefined) byInstances.set(instances, (byFile = new Map()));
    byFile.set(file, { source, path });
  }
  return { source, path };
}

const configs = new WeakMap<Config["instances"], Map<string, Config>>();
const valueSources = new WeakMap<object, WeakMap<Config["instances"], Map<string, { source: SpecSource; path: string }>>>();

/** The configuration of sourceAt: the bindings `instances` selecting the path `below` (from the root), the same object for the same arguments. */
function configAt(instances: Config["instances"], below: string): Config {
  let byPath = configs.get(instances);
  if (byPath === undefined) configs.set(instances, (byPath = new Map()));
  let config = byPath.get(below);
  if (config === undefined) {
    config = { contracts: [`${MOUNT}/contracts`], instances: instances.map((b) => ({ ...b, paths: [below] })) };
    byPath.set(below, config);
  }
  return config;
}

/** The kinds of the violations of ssot-contracts that a check reports: of the Schema and of the invariants, and of the Relations (`relations`). */
const CHECKED_KINDS = new Set(["schema", "invariant"]);
const CHECKED_KINDS_WITH_RELATIONS = new Set([...CHECKED_KINDS, "relation"]);

/**
 * The violations by `value` of the Contracts that the bindings `instances` bind, `value` read as the file `file` (an absolute path). The kinds
 * are those of `kinds`. The invariants are not run on a value that has a violation of the Schema with the severity error. The value is checked
 * as it is given, so `instances` have no `compose` (bindingsOf): a document is composed when it is read (readDocument), not when it is checked.
 */
async function violationsOf(instances: Config["instances"], value: unknown, file: string, kinds: ReadonlySet<string>): Promise<ContractViolation[]> {
  // An Instance of ssot-contracts is an object; any other value is a violation of the type that every Schema declares.
  if (!isRecord(value)) return [{ path: "", message: `Expected an object, received ${value === null ? "null" : Array.isArray(value) ? "array" : typeof value}`, severity: "error" }];

  const { source } = sourceAt(file, instances, value);
  try {
    const report = await validate(source, {}, { behaviors: compiledBehaviors });
    // The IDs of the Instances are not checked against anything: only the Schema decides what is a structural failure.
    return report.violations
      .filter((v) => kinds.has(v.kind))
      .map((v) => ({ path: v.path ?? "", message: v.reason, ...(v.code === undefined ? {} : { code: v.code }), severity: v.severity }));
  } catch (error) {
    // A value outside the JSON data model (a number that is not finite) is a failure of the value; any other error is of the contracts.
    if (error instanceof SsotResolveError && error.errors.every((e) => e.code === "not-json-compatible")) {
      return error.errors.map((e) => ({ path: "", message: e.message, severity: "error" as const }));
    }
    throw error;
  }
}

/**
 * The violations of the Contract `contract` (an id such as `foo.log.contracts.cli.document`) by `value`: of its Schema and of its invariants. Empty when
 * `value` satisfies it. The invariants are not run on a value that has a violation of the Schema with the severity error. The Relations
 * of a document are checked by validateContract, which reads the document in its directory with its commands and slots.
 */
export async function contractViolations(contract: string, value: unknown): Promise<ContractViolation[]> {
  return violationsOf(bindingsOf([contract], false), value, resolve(INPUT_FILE), CHECKED_KINDS);
}

/** The text of a structural failure made of `violations`. */
function failureText(violations: readonly Pick<ContractViolation, "path" | "message">[]): string {
  const lines = violations.map((v) => `  ${v.path === "" ? "(root)" : v.path}: ${v.message}`);
  return `Schema validation failed:\n${lines.join("\n")}`;
}

/**
 * The text of a structural failure (the violations of the Schema without a code), or `undefined` when `value` has none. A violation
 * with a code is a diagnostic of the value (contractDiagnostics), not a failure of its structure.
 */
export async function structureFailure(contract: string, value: unknown): Promise<string | undefined> {
  const violations = (await contractViolations(contract, value)).filter((v) => v.code === undefined);
  return violations.length === 0 ? undefined : failureText(violations);
}

/** A violation with a code as a diagnostic: the code is the rule. The Contracts declare a severity of `error` or `warning` only. */
function diagnosticOf(violation: ContractViolation & { code: string }): Diagnostic {
  const { path, message, code, severity } = violation;
  if (severity === "info") throw new Error(`the Contract declares the severity info for the rule "${code}" at ${path}; a diagnostic is an error or a warning`);
  return { path, message, rule: code, severity };
}

/** The diagnostics that the Contract `contract` declares for `value`: its violations with a code (of its Schema and of its invariants). */
export async function contractDiagnostics(contract: string, value: unknown): Promise<Diagnostic[]> {
  return (await contractViolations(contract, value))
    .filter((v): v is ContractViolation & { code: string } => v.code !== undefined)
    .map(diagnosticOf);
}

/** A contract document (a file or a text) could not be read, parsed, composed or did not satisfy the Schema of the document. */
export class ParseError extends Error {
  constructor(
    message: string,
    public readonly filePath: string,
    public readonly cause?: Error,
  ) {
    super(`${filePath}: ${message}`);
    this.name = "ParseError";
  }
}

/** A contract file could not be read, parsed, composed with the documents its `extends` names or did not satisfy the Schema of the document. */
export class ResolveError extends Error {
  constructor(
    message: string,
    public readonly filePath: string,
    public readonly cause?: Error,
  ) {
    super(`${filePath}: ${message}`);
    this.name = "ResolveError";
  }
}

/** A contract file composed with the documents its `extends` names. */
export interface ResolveResult {
  document: CliContractsDocument;
  /** The absolute path of the file. */
  sourcePath: string;
  /** The absolute paths of the documents the file was composed from, the ancestors first. */
  basePaths: string[];
}

const DOCUMENT_CONTRACT = "foo.log.contracts.cli.document";
/** The Contract of a document whose references to other files are not checked (`validate --no-resolve-refs`). */
const LOCAL_DOCUMENT_CONTRACT = "foo.log.contracts.cli.document-local";
/** The Contracts of the parts of a document that the Relations of the document refer to: its commands and its artifact slots. */
const ELEMENT_CONTRACTS = ["foo.log.contracts.cli.command", "foo.log.contracts.cli.slot"] as const;
/** The errors of ssot-contracts that say the document is not an object: a failure of the type that the Schema of the document declares. */
const NOT_AN_OBJECT = new Set(["instance-not-object", "no-instance"]);

/** The errors of an error of ssot-contracts, each as its code, its message and its place. */
function errorReasons(error: SsotResolveError): { path: string; message: string; code: string }[] {
  return error.errors.map((e) => ({ path: "", message: `${e.message}${e.path === undefined ? "" : ` (${e.path})`}`, code: e.code }));
}

/** What went wrong in reading a document: the text, and the error of ssot-contracts. */
interface ReadFailure {
  message: string;
  cause?: Error;
}

/**
 * The document of the file `file` (an absolute path) composed with the documents its `extends` names (ssot-contracts `resolveInstance` with
 * the `compose` of the binding of foo.log.contracts.cli.document), and checked against the Schema of the document. `text`, when given, is read at the place of
 * `file` instead of the disk. Returns the document, the paths of the documents it was composed from (as the source spells them: absolute
 * paths) and the reading of the file as it is written (`written`: the one document of the file, not composed, which ssot-contracts parsed
 * when it read the file: `readDocumentsOf`, which does not parse the file again), or the failure.
 */
async function readDocument(
  file: string,
  text?: string,
): Promise<{ document: CliContractsDocument; bases: string[]; written: () => Record<string, unknown> } | ReadFailure> {
  const { source, path } = sourceAt(file, bindingsOf([DOCUMENT_CONTRACT], true), text);
  let resolved: ReturnType<typeof resolveInstance>;
  try {
    resolved = resolveInstance(source, { instance: path });
  } catch (error) {
    if (!(error instanceof SsotResolveError)) throw error;
    const reasons = errorReasons(error);
    return {
      message: reasons.every((r) => NOT_AN_OBJECT.has(r.code)) ? failureText(reasons) : reasons.map((r) => `${r.code}: ${r.message}`).join("; "),
      cause: error,
    };
  }
  if (resolved.documents.length !== 1) {
    return { message: `Invalid YAML: a contract is one YAML document; the file holds ${resolved.documents.length}` };
  }
  const [{ value, bases }] = resolved.documents;
  const failure = await structureFailure(DOCUMENT_CONTRACT, value);
  if (failure !== undefined) return { message: failure };
  // The value satisfies the Schema of the document, which the type is generated from. The file holds one document, an object (resolveInstance
  // reads an object, and composes it into the value), and the documents of readDocumentsOf are not changed.
  return { document: value as unknown as CliContractsDocument, bases, written: () => readDocumentsOf(source, path)[0] as Record<string, unknown> };
}

/** A contract file composed (ResolveResult), with the value of the file as it is written (the one document of the file, not composed). */
export interface WrittenContract extends ResolveResult {
  /** The one document of the file as it is written, as ssot-contracts parsed it when it read the file: the callers do not change it. */
  written: Record<string, unknown>;
}

/** A contract file composed with the documents its `extends` names, checked against the Schema of the document. Throws `ResolveError`. */
export async function resolveContractFile(filePath: string): Promise<ResolveResult> {
  return (await readContractFile(filePath)).resolved;
}

/**
 * A contract file composed with the documents its `extends` names and checked against the Schema of the document (resolveContractFile), with the
 * value of the file as it is written, which the reading parsed (the file is parsed once). Throws `ResolveError`.
 */
export async function writtenContractFile(filePath: string): Promise<WrittenContract> {
  const { resolved, written } = await readContractFile(filePath);
  return { ...resolved, written: written() };
}

/** The reading of a contract file (resolveContractFile), and of the file as it is written (readDocument). Throws `ResolveError`. */
async function readContractFile(filePath: string): Promise<{ resolved: ResolveResult; written: () => Record<string, unknown> }> {
  const sourcePath = resolve(filePath);
  const result = await readDocument(sourcePath);
  if ("message" in result) throw new ResolveError(result.message, sourcePath, result.cause);
  const root = parsePath(sourcePath).root;
  return { resolved: { document: result.document, sourcePath, basePaths: result.bases.map((base) => resolve(root, base)) }, written: result.written };
}

/** The document of a contract file (resolveContractFile). Throws `ResolveError`. */
export async function parseContractFile(filePath: string): Promise<CliContractsDocument> {
  return (await resolveContractFile(filePath)).document;
}

/**
 * The document of the text of a contract, read in the directory of the file `filePath` (relative to the working directory): composed with the
 * documents its `extends` names like a file of that directory (a relative path is read from the directory of `filePath`; the file `filePath`
 * itself is read from the disk) and checked against the Schema of the document. `filePath` names the text in the errors. Throws `ParseError`.
 */
export async function parseContractString(content: string, filePath = "<string>"): Promise<CliContractsDocument> {
  const result = await readDocument(resolve(dirname(resolve(filePath)), INPUT_FILE), content);
  if ("message" in result) throw new ParseError(result.message, filePath, result.cause);
  return result.document;
}

/** The configuration of a file (parseConfigString). Throws `ParseError`. */
export async function parseConfigFile(filePath: string): Promise<CliContractsConfig> {
  let content: string;
  try {
    content = await readFile(filePath, "utf-8");
  } catch (err) {
    throw new ParseError(`Cannot read file: ${(err as Error).message}`, filePath, err as Error);
  }
  return parseConfigString(content, filePath);
}

/** The configuration of a text, checked against the Schema of the configuration. Throws `ParseError`. */
export async function parseConfigString(content: string, filePath = "<string>"): Promise<CliContractsConfig> {
  let raw: unknown;
  try {
    raw = parseYamlText(content);
  } catch (err) {
    throw new ParseError(`Invalid YAML: ${(err as Error).message}`, filePath, err as Error);
  }
  const failure = await structureFailure("foo.log.contracts.cli.config", raw);
  if (failure !== undefined) throw new ParseError(failure, filePath);
  return raw as CliContractsConfig;
}

/** The rule of the diagnostic of a failure of the structure (a violation without a code) that validateContract reports. */
const STRUCTURE_RULE = "schema-error";

/**
 * The diagnostics of the document `doc`, read as a file of the directory `options.basePath` (the working directory when it is not given): the
 * violations of the Contract foo.log.contracts.cli.document (the rules that its Schema declares, its invariants, and its Relations: a `$ref` whose target has no
 * value, a slot reference of the effects of a command that artifact_slots does not declare). With `resolveExternalRefs: false`, the Contract
 * foo.log.contracts.cli.document-local checks only the `$ref` in the document. A violation with a code is a diagnostic of that rule; a violation without a code
 * (a failure of the structure, which parseContractFile and parseContractString report as `Schema validation failed`) is an error of the rule
 * `schema-error` at its place. The invariants are not run on a document that has a violation of the Schema with the severity error.
 */
export async function validateContract(
  doc: CliContractsDocument,
  options: { basePath?: string; resolveExternalRefs?: boolean } = {},
): Promise<ValidateResult> {
  const documentContract = options.resolveExternalRefs === false ? LOCAL_DOCUMENT_CONTRACT : DOCUMENT_CONTRACT;
  const instances = bindingsOf([documentContract, ...ELEMENT_CONTRACTS], false);
  const violations = await violationsOf(instances, doc, resolve(options.basePath ?? ".", INPUT_FILE), CHECKED_KINDS_WITH_RELATIONS);
  const diagnostics: Diagnostic[] = violations.map((v) => diagnosticOf({ ...v, code: v.code ?? STRUCTURE_RULE }));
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

/** A `$ref` of a document could not be expanded: its target cannot be read or has no value, it is cyclic, or it cannot be merged with its sibling keywords. */
export class RefResolutionError extends Error {
  constructor(
    message: string,
    public readonly cause?: Error,
  ) {
    super(message);
    this.name = "RefResolutionError";
  }
}

/**
 * The document `doc` with every `$ref` replaced by the value it refers to (ssot-contracts `resolveSchemaRefs`): a JSON Pointer in the document, or
 * a YAML or JSON file relative to the directory `options.basePath` (the working directory when it is not given), whose own `$ref` are read from
 * its directory. The `$ref` inside `enum`, `const`, `default` and `examples` are data and stay as they are, and `$defs` and `definitions` are
 * dropped. Throws `RefResolutionError`. The document is read through the source that validateContract checks it with (the bindings of the
 * document, its commands and its slots, which the expansion does not read), so a run that checks a document and expands it reads it through one
 * source.
 */
export function resolveRefs(doc: CliContractsDocument, options: { basePath?: string } = {}): CliContractsDocument {
  const { source, path } = sourceAt(resolve(options.basePath ?? ".", INPUT_FILE), bindingsOf([DOCUMENT_CONTRACT, ...ELEMENT_CONTRACTS], false), doc);
  try {
    return resolveSchemaRefs(doc, { source, file: path }) as unknown as CliContractsDocument;
  } catch (error) {
    if (!(error instanceof SsotResolveError)) throw error;
    throw new RefResolutionError(`Cannot resolve $ref: ${errorReasons(error).map((r) => `${r.code}: ${r.message}`).join("; ")}`, error);
  }
}

/** The place of the x-agent of the one command of the document that commandXAgentDiagnostics builds. */
const XAGENT_PATH = "/command_sets/x/commands/x/x-agent";

/**
 * The diagnostics of the x-agent `xAgent` given to the command `command` (a command that satisfies the Schema of a command), at
 * `basePath`: the diagnostics of foo.log.contracts.cli.document at the x-agent of the one command of a document of its own, which is
 * `command` with `xAgent` as its x-agent (the rules that the Schema declares for an x-agent, xagent-invalid-type and xagent-schema-error,
 * else the invariants of an x-agent of that command, which read its effects and the effects of its options).
 */
export async function commandXAgentDiagnostics(command: object, xAgent: unknown, basePath: string): Promise<Diagnostic[]> {
  const document = {
    cli_contracts: "1.0",
    info: { title: "x-agent", version: "1.0.0" },
    command_sets: { x: { commands: { x: { ...command, "x-agent": xAgent } } } },
  };
  return (await contractDiagnostics(DOCUMENT_CONTRACT, document))
    .filter((d) => d.path === XAGENT_PATH || d.path.startsWith(`${XAGENT_PATH}/`))
    .map((d) => ({ ...d, path: `${basePath}/x-agent${d.path.slice(XAGENT_PATH.length)}` }));
}

/**
 * The diagnostics of the x-agent `xAgent` of the command at `basePath`: those of commandXAgentDiagnostics for a command without effects,
 * which satisfies the Schema of the document apart from the x-agent.
 */
export async function validateXAgent(xAgent: unknown, basePath: string): Promise<Diagnostic[]> {
  return commandXAgentDiagnostics({ summary: "x-agent", exits: {} }, xAgent, basePath);
}

/**
 * The names of the properties of the definition `name` of schemas/cli-contract.schema.json (`$defs.<name>.properties`):
 * the keys the Schema knows for that kind of object.
 */
export function knownKeys(name: string): Set<string> {
  const schema = staticParts().files["schemas/cli-contract.schema.json"] as { $defs?: Record<string, { properties?: Record<string, unknown> }> };
  const properties = schema.$defs?.[name]?.properties;
  if (properties === undefined) throw new Error(`schemas/cli-contract.schema.json has no definition "${name}" with properties`);
  return new Set(Object.keys(properties));
}

const REFERENCE_VIEW = "foo.log.contracts.cli.reference-view";
const REFERENCE_RENDERER = "renderers/cli-reference.renderer.yaml";
/** The ID of the one Instance of a rendering (renderInstance), which the output path of the markdown reference takes its name from. */
const INSTANCE_ID = "cli-reference";

/** A binding of `generate` (docs/render.md of ssot-contracts). */
type GenerateBinding = NonNullable<Config["generate"]>[number];

/** A file that the rendering wrote: the path (relative to the root of the rendering) and the text. */
export interface RenderedFile {
  path: string;
  content: string;
}

/**
 * Runs `generate` of ssot-contracts for `value`, which is the one Instance of the Contract `contract` (an id such as `foo.log.contracts.cli.reference-view`;
 * the Instance whose bindings `generate` selects). The bindings of the Instance are those of the Contract in contracts/bindings.yaml
 * without their `compose`, as `value` is rendered as it is given. `files` are the files of the Renderer Contracts and their templates
 * besides those of renderers/, `runtime` the helpers that the templates call besides the standard helpers and the Behaviors that an
 * `operation` runs. Returns the written files in the order of `generate`.
 */
const renderConfigs = new Map<string, Config>();

/**
 * The configuration of renderInstance: the bindings of the Contract `contract` without their `compose` selecting the one Instance, and the
 * bindings of `generate` that `generateBindings` returns for it. The same object for the same Contract and bindings of `generate`, so
 * ssot-contracts checks it once in a run.
 */
function renderConfig(contract: string, generateBindings: (contract: string) => GenerateBinding[]): Config {
  const instances = bindingsOf([contract], false).map((b) => ({ ...b, id: INSTANCE_ID, files: [INSTANCE_FILE] }));
  const generateOf = generateBindings(instances[0]!.contract);
  const key = JSON.stringify([contract, generateOf]);
  let config = renderConfigs.get(key);
  if (config === undefined) renderConfigs.set(key, (config = { contracts: ["contracts"], instances, generate: generateOf }));
  return config;
}

async function renderInstance(
  contract: string,
  value: unknown,
  files: Record<string, unknown>,
  generateBindings: (contract: string) => GenerateBinding[],
  runtime: RuntimeOptions,
): Promise<RenderedFile[]> {
  const source = memorySource({
    config: renderConfig(contract, generateBindings),
    // A value built in memory (the normalized contract) keeps a key whose value is absent as `undefined`, which is not a JSON value.
    files: { ...staticParts().files, ...files, [INSTANCE_FILE]: JSON.parse(JSON.stringify(value)) },
    resolutions,
  });
  const report = await generate(source, {}, runtime);
  const written = source.files();
  return report.files.map((file) => ({ path: file.path, content: written[file.path] as string }));
}

/**
 * The markdown reference of a normalized contract: the Renderer Contract renderers/cli-reference.renderer.yaml run by
 * `generate` of ssot-contracts. The normalized contract is the Instance of the Contract foo.log.contracts.cli.reference-view, and the options
 * are the `values` of the binding that the template reads as `options`.
 */
export async function generateMarkdown(ctx: NormalizedContext, options: MarkdownGeneratorOptions = {}): Promise<string> {
  const { includeExamples = true, includeSchemas = true, includeExtensions = true, includeToc = true } = options;
  const [rendered] = await renderInstance(
    REFERENCE_VIEW,
    ctx,
    {},
    (contract) => [
      {
        renderer: REFERENCE_RENDERER,
        input: {
          contract,
          forEach: "instance",
          values: { options: { includeExamples, includeSchemas, includeExtensions, includeToc } },
        },
        output: "{id}.md",
      },
    ],
    { helpers: cliHelpers, templates },
  );
  return (rendered as RenderedFile).content;
}

/** The directory of the memory source that holds the Renderer Contract and the template of the entry `index`. */
const customDirectory = (index: number): string => `custom/${index}`;

/**
 * Renders the entries of the templates of a user (src/custom-templates.ts) with the Renderer Contracts that this function builds for them: one
 * Renderer Contract and one binding of `generate` for each entry, with the template as the resource. The data of a template are the normalized
 * contract with `options` (the options of the generator) and, for an entry with `each`, the element as its `as` variable.
 *
 * The helpers of a template are the standard helpers of ssot-contracts only, as they were (eq, ne, json, pascalCase, camelCase, snakeCase, upper,
 * lower and join). The Renderer Contracts declare `text/html` as the media type, as the value of `{{ }}` is escaped like HTML in the templates of a user.
 * An entry without `each` renders once: its binding takes the one Instance (`forEach: instance`), and its output path is the path of the entry.
 */
export async function renderCustomTemplates(
  ctx: NormalizedContext,
  entries: readonly CustomEntry[],
  options: Record<string, unknown>,
): Promise<RenderedFile[]> {
  const files: Record<string, unknown> = {};
  for (const [index, entry] of entries.entries()) {
    files[`${customDirectory(index)}/renderer.yaml`] = {
      apiVersion: "render-contracts/v1",
      kind: "Renderer",
      id: `custom-${index}`,
      input: {
        allOf: [{ $ref: REFERENCE_VIEW }, { type: "object", properties: { options: { type: "object" } }, required: ["options"] }],
      },
      renderer: { engine: "handlebars", template: { $ref: "template.hbs" } },
      output: { mediaType: "text/html" },
    };
    files[`${customDirectory(index)}/template.hbs`] = entry.template;
  }
  return renderInstance(
    REFERENCE_VIEW,
    ctx,
    files,
    (contract) =>
      entries.map((entry, index): GenerateBinding => {
        const renderer = `${customDirectory(index)}/renderer.yaml`;
        return { renderer, input: { contract, forEach: entry.each ?? "instance", values: { options } }, output: entry.output };
      }),
    {},
  );
}

const OPTION_LISTS_RENDERER = "renderers/option-lists.renderer.yaml";

/**
 * The spellings of the options of a document on the command line, by list of options: `of(commandSet)` for the global options of the
 * command set, `of(commandSet, command)` for the options of the command. Each holds one array of spellings per option, in the order of
 * the list (empty for a list that the document does not have).
 */
export interface OptionSpellings {
  of(commandSet: string, command?: string): string[][];
}

/**
 * The spellings of the options of the document `doc` (an Instance of foo.log.contracts.cli.document-local, whose references to other files are not read):
 * the output of the operation optionLists of the Contract foo.log.contracts.cli.document, which declares the rule of the spellings for its invariants too,
 * rendered as JSON by the Renderer Contract renderers/option-lists.renderer.yaml with `generate` of ssot-contracts. `doc` satisfies the
 * Schema of the document (a document that does not is `instance-invalid`, an error of ssot-contracts).
 */
export async function optionSpellings(doc: CliContractsDocument): Promise<OptionSpellings> {
  const [rendered] = await renderInstance(
    LOCAL_DOCUMENT_CONTRACT,
    doc,
    {},
    (contract) => [{ renderer: OPTION_LISTS_RENDERER, input: { contract, forEach: "instance", operation: "optionLists" }, output: "option-lists.json" }],
    { behaviors: compiledBehaviors },
  );
  const lists = JSON.parse((rendered as RenderedFile).content) as {
    set: string;
    global: boolean;
    command: string;
    options: { spellings: string[] }[];
  }[];
  // A list is named by its command set, and by its command unless it is the global options of the command set.
  const listKey = (commandSet: string, command?: string): string => JSON.stringify(command === undefined ? [commandSet] : [commandSet, command]);
  const byList = new Map(lists.map((list) => [listKey(list.set, list.global ? undefined : list.command), list.options.map((o) => o.spellings)]));
  return { of: (commandSet, command) => byList.get(listKey(commandSet, command)) ?? [] };
}
