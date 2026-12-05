/**
 * The one module that calls ssot-contracts. It checks a value against a Contract of contracts/ (the structure of a
 * document, of a configuration, of an x-agent) and reports the violations of the Schema. It also renders the markdown
 * reference with the Renderer Contract of renderers/, and the templates of a user with Renderer Contracts that it builds for them.
 *
 * The Contracts, the Schemas they refer to, the bindings, the Renderer Contracts and their templates are the files of
 * contracts/, schemas/ and renderers/. They are given to ssot-contracts as a memory source, so neither the check nor the
 * rendering needs the working directory or a configuration file.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { generate, memorySource, parseYaml, ResolveError, validate } from "ssot-contracts";
import type { Config } from "ssot-contracts";
import type { MarkdownGeneratorOptions, NormalizedContext } from "./generated/contract-types.js";
import type { CustomEntry } from "./custom-templates.js";
import { cliHelpers } from "./render-helpers.js";

/** The path of the checked value in the memory source. */
const INSTANCE_FILE = "instance.json";

/** A violation of the Schema: where (a JSON Pointer into the value; empty for the value itself) and why. */
export interface StructureViolation {
  path: string;
  message: string;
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

/**
 * The violations of the Schema of the Contract `contract` (an id such as `cli.document`) by `value`: empty when
 * `value` satisfies it. For the Contract of a part of a document (cli.xagent), the parts of `value` it selects are checked.
 */
export async function structureViolations(contract: string, value: unknown): Promise<StructureViolation[]> {
  const { files, bindings: all } = staticParts();
  const selected = all.filter((b) => b.contract.startsWith(`${contract}@`));
  if (selected.length === 0) throw new Error(`contracts/bindings.yaml has no binding of the Contract "${contract}"`);
  // An Instance of ssot-contracts is an object; any other value is a violation of the type that every Schema declares.
  if (!isRecord(value)) return [{ path: "", message: `Expected an object, received ${value === null ? "null" : Array.isArray(value) ? "array" : typeof value}` }];

  const source = memorySource({
    config: { contracts: ["contracts"], instances: selected.map((b) => ({ ...b, files: [INSTANCE_FILE] })) },
    files: { ...files, [INSTANCE_FILE]: value },
  });
  try {
    const report = await validate(source);
    // The ID of the one Instance is not checked against anything: only the Schema decides what is a structural failure.
    return report.violations.filter((v) => v.kind === "schema").map((v) => ({ path: v.path ?? "", message: v.reason }));
  } catch (error) {
    // A value outside the JSON data model (a number that is not finite) is a failure of the value; any other error is of the contracts.
    if (error instanceof ResolveError && error.errors.every((e) => e.code === "not-json-compatible")) {
      return error.errors.map((e) => ({ path: "", message: e.message }));
    }
    throw error;
  }
}

/** The text of a structural failure, or `undefined` when `value` satisfies the Contract. */
export async function structureFailure(contract: string, value: unknown): Promise<string | undefined> {
  const violations = await structureViolations(contract, value);
  if (violations.length === 0) return undefined;
  const lines = violations.map((v) => `  ${v.path === "" ? "(root)" : v.path}: ${v.message}`);
  return `Schema validation failed:\n${lines.join("\n")}`;
}

/** The place of the x-agent of the one command of the document `xagentViolations` builds. */
const XAGENT_PATH = "/command_sets/x/commands/x/x-agent";

/**
 * The violations of the Schema of the x-agent (the Contract cli.xagent) by `xAgent`, with the path relative to the
 * x-agent (empty for the x-agent itself). The Contract selects the x-agent of the commands of a document, so the value
 * is put at that place of a document of its own.
 */
export async function xagentViolations(xAgent: unknown): Promise<StructureViolation[]> {
  const document = { command_sets: { x: { commands: { x: { "x-agent": xAgent } } } } };
  const violations = await structureViolations("cli.xagent", document);
  return violations.map((v) => ({ ...v, path: v.path.startsWith(XAGENT_PATH) ? v.path.slice(XAGENT_PATH.length) : v.path }));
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

/** Names of the data of an entry that renders once (it has no list of its own to iterate). */
const ONCE_ELEMENT = "entry";
const ONCE_OUTPUT = "outputFile";

/**
 * Renders the entries of the templates of a user (src/custom-templates.ts) with the Renderer Contracts that this function builds for them: one
 * Renderer Contract and one binding of `generate` for each entry, with the template as the resource. The data of a template are the normalized
 * contract with `options` (the options of the generator) and, for an entry with `each`, the element as its `as` variable.
 *
 * The helpers of a template are the standard helpers of ssot-contracts only, as they were (eq, ne, json, pascalCase, camelCase, snakeCase, upper,
 * lower and join). The Renderer Contracts declare `text/html` as the media type, as the value of `{{ }}` is escaped like HTML in the templates of a user.
 * An entry without `each` renders once: ssot-contracts takes the data and the placeholders of the output path only for a binding with `forEach`, so the entry
 * selects `/info` as `entry`, and gives a path without a placeholder as the value `outputFile`.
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
        if (entry.each !== undefined) {
          return { renderer, input: { contract, forEach: entry.each, values: { options } }, output: entry.output };
        }
        const hasPlaceholder = /\{[^{}]*\}/.test(entry.output);
        return {
          renderer,
          input: {
            contract,
            forEach: { select: "/info", as: ONCE_ELEMENT },
            values: hasPlaceholder ? { options } : { options, [ONCE_OUTPUT]: entry.output },
          },
          output: hasPlaceholder ? entry.output : `{${ONCE_OUTPUT}}`,
        };
      }),
    {},
  );
}
