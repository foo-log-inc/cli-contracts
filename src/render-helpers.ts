/**
 * The helpers that the templates of the Renderer Contracts call besides the standard helpers of ssot-contracts
 * (docs/render.md of ssot-contracts). They are given to `generate` as its third argument, so none of their names may
 * be the name of a standard helper.
 */
import type { JsonSchema } from "./json-schema.js";
import type { Constraints } from "./generated/contract-types.js";
import { requiredOneOfGroups } from "./constraints.js";

/** The Handlebars options object of a block helper: `fn` renders the body of the block. */
interface BlockOptions {
  fn(context: unknown): string;
}

/** One row of the property table of a Schema: the dotted path of the property, its type, whether it is required, its description. */
export interface SchemaRow {
  path: string;
  type: string;
  required: boolean;
  description: string;
}

/** The name of the definition a `$ref` points to (the last segment). */
function refToName(ref: string): string {
  return ref.split("/").pop() ?? ref;
}

function isNestedObject(schema: JsonSchema): boolean {
  return schema.type === "object" && !!schema.properties && !schema.$ref;
}

function isArrayOfObjects(schema: JsonSchema): boolean {
  if (schema.type !== "array" || !schema.items) return false;
  const items = schema.items;
  return (items.type === "object" && !!items.properties) || !!items.$ref;
}

function describeType(schema: JsonSchema): string {
  if (schema.$ref) return refToName(schema.$ref);

  if (schema.enum) {
    const vals = schema.enum.map((v) => (typeof v === "string" ? `"${v}"` : String(v)));
    return vals.length <= 5 ? vals.join(" \\| ") : `enum(${vals.length} values)`;
  }

  if (schema.type === "array") {
    return schema.items ? `${describeType(schema.items)}[]` : "array";
  }

  if (schema.type === "object") {
    return schema.additionalProperties ? "Record<string, any>" : "object";
  }

  const base = String(schema.type ?? "any");

  const constraints: string[] = [];
  if (schema.format) constraints.push(`format: ${schema.format}`);
  if (schema.minimum !== undefined) constraints.push(`min: ${schema.minimum}`);
  if (schema.maximum !== undefined) constraints.push(`max: ${schema.maximum}`);

  return constraints.length > 0 ? `${base} (${constraints.join(", ")})` : base;
}

/**
 * The rows of the property table of a Schema. Nested objects are flattened with dot notation (`errors[].path`).
 * A template cannot tell whether a table has a row before it writes the header, so the rows are computed here.
 */
function flattenSchemaRows(schema: JsonSchema, prefix: string): SchemaRow[] {
  const rows: SchemaRow[] = [];

  if (schema.type === "object" && schema.properties) {
    const requiredSet = new Set(schema.required ?? []);
    for (const [prop, propSchema] of Object.entries(schema.properties)) {
      const path = prefix ? `${prefix}.${prop}` : prop;
      const required = requiredSet.has(prop);
      const description = propSchema.description ?? "";

      if (isNestedObject(propSchema)) {
        rows.push({ path, type: "object", required, description });
        rows.push(...flattenSchemaRows(propSchema, path));
      } else if (isArrayOfObjects(propSchema)) {
        const itemSchema = propSchema.items as JsonSchema;
        const type = itemSchema.$ref ? `${refToName(itemSchema.$ref)}[]` : "object[]";
        rows.push({ path, type, required, description });
        if (!itemSchema.$ref) rows.push(...flattenSchemaRows(itemSchema, `${path}[]`));
      } else {
        rows.push({ path, type: describeType(propSchema), required, description });
      }
    }
  } else if (schema.type === "array" && schema.items) {
    if (schema.items.properties) rows.push(...flattenSchemaRows(schema.items, prefix ? `${prefix}[]` : "[]"));
  }

  return rows;
}

/** The helpers of cli-contracts (`generate`'s third argument). */
export const cliHelpers: Readonly<Record<string, (...args: any[]) => unknown>> = {
  /** The rows of the property table of a Schema; empty when the Schema has no property to list. */
  schemaRows: (schema: JsonSchema) => flattenSchemaRows(schema, ""),

  /** The name of the definition a `$ref` points to. */
  refName: (ref: string) => refToName(ref),

  /** The anchor of a heading (GitHub style, restricted to a-z, 0-9 and `-`). */
  anchor: (text: string) => text.toLowerCase().replace(/[^a-z0-9-]/g, "-"),

  /** `JSON.stringify` of the value on one line. */
  jsonInline: (value: unknown) => JSON.stringify(value),

  /** The groups of a command's `requiredOneOf` (the contract writes one group as a list of names, or a list of groups). */
  requiredOneOfGroups: (constraints: Constraints | undefined) => requiredOneOfGroups(constraints),

  /** Block: the body with `prefix` in front of every line that is not empty. */
  indent(this: unknown, prefix: string, options: BlockOptions) {
    return options
      .fn(this)
      .split("\n")
      .map((line) => (line === "" ? line : `${prefix}${line}`))
      .join("\n");
  },

  /** Block: the body without its last line break (the document does not end with a blank line). */
  chomp(this: unknown, options: BlockOptions) {
    return options.fn(this).replace(/\n$/, "");
  },
};
