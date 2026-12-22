// 定義は生成時に解決する。ここでは CLI から受け取った文書と参照先を読む。
import { readdirSync, readFileSync, realpathSync, statSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { dirname, parse as parsePath, resolve } from "node:path";
import { parseYaml } from "ssot-contracts/yaml";
import { bindingTable, composeDocuments, type BindingError, type BindingRow } from "./generated/behaviors/bindings.js";
import { prepareOperations, relationResolve, type RelationInstance } from "./generated/behaviors/relations.js";
import { validators, resolveSchemaRefs } from "./generated/behaviors/index.js";
import type { createRenderers } from "./generated/behaviors/renderers.js";
import { propertyNames } from "./generated/known-keys.js";
import type { CliContractsConfig, CliContractsDocument, MarkdownGeneratorOptions, NormalizedContext } from "./generated/contract-types.js";
import type { Diagnostic, ValidateResult } from "./generated/types.js";
import type { CustomEntry } from "./custom-templates.js";

const INPUT_FILE = ".cli-contracts-input.yaml";
const source = {
  resolve: (base: string, path: string) => resolve("/", base, path),
  realPath: realpathSync,
  stat(path: string) {
    const stat = statSync(path);
    return stat.isFile() ? "file" : stat.isDirectory() ? "directory" : "other";
  },
  list: (path: string) => readdirSync(path, { withFileTypes: true }),
  // この CLI の Relation はポインターと文書内の参照だけを扱う。
  glob(): never { throw new Error("CLI bindings do not use glob patterns"); },
  readText: (path: string) => readFileSync(path, "utf8"),
  readDocuments: (path: string) => parseYaml(source.readText(path), path),
};

const bindings = new Map(bindingTable().map(row => [row.contract.id, row]));
function binding(id: string): BindingRow {
  const row = bindings.get(id);
  if (!row) throw new Error(`contracts/bindings.yaml has no binding of the Contract "${id}"`);
  return row;
}
const documentRow = binding("foo.log.contracts.cli.document");
const localRow = binding("foo.log.contracts.cli.document-local");
const configRow = binding("foo.log.contracts.cli.config");
const elements = [binding("foo.log.contracts.cli.command"), binding("foo.log.contracts.cli.slot")];

function instancesOf(rows: BindingRow[], document: Record<string, unknown>, file: string): RelationInstance[] {
  return rows.flatMap((row, index) => {
    const split = row.split(document, file);
    if ("errors" in split) {
      // 表示上の添字はこの入力に使う binding の並び（document または document-local、command、slot）。
      throw new Error(split.errors.map(({ code, message }) =>
        `${code}: ${message.replace("binding #/instances/" + row.index, "binding #/instances/" + index)}`
      ).join("\n"));
    }
    return split.instances.map(instance => ({ ...instance, file, location: file, document }));
  });
}

function reasons(errors: readonly BindingError[]): string {
  return errors.map(e => `${e.code}: ${e.message}${e.path === undefined ? "" : " (" + e.path + ")"}`).join("; ");
}

function inputErrors(error: unknown): BindingError[] {
  if (error instanceof Error && "errors" in error && Array.isArray(error.errors)) return error.errors;
  throw error;
}

export interface ContractViolation {
  path: string;
  message: string;
  code?: string;
  severity: "error" | "warning" | "info";
}

interface Finding extends ContractViolation {
  kind: "schema" | "invariant" | "relation";
  contract: string;
}

function inspect(rows: BindingRow[], value: unknown, file: string): Finding[] {
  const contract = rows[0].contract.id;
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return [{ kind: "schema", contract, path: "", message: `Expected an object, received ${value === null ? "null" : Array.isArray(value) ? "array" : typeof value}`, severity: "error" }];
  }
  const instances = instancesOf(rows, value as Record<string, unknown>, file);
  const results = rows[0] === configRow ? undefined : relationResolve(instances, source);
  const schema: Finding[] = [], relations: Finding[] = [], invariants: Finding[] = [];
  for (const [i, instance] of instances.entries()) {
    const { id, version } = instance.contract;
    const key = `${id}@${version}` as keyof typeof validators;
    const result = results?.[i];
    const position = (path = "") => instance.pointer + (instance.addedMembers.includes(path.split("/")[1]) ? "" : path);
    const violations = validators[key](instance.value, result?.arguments);
    // JSON にできない入力は分割前の文書全体の構造エラーとして一度だけ報告する。
    if (violations[0]?.code === "not-json-compatible") {
      return violations.map(v => ({ kind: "schema", contract, path: "", message: v.reason, severity: v.severity }));
    }
    for (const v of violations) {
      (v.kind === "schema" ? schema : invariants).push({
        kind: v.kind, contract: id, path: position(v.path), message: v.reason, severity: v.severity,
        ...(v.code === undefined ? {} : { code: v.code }),
      });
    }
    for (const p of result?.problems ?? []) {
      relations.push({
        kind: "relation", contract: id, path: p.path === undefined ? "" : p.inDocument ? p.path : position(p.path),
        message: p.reason, severity: p.severity, ...(p.code === undefined ? {} : { code: p.code }),
      });
    }
  }
  return [...schema, ...relations, ...invariants];
}

// 同じ文書の読み込み時と validate 時で診断を共有する。呼出側が内容を変えた場合は再計算する。
let previous: { value: unknown; text: string; row: BindingRow; file: string; findings: Finding[] } | undefined;
function documentFindings(value: unknown, row: BindingRow, file: string) {
  const text = JSON.stringify(value);
  if (previous && previous.value === value && previous.text === text && previous.row === row && previous.file === file) return previous.findings;
  const findings = inspect([row, ...elements], value, file);
  previous = { value, text, row, file, findings };
  return findings;
}

export async function contractViolations(contract: string, value: unknown): Promise<ContractViolation[]> {
  return inspect([binding(contract)], value, resolve(INPUT_FILE))
    .filter(v => v.kind !== "relation")
    .map(({ kind, contract, ...violation }) => violation);
}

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

/** 設定・テンプレート定義・テストケース・埋め込み契約は空でない 1 文書に限る。 */
export function parseSingleDocument(content: string, file: string): unknown {
  let documents: unknown[];
  try {
    documents = parseYaml(content, file);
  } catch (error) {
    throw new ParseError(`Invalid YAML: ${reasons(inputErrors(error))}`, file, error as Error);
  }
  if (documents.length !== 1 || documents[0] === null) {
    throw new ParseError("Invalid YAML: expected one non-empty document", file);
  }
  return documents[0];
}

let parsedContract: { yaml: string; document: Record<string, unknown> } | undefined;
export function contractDocument(contractYaml: string): Record<string, unknown> {
  if (parsedContract?.yaml !== contractYaml) {
    const document = parseSingleDocument(contractYaml, "<string>") as Record<string, unknown>;
    parsedContract = { yaml: contractYaml, document };
  }
  return parsedContract.document;
}

function readDocument(file: string, text?: string): { document: CliContractsDocument; bases: string[]; yaml: string } | { message: string; cause?: Error } {
  let composed: ReturnType<typeof composeDocuments>;
  let yaml: string;
  try {
    yaml = text ?? source.readText(file);
    const input = parseYaml(yaml, file);
    const io = text === undefined ? source : { ...source, realPath: (path: string) => path === file ? path : realpathSync(path) };
    composed = composeDocuments([documentRow.index], file, input, io);
    if ("errors" in composed) {
      const errors = composed.errors;
      const message = errors.every(e => e.code === "instance-not-object" || e.code === "no-instance")
        ? failureText(errors.map(e => ({ path: "", message: e.message + " (" + e.path + ")" })))
        : reasons(errors);
      return { message };
    }
    if (composed.documents.length !== 1) {
      return { message: `Invalid YAML: a contract is one YAML document; the file holds ${composed.documents.length}` };
    }
    parsedContract = { yaml, document: input[0] as Record<string, unknown> };
  } catch (error) {
    if (error instanceof Error && "code" in error) {
      const literal = file.slice(parsePath(file).root.length);
      return { message: `instance-file-missing: the path '${literal}' is not a file (ssot.config.yaml#/instances/0/paths); instance-not-bound: no binding of ssot.config.yaml selects the file '${file}' (${file})`, cause: error };
    }
    return { message: reasons(inputErrors(error)), cause: error as Error };
  }
  const [{ value, bases }] = composed.documents;
  const failures = documentFindings(value, documentRow, resolve(dirname(file), INPUT_FILE))
    .filter(v => v.contract === documentRow.contract.id && v.kind === "schema" && v.code === undefined);
  if (failures.length) return { message: failureText(failures) };
  return { document: value as unknown as CliContractsDocument, bases, yaml };
}

// 生成器は合成前の原文も埋め込む。同じ読み込みから両方を渡す。
export function readContractSource(sourcePath: string) {
  const result = readDocument(sourcePath);
  if ("message" in result) throw new ResolveError(result.message, sourcePath, result.cause);
  return result;
}

export async function resolveContractFile(filePath: string): Promise<ResolveResult> {
  const sourcePath = resolve(filePath);
  const result = readContractSource(sourcePath);
  const root = parsePath(sourcePath).root;
  return { document: result.document, sourcePath, basePaths: result.bases.map((base) => resolve(root, base)) };
}

/** The document of a contract file (resolveContractFile). Throws `ResolveError`. */
export async function parseContractFile(filePath: string): Promise<CliContractsDocument> {
  return readContractSource(resolve(filePath)).document;
}

/**
 * The document of the text of a contract, read in the directory of the file `filePath` (relative to the working directory): composed with the
 * documents its `extends` names like a file of that directory (a relative path is read from the directory of `filePath`; the file `filePath`
 * itself is read from the disk) and checked against the Schema of the document. `filePath` names the text in the errors. Throws `ParseError`.
 */
export async function parseContractString(content: string, filePath = "<string>"): Promise<CliContractsDocument> {
  const result = readDocument(resolve(dirname(resolve(filePath)), INPUT_FILE), content);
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
  const raw = parseSingleDocument(content, filePath);
  const failure = await structureFailure(configRow.contract.id, raw);
  if (failure !== undefined) throw new ParseError(failure, filePath);
  return raw as CliContractsConfig;
}

/** The rule of the diagnostic of a failure of the structure (a violation without a code) that validateContract reports. */
const STRUCTURE_RULE = "schema-error";

/**
 * The diagnostics of the document `doc`, read as a file of the directory `options.basePath` (the working directory when it is not given): the
 * violations of the Contract foo.log.contracts.cli.document (the rules that its Schema declares, its invariants, and its Relations: a `$ref` whose
 * target has no value, a slot reference of the effects of a command that artifact_slots does not declare). With `resolveExternalRefs: false`, the
 * Contract foo.log.contracts.cli.document-local checks only the `$ref` in the document. A violation with a code is a diagnostic of that rule; a violation without a code
 * (a failure of the structure, which parseContractFile and parseContractString report as `Schema validation failed`) is an error of the rule
 * `schema-error` at its place. The invariants are not run on a document that has a violation of the Schema with the severity error.
 */
export async function validateContract(
  doc: CliContractsDocument,
  options: { basePath?: string; resolveExternalRefs?: boolean } = {},
): Promise<ValidateResult> {
  const row = options.resolveExternalRefs === false ? localRow : documentRow;
  const violations = documentFindings(doc, row, resolve(options.basePath ?? ".", INPUT_FILE));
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
 * dropped. Throws `RefResolutionError`.
 */
export function resolveRefs(doc: CliContractsDocument, options: { basePath?: string } = {}): CliContractsDocument {
  const file = resolve(options.basePath ?? ".", INPUT_FILE);
  try {
    return resolveSchemaRefs(doc, { source, file }) as unknown as CliContractsDocument;
  } catch (error) {
    throw new RefResolutionError(`Cannot resolve $ref: ${reasons(inputErrors(error))}`, error as Error);
  }
}

/** The place of the x-agent of the command `c<i>` of the document that commandXAgentDiagnostics builds. */
const xAgentPath = (i: number): string => `/command_sets/x/commands/c${i}/x-agent`;

/**
 * The diagnostics of the x-agent `xAgent` given to each command of `commands` (commands that satisfy the Schema of a command), at
 * `basePath`, in the order of `commands`: the diagnostics of foo.log.contracts.cli.document at the x-agent of each command of one
 * document, which holds each command with `xAgent` as its x-agent (the rules that the Schema declares for an x-agent,
 * xagent-invalid-type and xagent-schema-error, else the invariants of an x-agent of that command, which read its effects and the
 * effects of its options). The document is checked once for all the commands.
 */
export async function commandXAgentDiagnostics(
  commands: readonly object[], xAgent: unknown, basePath: string,
): Promise<Diagnostic[][]> {
  const document = {
    cli_contracts: "1.0",
    info: { title: "x-agent", version: "1.0.0" },
    command_sets: { x: { commands: Object.fromEntries(commands.map((command, i) => [`c${i}`, { ...command, "x-agent": xAgent }])) } },
  };
  const diagnostics = await contractDiagnostics(documentRow.contract.id, document);
  return commands.map((_, i) => {
    const path = xAgentPath(i);
    return diagnostics
      .filter((d) => d.path === path || d.path.startsWith(`${path}/`))
      .map((d) => ({ ...d, path: `${basePath}/x-agent${d.path.slice(path.length)}` }));
  });
}

/**
 * The diagnostics of the x-agent `xAgent` of the command at `basePath`: those of commandXAgentDiagnostics for a command without effects,
 * which satisfies the Schema of the document apart from the x-agent.
 */
export async function validateXAgent(xAgent: unknown, basePath: string): Promise<Diagnostic[]> {
  return (await commandXAgentDiagnostics([{ summary: "x-agent", exits: {} }], xAgent, basePath))[0];
}

/**
 * The names of the properties of the definition `name` of schemas/cli-contract.schema.json (`$defs.<name>.properties`):
 * the keys the Schema knows for that kind of object.
 */
export function knownKeys(name: string): Set<string> {
  const keys = propertyNames[name];
  if (!Object.hasOwn(propertyNames, name)) throw new Error(`schemas/cli-contract.schema.json has no definition "${name}" with properties`);
  return new Set(keys);
}

/** A file that the rendering wrote: the path (relative to the root of the rendering) and the text. */
export interface RenderedFile {
  path: string;
  content: string;
}

let reference: ReturnType<typeof createRenderers> | undefined;
// The Renderers without the helpers of the reference (the user's templates and types.ts).
let custom: ReturnType<typeof createRenderers> | undefined;

// NormalizedContext の省略可能な値を、従来と同じ JSON の入力にする。
function renderInput(ctx: NormalizedContext): NormalizedContext {
  return JSON.parse(JSON.stringify(ctx));
}

function renderError(error: unknown): never {
  if (error instanceof Error && "code" in error) {
    if (error.code === "INVALID_INPUT" && "issues" in error && Array.isArray(error.issues)) {
      throw new Error(`instance-invalid: the Instance cli-reference violates its Schema (${error.issues[0].reason}); run validate`);
    }
    const message = error.message.replace(/template offset \d+: Missing helper: (.+)$/, 'Missing helper: "$1"');
    throw new Error(`render-${String(error.code).toLowerCase().replaceAll("_", "-")}: ${message}`);
  }
  throw error;
}

export async function generateMarkdown(ctx: NormalizedContext, options: MarkdownGeneratorOptions = {}): Promise<string> {
  const { includeExamples = true, includeSchemas = true, includeExtensions = true, includeToc = true } = options;
  const renderers = await (reference ??= import("./generated/behaviors/renderers.js").then(async ({ createRenderers }) =>
    createRenderers({ helpers: (await import("./render-helpers.js")).cliHelpers })));
  try {
    return renderers["foo.log.contracts.cli-reference"].render(renderInput(ctx), {
      values: { options: { includeExamples, includeSchemas, includeExtensions, includeToc } },
    }).content;
  } catch (error) { renderError(error); }
}

function outputPath(template: string, input: Record<string, unknown>, each: boolean): string {
  const fail = (reason: string): never => { throw new Error("output-path-invalid: " + reason); };
  if (each && !/\{[^{}]*\}/.test(template)) fail(`the output '${template}' of a binding with forEach must contain a placeholder`);
  const path = template.replace(/\{([^{}]*)\}/g, (_, name: string) => {
    if (!/^[A-Za-z_][\w-]*(\.[A-Za-z_][\w-]*)*$/.test(name)) {
      fail(`'{${name}}' of the output '${template}' is not a placeholder ({id} or {<name>[.<name>...]})`);
    }
    if (name === "id" && !each) return "cli-reference";
    let value: unknown = input;
    for (const key of name.split(".")) {
      value = value && typeof value === "object" && Object.hasOwn(value, key) ? (value as Record<string, unknown>)[key] : undefined;
    }
    if (typeof value === "string" || Number.isInteger(value)) return String(value);
    return fail(`the output '${template}' needs the value '${name}', which the input does not have as a string or an integer`);
  });
  if (path.includes("\\") || path.split("/").some(p => !p || p === "." || p === "..")) {
    fail(`the output path '${path}' must be relative and have no empty segment, '.', '..' or '\\'`);
  }
  return path;
}

export async function renderCustomTemplates(
  ctx: NormalizedContext,
  entries: readonly CustomEntry[],
  options: Record<string, unknown>,
): Promise<RenderedFile[]> {
  const renderer = (await (custom ??= import("./generated/behaviors/renderers.js").then(({ createRenderers }) => createRenderers())))["foo.log.contracts.custom"];
  const input = renderInput(ctx);
  const files: RenderedFile[] = [];
  const writers = new Map<string, { binding: string; instance: string }>();
  for (const [index, entry] of entries.entries()) {
    const binding = `ssot.config.yaml#/generate/${index}`;
    const resources = { "template.hbs": entry.template };
    const values = entry.each ? input.command_sets : [undefined];
    for (const [i, item] of values.entries()) {
      const data = entry.each ? { ...input, [entry.each.as]: item } : input;
      const path = outputPath(entry.output, { ...data, options }, !!entry.each);
      const instance = entry.each ? `instance.json/command_sets/${i}` : "cli-reference (instance.json)";
      const other = writers.get(path);
      if (other) {
        const names = binding === other.binding
          ? `the Instances ${other.instance} and ${instance} of the binding ${binding}`
          : `the bindings ${other.binding} and ${binding}`;
        throw new Error(`output-conflict: ${names} write the same file '${path}'`);
      }
      writers.set(path, { binding, instance });
      try {
        const { content } = renderer.render(data, { values: { options }, resources });
        files.push({ path, content });
      } catch (error) { renderError(error); }
    }
  }
  return files;
}

export interface OptionSpellings {
  of(commandSet: string, command?: string): string[][];
}

/**
 * The spellings of the options of the document `doc` (an Instance of foo.log.contracts.cli.document-local, whose references to other files are not read):
 * the output of the operation optionLists of the Contract foo.log.contracts.cli.document.
 */
export async function optionSpellings(doc: CliContractsDocument): Promise<OptionSpellings> {
  const instances = instancesOf([localRow], doc as unknown as Record<string, unknown>, resolve(INPUT_FILE));
  const run = prepareOperations(instances, source);
  const lists = await run.operation(0, "optionLists") as {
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

/** A field of a type of types.ts: whether it is optional, its TypeScript type, and the components the type references in the order it writes them. */
export interface TypeField {
  optional: boolean;
  ts: string;
  refs: string[];
}

/**
 * The declarations of the TypeScript types (types.ts) of a normalized document: the output of the operation declarations of the
 * Contract foo.log.contracts.ts.types. The commands and the components are in the order the document writes them; the names of the
 * types of a command and of the fields of its arguments and options are derived from the document by the generator.
 */
export interface TypeDeclarations {
  commands: {
    arguments: TypeField[];
    options: TypeField[];
    exits: { code: number; stdout: TypeField | null; stderr: TypeField | null }[];
  }[];
  components: {
    name: string;
    interface: boolean;
    extends: string;
    fields: (TypeField & { key: string })[];
    ts: string;
    refs: string[];
  }[];
}

// The document is the first Instance (the operation runs on it); the other bindings make its commands, arguments, options, exits and
// the objects under their Schemas and the components the Instances that the Relations resolve.
const typeRows = [binding("foo.log.contracts.ts.types"), ...bindingTable().filter(row => row.contract.id.startsWith("foo.log.contracts.ts.") && row.contract.id !== "foo.log.contracts.ts.types")];

/** The declarations of the TypeScript types of the normalized document `ctx`. */
export async function typeDeclarations(ctx: NormalizedContext): Promise<TypeDeclarations> {
  const instances = instancesOf(typeRows, renderInput(ctx) as unknown as Record<string, unknown>, resolve(INPUT_FILE));
  return await prepareOperations(instances, source).operation(0, "declarations") as TypeDeclarations;
}

/** The input of the Renderer Contract foo.log.contracts.ts-types: the declarations with the names of the types and the keys of the fields. */
export interface TypesInput {
  commands: {
    prefix: string;
    arguments: (TypeField & { key: string })[];
    options: (TypeField & { key: string })[];
    exits: TypeDeclarations["commands"][number]["exits"];
  }[];
  components: TypeDeclarations["components"];
}

/** types.ts: the output of the Renderer Contract foo.log.contracts.ts-types. */
export async function renderTypes(input: TypesInput): Promise<string> {
  const renderers = await (custom ??= import("./generated/behaviors/renderers.js").then(({ createRenderers }) => createRenderers()));
  try {
    return renderers["foo.log.contracts.ts-types"].render(input).content;
  } catch (error) { renderError(error); }
}
