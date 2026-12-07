import { mkdir, writeFile, rm } from "node:fs/promises";
import { resolve, dirname, basename } from "node:path";
import type { GeneratorOutput, GenerateResult } from "../generated/types.js";
import type { GeneratorConfig, NormalizedContext } from "../generated/contract-types.js";
import { generateMarkdown, renderCustomTemplates } from "../contract-source.js";
import { loadCustomEntries } from "../custom-templates.js";
import { generateTypeScript } from "./typescript.js";
import { generateGo } from "./go.js";
import { generateRust } from "./rust.js";
import { generatePython } from "./python.js";
import { generatePhp } from "./php.js";

export async function runGenerators(
  ctx: NormalizedContext,
  generators: Record<string, GeneratorConfig>,
  filterNames?: string[],
  overrideOutput?: string,
  dryRun = false,
  clean = false,
  contractYaml?: string,
): Promise<GenerateResult> {
  const results: GeneratorOutput[] = [];

  for (const [name, config] of Object.entries(generators)) {
    if (filterNames && filterNames.length > 0 && !filterNames.includes(name)) {
      continue;
    }

    if (!config.enabled) {
      results.push({ name, status: "skipped", files: [] });
      continue;
    }

    try {
      const output = overrideOutput
        ? resolve(overrideOutput, name)
        : resolve(config.output);

      if (clean && !dryRun) {
        await rm(output, { recursive: true, force: true });
      }

      const files = await runSingleGenerator(
        name,
        config,
        ctx,
        output,
        dryRun,
        contractYaml,
      );
      results.push({ name, status: "success", files });
    } catch (err) {
      results.push({
        name,
        status: "failed",
        files: [],
        error: (err as Error).message,
      });
    }
  }

  return { generators: results };
}

async function runSingleGenerator(
  name: string,
  config: GeneratorConfig,
  ctx: NormalizedContext,
  outputPath: string,
  dryRun: boolean,
  contractYaml?: string,
): Promise<string[]> {
  const templates = config.templates;
  const options = config.options ?? {};

  if (templates === "builtin:markdown") {
    const md = await generateMarkdown(ctx, {
      includeExamples: (options.includeExamples as boolean) ?? true,
      includeSchemas: (options.includeSchemas as boolean) ?? true,
      includeExtensions: (options.includeExtensions as boolean) ?? true,
      includeToc: true,
    });
    return writeFiles(dirname(outputPath), [[basename(outputPath), md]], dryRun);
  }

  if (templates === "builtin:typescript") {
    return runTypeScriptGenerator(ctx, outputPath, options, dryRun, contractYaml);
  }

  const language = LANGUAGE_GENERATORS[templates];
  if (language) {
    return writeFiles(outputPath, Object.entries(language(ctx, options, contractYaml)), dryRun);
  }

  const rendered = await renderCustomTemplates(ctx, await loadCustomEntries(templates), options);
  return writeFiles(outputPath, rendered.map((file) => [file.path, file.content] as const), dryRun);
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
  (ctx: NormalizedContext, options: Record<string, unknown>, contractYaml?: string) => Record<string, string>
> = {
  "builtin:go": (ctx, options, contractYaml) =>
    generateGo(ctx, { package: requiredOption(options, "package", "builtin:go"), contractYaml }),
  "builtin:rust": (ctx, _options, contractYaml) => generateRust(ctx, { contractYaml }),
  "builtin:python": (ctx, _options, contractYaml) => generatePython(ctx, { contractYaml }),
  "builtin:php": (ctx, options, contractYaml) =>
    generatePhp(ctx, { namespace: requiredOption(options, "namespace", "builtin:php"), contractYaml }),
};

/**
 * Writes each file of `output` (its path relative to `outputPath` and its text) in the order of `output`, unless `dryRun`, and returns their
 * absolute paths in that order.
 */
async function writeFiles(outputPath: string, output: readonly (readonly [string, string])[], dryRun: boolean): Promise<string[]> {
  const files: string[] = [];
  for (const [filename, content] of output) {
    const filePath = resolve(outputPath, filename);
    files.push(filePath);
    if (!dryRun) {
      await mkdir(dirname(filePath), { recursive: true });
      await writeFile(filePath, content, "utf-8");
    }
  }
  return files;
}

async function runTypeScriptGenerator(
  ctx: NormalizedContext,
  outputPath: string,
  options: Record<string, unknown>,
  dryRun: boolean,
  contractYaml?: string,
): Promise<string[]> {
  const output = generateTypeScript(ctx, {
    emitTypes: (options.emitTypes as boolean) ?? true,
    emitClient: (options.emitClient as boolean) ?? true,
    emitValidators: (options.emitValidators as boolean) ?? true,
    emitProgram: (options.emitProgram as boolean) ?? true,
    contractYaml,
  });

  return writeFiles(outputPath, Object.entries(output), dryRun);
}
