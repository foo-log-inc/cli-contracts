/**
 * The one module that calls ssot-contracts. It reads a cli-contract.yaml document (a file, or a text placed at a path of the
 * memory) composed with the documents its `extends` names, checks a value against a Contract of contracts/ (the structure and the
 * semantic rules of a document, the structure of a configuration) and reports the violations of the Contract: a violation for which
 * the Contract declares a code (a rule of its Schema, an invariant) is a diagnostic of that rule, any other one a failure of the
 * structure. It also renders the markdown reference with the Renderer Contract of renderers/, and the templates of a user with
 * Renderer Contracts that it builds for them.
 *
 * The Contracts, the Schemas they refer to, the bindings, the Renderer Contracts and their templates are the files of
 * contracts/, schemas/ and renderers/. They are given to ssot-contracts as files of the memory (a memory source, or a mount
 * of the source of the disk that reads a document), so neither the check nor the rendering needs the working directory or a
 * configuration file. The Behaviors of the Contracts run from the module that `ssot-contracts compile-behaviors` generates from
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
  parseYaml,
  resolveInstance,
  ResolveError as SsotResolveError,
  validate,
} from "ssot-contracts";
import type { Config } from "ssot-contracts";
import type { CliContractsConfig, CliContractsDocument } from "./generated/contract-types.js";
import type { MarkdownGeneratorOptions, NormalizedContext } from "./generated/contract-types.js";
import type { Diagnostic, ValidateResult } from "./generated/types.js";
import { compiledBehaviors } from "./generated/behaviors/index.js";
import type { CustomEntry } from "./custom-templates.js";
import { cliHelpers } from "./render-helpers.js";
import { validateDocumentRules } from "./validator.js";

/** The path of the checked value in the memory source. */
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

/** The files of contracts/, schemas/ and renderers/ (below the subdirectories too) by path relative to the package root. */
function contractSources(): Record<string, string> {
  const root = resolve(__dirname, "..");
  return Object.fromEntries(
    (["contracts", "schemas", "renderers"] as const).flatMap((dir) =>
      readdirSync(resolve(root, dir), { recursive: true, encoding: "utf-8" })
        .map((path) => path.split(sep).join("/"))
        .filter((path) => statSync(resolve(root, dir, path)).isFile())
        .sort()
        .map((path) => [`${dir}/${path}`, readFileSync(resolve(root, dir, path), "utf-8")] as const),
    ),
  );
}
// </contract-sources>

const BINDINGS_FILE = "contracts/bindings.yaml";

let sources: Record<string, string> | undefined;
let bindings: Config["instances"] | undefined;

function staticParts(): { files: Record<string, string>; bindings: Config["instances"] } {
  if (sources === undefined || bindings === undefined) {
    sources = contractSources();
    const [document] = parseYaml(sources[BINDINGS_FILE] ?? "", BINDINGS_FILE) as [{ instances: Config["instances"] }];
    bindings = document.instances;
  }
  return { files: sources, bindings };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** The bindings of contracts/bindings.yaml of the Contract `contract` (an id such as `cli.document`). */
function bindingsOf(contract: string): Config["instances"] {
  const selected = staticParts().bindings.filter((b) => b.contract.startsWith(`${contract}@`));
  if (selected.length === 0) throw new Error(`contracts/bindings.yaml has no binding of the Contract "${contract}"`);
  return selected;
}

/**
 * The violations of the Contract `contract` (an id such as `cli.document`) by `value`: of its Schema and of its invariants. Empty when
 * `value` satisfies it. The invariants are not run on a value that has a violation of the Schema with the severity error.
 */
export async function contractViolations(contract: string, value: unknown): Promise<ContractViolation[]> {
  const selected = bindingsOf(contract);
  // An Instance of ssot-contracts is an object; any other value is a violation of the type that every Schema declares.
  if (!isRecord(value)) return [{ path: "", message: `Expected an object, received ${value === null ? "null" : Array.isArray(value) ? "array" : typeof value}`, severity: "error" }];

  const source = memorySource({
    // The value is checked as it is given: a document is composed when it is read (readDocument), not when it is checked.
    config: { contracts: ["contracts"], instances: selected.map(({ compose: _, ...b }) => ({ ...b, files: [INSTANCE_FILE] })) },
    files: { ...staticParts().files, [INSTANCE_FILE]: value },
  });
  try {
    const report = await validate(source, {}, { behaviors: compiledBehaviors });
    // The ID of the one Instance is not checked against anything: only the Schema decides what is a structural failure.
    return report.violations
      .filter((v) => v.kind === "schema" || v.kind === "invariant")
      .map((v) => ({ path: v.path ?? "", message: v.reason, ...(v.code === undefined ? {} : { code: v.code }), severity: v.severity }));
  } catch (error) {
    // A value outside the JSON data model (a number that is not finite) is a failure of the value; any other error is of the contracts.
    if (error instanceof SsotResolveError && error.errors.every((e) => e.code === "not-json-compatible")) {
      return error.errors.map((e) => ({ path: "", message: e.message, severity: "error" as const }));
    }
    throw error;
  }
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

const DOCUMENT_CONTRACT = "cli.document";
/** The directory of the source (relative to its root) that holds contracts/, schemas/ and renderers/ when a document is read. */
const MOUNT = ".cli-contracts";
/** The path (relative to the root) at which the text of parseContractString is read. */
const TEXT_FILE = `${MOUNT}/input/cli-contract.yaml`;
/** The errors of ssot-contracts that say the document is not an object: a failure of the type that the Schema of the document declares. */
const NOT_AN_OBJECT = new Set(["instance-not-object", "no-instance"]);

/** What went wrong in reading a document: the text, and the error of ssot-contracts. */
interface ReadFailure {
  message: string;
  cause?: Error;
}

/**
 * The document at `instance` (a path relative to the root `root` of the disk) composed with the documents its `extends` names
 * (ssot-contracts `resolveInstance` with the `compose` of the binding of cli.document), and checked against the Schema of the
 * document. `text` places a text at `instance` (below the mount, which holds the files of contracts/, schemas/ and renderers/).
 * Returns the document and the paths of the documents it was composed from (relative to the root), or the failure.
 */
async function readDocument(root: string, instance: string, text?: string): Promise<{ document: CliContractsDocument; bases: string[] } | ReadFailure> {
  const mounted: Record<string, unknown> = { ...staticParts().files };
  if (text !== undefined) mounted[instance.slice(MOUNT.length + 1)] = text;
  const source = directorySource(root, {
    config: { contracts: [`${MOUNT}/contracts`], instances: bindingsOf(DOCUMENT_CONTRACT).map((b) => ({ ...b, paths: [instance] })) },
    mounts: { [MOUNT]: { files: mounted } },
  });
  let resolved: ReturnType<typeof resolveInstance>;
  try {
    resolved = resolveInstance(source, { instance });
  } catch (error) {
    if (!(error instanceof SsotResolveError)) throw error;
    const reasons = error.errors.map((e) => ({ path: "", message: `${e.message}${e.path === undefined ? "" : ` (${e.path})`}`, code: e.code }));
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
  // The value satisfies the Schema of the document, which the type is generated from.
  return { document: value as unknown as CliContractsDocument, bases };
}

/** A contract file composed with the documents its `extends` names, checked against the Schema of the document. Throws `ResolveError`. */
export async function resolveContractFile(filePath: string): Promise<ResolveResult> {
  const sourcePath = resolve(filePath);
  const root = parsePath(sourcePath).root;
  const result = await readDocument(root, relative(root, sourcePath).split(sep).join("/"));
  if ("message" in result) throw new ResolveError(result.message, sourcePath, result.cause);
  return { document: result.document, sourcePath, basePaths: result.bases.map((base) => resolve(root, base)) };
}

/** The document of a contract file (resolveContractFile). Throws `ResolveError`. */
export async function parseContractFile(filePath: string): Promise<CliContractsDocument> {
  return (await resolveContractFile(filePath)).document;
}

/**
 * The document of the text of a contract, read as the file `TEXT_FILE` of the memory: composed with the documents its `extends`
 * names like a file (a relative path is read from the directory of `TEXT_FILE`, an absolute path from the disk) and checked
 * against the Schema of the document. `filePath` names the text in the errors. Throws `ParseError`.
 */
export async function parseContractString(content: string, filePath = "<string>"): Promise<CliContractsDocument> {
  const result = await readDocument(parsePath(resolve(filePath)).root, TEXT_FILE, content);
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
  const failure = await structureFailure("cli.config", raw);
  if (failure !== undefined) throw new ParseError(failure, filePath);
  return raw as CliContractsConfig;
}

/**
 * The diagnostics of the document `doc`: the violations with a code of the Contract cli.document (the rules that its Schema declares
 * and its invariants), and the rules that the Contract does not check yet (validator.ts). The invariants are not run on a document that
 * has a violation of the Schema with the severity error.
 */
export async function validateContract(
  doc: CliContractsDocument,
  options: { basePath?: string; resolveExternalRefs?: boolean } = {},
): Promise<ValidateResult> {
  const diagnostics: Diagnostic[] = [...(await contractDiagnostics(DOCUMENT_CONTRACT, doc)), ...validateDocumentRules(doc, options)];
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

/** The place of the x-agent of the one command of the document that validateXAgent builds. */
const XAGENT_PATH = "/command_sets/x/commands/x/x-agent";

/**
 * The diagnostics of the x-agent `xAgent` of the command at `basePath`: the diagnostics of cli.document at the x-agent of the one
 * command of a document of its own, which satisfies the Schema of the document apart from the x-agent (the rules that the Schema
 * declares for an x-agent, xagent-invalid-type and xagent-schema-error, else the invariants of an x-agent of a command without effects).
 */
export async function validateXAgent(xAgent: unknown, basePath: string): Promise<Diagnostic[]> {
  const document = {
    cli_contracts: "1.0",
    info: { title: "x-agent", version: "1.0.0" },
    command_sets: { x: { commands: { x: { summary: "x-agent", exits: {}, "x-agent": xAgent } } } },
  };
  return (await contractDiagnostics(DOCUMENT_CONTRACT, document))
    .filter((d) => d.path === XAGENT_PATH || d.path.startsWith(`${XAGENT_PATH}/`))
    .map((d) => ({ ...d, path: `${basePath}/x-agent${d.path.slice(XAGENT_PATH.length)}` }));
}

/**
 * The names of the properties of the definition `name` of schemas/cli-contract.schema.json (`$defs.<name>.properties`):
 * the keys the Schema knows for that kind of object.
 */
export function knownKeys(name: string): Set<string> {
  const text = staticParts().files["schemas/cli-contract.schema.json"];
  const schema = JSON.parse(text ?? "") as { $defs?: Record<string, { properties?: Record<string, unknown> }> };
  const properties = schema.$defs?.[name]?.properties;
  if (properties === undefined) throw new Error(`schemas/cli-contract.schema.json has no definition "${name}" with properties`);
  return new Set(Object.keys(properties));
}

const REFERENCE_VIEW = "cli.reference-view";
const REFERENCE_RENDERER = "renderers/cli-reference.renderer.yaml";
/** The ID of the one Instance of the rendering, which the output path of the markdown reference takes its name from. */
const REFERENCE_ID = "cli-reference";

/** A binding of `generate` (docs/render.md of ssot-contracts). */
type GenerateBinding = NonNullable<Config["generate"]>[number];

/** A file that the rendering wrote: the path (relative to the root of the rendering) and the text. */
export interface RenderedFile {
  path: string;
  content: string;
}

/**
 * Runs `generate` of ssot-contracts for the normalized contract `ctx`, which is the one Instance of the Contract cli.reference-view
 * (the Instance whose bindings `generate` selects). `files` are the files of the Renderer Contracts and their templates besides those of
 * renderers/, `helpers` the helpers that the templates call besides the standard helpers. Returns the written files in the order of `generate`.
 */
async function renderView(
  ctx: NormalizedContext,
  files: Record<string, unknown>,
  generateBindings: (contract: string) => GenerateBinding[],
  helpers: Record<string, (...args: any[]) => unknown>,
): Promise<RenderedFile[]> {
  const { files: sources, bindings: all } = staticParts();
  const view = all.filter((b) => b.contract.startsWith(`${REFERENCE_VIEW}@`));
  const contract = view[0]?.contract;
  if (contract === undefined) throw new Error(`contracts/bindings.yaml has no binding of the Contract "${REFERENCE_VIEW}"`);

  const source = memorySource({
    config: {
      contracts: ["contracts"],
      instances: view.map((b) => ({ ...b, id: REFERENCE_ID, files: [INSTANCE_FILE] })),
      generate: generateBindings(contract),
    },
    // The normalized contract keeps a key whose value is absent in the document as `undefined`, which is not a JSON value.
    files: { ...sources, ...files, [INSTANCE_FILE]: JSON.parse(JSON.stringify(ctx)) },
  });
  const report = await generate(source, {}, { helpers });
  const written = source.files();
  return report.files.map((file) => ({ path: file.path, content: written[file.path] as string }));
}

/**
 * The markdown reference of a normalized contract: the Renderer Contract renderers/cli-reference.renderer.yaml run by
 * `generate` of ssot-contracts. The normalized contract is the Instance of the Contract cli.reference-view, and the options
 * are the `values` of the binding that the template reads as `options`.
 */
export async function generateMarkdown(ctx: NormalizedContext, options: MarkdownGeneratorOptions = {}): Promise<string> {
  const { includeExamples = true, includeSchemas = true, includeExtensions = true, includeToc = true } = options;
  const [rendered] = await renderView(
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
    cliHelpers,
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
  return renderView(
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
