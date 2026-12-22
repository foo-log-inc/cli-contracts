/**
 * The templates of a user (a directory with generator.yaml and Handlebars templates). This module reads the manifest and
 * the templates, and turns each entry into the terms of the rendering of src/contract-source.ts (the output path with
 * `{name}` placeholders, the list that `each` names). It does not render.
 */
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { parseSingleDocument } from "./contract-source.js";

/** One entry of `entrypoints` of generator.yaml, as it is written. */
interface ManifestEntrypoint {
  template: string;
  output: string;
  each?: string;
}

/** The list of the context that an entry iterates: the element is the `as` variable of the template, and `select` picks the elements of the context. */
interface EachList {
  select: string;
  as: string;
}

/** An entry that is ready to render. */
export interface CustomEntry {
  /** The text of the template. */
  template: string;
  /** The output path with `{<name>[.<name>...]}` placeholders (the values of the data of the template). */
  output: string;
  /** The list the entry iterates, or `undefined` for an entry that renders once. */
  each: EachList | undefined;
}

/**
 * The lists of the context that `each` can name, by the field of the context. An entry writes one file for each element, and
 * the template reads the element as the variable `as`. `each` is the name of the field (`command_sets`), or the same name in camelCase
 * (`commandSets`); any other name is an error.
 */
const EACH_LISTS: Readonly<Record<string, EachList>> = {
  command_sets: { select: "/command_sets/*", as: "commandSet" },
};

const camelCase = (field: string): string => field.replace(/_([a-z0-9])/g, (_, c: string) => c.toUpperCase());

/** The list that `each` names, or `undefined` when it names none. */
function eachList(each: string): EachList | undefined {
  const field = Object.keys(EACH_LISTS).find((name) => each === name || each === camelCase(name));
  return field === undefined ? undefined : EACH_LISTS[field];
}

const PLACEHOLDER_EXPRESSION = /\{\{\s*([A-Za-z_][A-Za-z0-9_]*(?:\.[A-Za-z_][A-Za-z0-9_]*)*)\s*\}\}/g;

/**
 * The output path of an entry as the placeholders of the output path of ssot-contracts: `{{options.packageName}}` is
 * `{options.packageName}`. An output path may hold nothing but such values.
 */
function outputTemplate(output: string, where: string): string {
  const converted = output.replace(PLACEHOLDER_EXPRESSION, (_, name: string) => `{${name}}`);
  if (/\{\{|\}\}/.test(converted)) {
    throw new Error(`${where}: output '${output}' may contain only values ({{name}} or {{name.member}}), not other Handlebars expressions`);
  }
  return converted;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** The entries of generator.yaml in `templateDir`, each with the text of its template. */
export async function loadCustomEntries(templateDir: string): Promise<CustomEntry[]> {
  const manifestPath = resolve(templateDir, "generator.yaml");
  const manifest: unknown = parseSingleDocument(await readFile(manifestPath, "utf-8"), manifestPath);
  if (!isRecord(manifest) || !Array.isArray(manifest.entrypoints)) {
    throw new Error(`${manifestPath}: entrypoints must be a list`);
  }

  const entries: CustomEntry[] = [];
  for (const [index, raw] of (manifest.entrypoints as unknown[]).entries()) {
    const where = `${manifestPath}: entrypoints[${index}]`;
    if (!isRecord(raw) || typeof raw.template !== "string" || typeof raw.output !== "string") {
      throw new Error(`${where} must have the strings template and output`);
    }
    const entry = raw as unknown as ManifestEntrypoint;
    let each: EachList | undefined;
    if (entry.each !== undefined) {
      each = eachList(entry.each);
      if (each === undefined) {
        const names = Object.keys(EACH_LISTS).flatMap((name) => [name, camelCase(name)]);
        throw new Error(`${where}: each '${entry.each}' is not a list of the context (${[...new Set(names)].join(", ")})`);
      }
    }
    entries.push({
      template: await readFile(resolve(templateDir, entry.template), "utf-8"),
      output: outputTemplate(entry.output, where),
      each,
    });
  }
  return entries;
}
