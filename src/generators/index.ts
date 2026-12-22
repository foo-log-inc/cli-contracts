import { mkdir, writeFile, rm } from "node:fs/promises";
import { resolve, dirname, basename } from "node:path";
import type { GeneratorOutput, GenerateResult } from "../generated/types.js";
import type { GeneratorConfig, NormalizedContext } from "../generated/contract-types.js";
import { generateMarkdown, renderCustomTemplates } from "../contract-source.js";
import { loadCustomEntries } from "../custom-templates.js";

/** A contract a generator runs on: the file it was read from, its normalized context, and its text (the language generators embed it). */
export interface GenerateSource {
  file: string;
  ctx: NormalizedContext;
  contractYaml?: string;
}

/**
 * Runs each generator on every contract of `sources`. A generator writes the
 * files of all the contracts, in the order of `sources`, and fails, writing
 * none of them, when two contracts would write the same file.
 */
export async function runGenerators(
  sources: readonly GenerateSource[],
  generators: Record<string, GeneratorConfig>,
  filterNames?: string[],
  overrideOutput?: string,
  dryRun = false,
  clean = false,
): Promise<GenerateResult> {
  // Every generator renders first; --clean then removes the output of those
  // that rendered, once, before any of them writes (generators may share an output).
  const outcomes: ({ name: string; result: GeneratorOutput } | { name: string; output: string; files: GeneratedFile[] })[] = [];

  for (const [name, config] of Object.entries(generators)) {
    if (filterNames && filterNames.length > 0 && !filterNames.includes(name)) {
      continue;
    }

    if (!config.enabled) {
      outcomes.push({ name, result: { name, status: "skipped", files: [] } });
      continue;
    }

    try {
      const output = overrideOutput
        ? resolve(overrideOutput, name)
        : resolve(config.output);

      const rendered: GeneratedFile[][] = [];
      for (const source of sources) {
        rendered.push(await renderGenerator(config, source.ctx, output, source.contractYaml));
      }
      assertNoConflict(sources, rendered);
      outcomes.push({ name, output, files: rendered.flat() });
    } catch (err) {
      outcomes.push({ name, result: failedGenerator(name, err) });
    }
  }

  if (clean && !dryRun) {
    for (const output of new Set(outcomes.flatMap((o) => ("output" in o ? [o.output] : [])))) {
      await rm(output, { recursive: true, force: true });
    }
  }

  const results: GeneratorOutput[] = [];
  for (const outcome of outcomes) {
    if ("result" in outcome) {
      results.push(outcome.result);
      continue;
    }
    try {
      results.push({ name: outcome.name, status: "success", files: await writeFiles(outcome.files, dryRun) });
    } catch (err) {
      results.push(failedGenerator(outcome.name, err));
    }
  }

  return { generators: results };
}

function failedGenerator(name: string, err: unknown): GeneratorOutput {
  return { name, status: "failed", files: [], error: (err as Error).message };
}

/** A file a generator writes: its absolute path and its text. */
type GeneratedFile = readonly [string, string];

/** Throws when the files rendered for two contracts (`rendered[i]` for `sources[i]`) have the same path. */
function assertNoConflict(sources: readonly GenerateSource[], rendered: readonly GeneratedFile[][]): void {
  const writers = new Map<string, number>();
  rendered.forEach((files, index) => {
    for (const [path] of files) {
      const writer = writers.get(path);
      if (writer !== undefined && writer !== index) {
        throw new Error(`${sources[writer]!.file} and ${sources[index]!.file} write the same file '${path}'`);
      }
      writers.set(path, index);
    }
  });
}

/** The files a generator renders for a contract, in the order it writes them. */
async function renderGenerator(
  config: GeneratorConfig,
  ctx: NormalizedContext,
  outputPath: string,
  contractYaml?: string,
): Promise<GeneratedFile[]> {
  const templates = config.templates;
  const options = config.options ?? {};

  if (templates === "builtin:markdown") {
    const md = await generateMarkdown(ctx, {
      includeExamples: (options.includeExamples as boolean) ?? true,
      includeSchemas: (options.includeSchemas as boolean) ?? true,
      includeExtensions: (options.includeExtensions as boolean) ?? true,
      includeToc: true,
    });
    return under(dirname(outputPath), [[basename(outputPath), md]]);
  }

  if (templates === "builtin:typescript") {
    return under(outputPath, Object.entries(await renderTypeScript(ctx, options, outputPath, contractYaml)));
  }

  const language = LANGUAGE_GENERATORS[templates];
  if (language) {
    return under(outputPath, Object.entries(await language(ctx, options, contractYaml)));
  }

  const rendered = await renderCustomTemplates(ctx, await loadCustomEntries(templates), options);
  return under(outputPath, rendered.map((file) => [file.path, file.content] as const));
}

/** The files of `output` (each path relative to `outputPath`, and its text) with their absolute paths. */
function under(outputPath: string, output: readonly (readonly [string, string])[]): GeneratedFile[] {
  return output.map(([filename, content]) => [resolve(outputPath, filename), content] as const);
}

function requiredOption(options: Record<string, unknown>, name: string, templates: string): string {
  const value = options[name];
  if (typeof value !== "string" || value === "") {
    throw new Error(`${templates} needs options.${name}`);
  }
  return value;
}

/** The generators of the languages whose programs run on a cli-contracts runtime. */
const LANGUAGE_GENERATORS: Record<
  string,
  (ctx: NormalizedContext, options: Record<string, unknown>, contractYaml?: string) => Promise<Record<string, string>>
> = {
  "builtin:go": async (ctx, options, contractYaml) =>
    (await import("./go.js")).generateGo(ctx, { package: requiredOption(options, "package", "builtin:go"), contractYaml }),
  "builtin:rust": async (ctx, _options, contractYaml) =>
    (await import("./rust.js")).generateRust(ctx, { contractYaml }),
  "builtin:python": async (ctx, _options, contractYaml) =>
    (await import("./python.js")).generatePython(ctx, { contractYaml }),
  "builtin:php": async (ctx, options, contractYaml) =>
    (await import("./php.js")).generatePhp(ctx, { namespace: requiredOption(options, "namespace", "builtin:php"), contractYaml }),
};

/** Writes each file of `files` in their order, unless `dryRun`, and returns their paths in that order. */
async function writeFiles(files: readonly GeneratedFile[], dryRun: boolean): Promise<string[]> {
  for (const [filePath, content] of files) {
    if (!dryRun) {
      await mkdir(dirname(filePath), { recursive: true });
      await writeFile(filePath, content, "utf-8");
    }
  }
  return files.map(([filePath]) => filePath);
}

async function renderTypeScript(
  ctx: NormalizedContext,
  options: Record<string, unknown>,
  outputPath: string,
  contractYaml?: string,
): Promise<Record<string, string>> {
  const runtimeImport = options.runtimeImport;
  if (runtimeImport !== undefined && (typeof runtimeImport !== "string" || runtimeImport === "")) {
    throw new Error("builtin:typescript options.runtimeImport must be a module specifier");
  }
  const { checkRuntimeImport, generateTypeScript } = await import("./typescript.js");
  // The consumer's behavior-contracts is checked before anything is generated.
  if (runtimeImport !== undefined) await checkRuntimeImport(runtimeImport, outputPath);
  return generateTypeScript(ctx, {
    emitTypes: (options.emitTypes as boolean) ?? true,
    emitClient: (options.emitClient as boolean) ?? true,
    emitValidators: (options.emitValidators as boolean) ?? true,
    emitProgram: (options.emitProgram as boolean) ?? true,
    contractYaml,
    ...(runtimeImport !== undefined ? { runtimeImport } : {}),
  });
}
