import type { JsonSchema } from "./json-schema.js";
import type { Constraints } from "./generated/contract-types.js";
import { requiredOneOfGroups } from "./constraints.js";
import { bindJson, operationLeaves as Std, type SchemaProperty, type SchemaVisit } from "./generated/behaviors/foo.log.contracts.cli.schema-table@1.0.0.js";

interface BlockOptions {
  fn(context: unknown): string;
}

export interface SchemaRow {
  path: string;
  type: string;
  required: boolean;
  description: string;
}

const table = bindJson({});

interface Parent {
  path: string;
  children: string;
  properties?: Map<string, SchemaProperty>;
  arrayRow?: SchemaRow;
  suffix: string;
}

function typeOf(visit: SchemaVisit, property: SchemaProperty | undefined, nested: boolean, suffix: string) {
  const schema = visit.schema;
  const enumeration = (property?.enum ?? schema.enum)?.map(value => typeof value === "string" ? `"${value}"` : String(value));
  return table.displayType({ self: {
    kind: visit.type || String(property?.type ?? schema.type ?? "any"), ref: visit.ref,
    nested, record: !!schema.additionalProperties, enumeration, suffix,
    format: schema.format || undefined, minimum: schema.minimum?.toString(), maximum: schema.maximum?.toString(),
  } });
}

// 各訪問は親の添字から表示位置を得る。配列では要素の型を親の行へ反映する。
function schemaRows(schema: JsonSchema): SchemaRow[] {
  const rows: SchemaRow[] = [];
  const parents: Parent[] = [];
  for (const visit of Std.walkSchema(schema)) {
    const parent = parents[visit.parent];
    const property = visit.keyword === "properties" ? parent?.properties?.get(visit.name) : undefined;
    const nested = visit.type === "object" && !!visit.schema.properties && !visit.ref;
    const items = visit.type === "array" ? visit.schema.items : undefined;
    const state = table.row({ self: {
      parentKind: parent?.children, prefix: parent?.path, keyword: visit.keyword, name: visit.name,
      nested, arrayObject: !!items?.$ref || (items?.type === "object" && !!items.properties),
    } });
    const current: Parent = { ...state, suffix: "" };
    parents.push(current);
    if (state.children === "object") {
      current.properties = new Map(Std.schemaProperties(visit.schema).map(p => [p.name, p]));
    }
    let row: SchemaRow | undefined;
    if (state.show && property) {
      row = { path: state.path, type: "", required: visit.required, description: visit.description };
      rows.push(row);
    } else if (visit.keyword === "items") {
      row = parent?.arrayRow;
      current.suffix = parent?.suffix ?? "";
    }
    if (!row) continue;
    if (items && (state.children === "array" || (!visit.ref && !visit.schema.enum))) {
      current.suffix += "[]";
      current.arrayRow = row;
    } else {
      row.type = typeOf(visit, property, nested, current.suffix);
    }
  }
  return rows;
}

export const cliHelpers = {
  schemaRows,
  refName: (ref: string) => table.refName({ self: { ref } }),
  // 従来の正規表現と同じ UTF-16 の単位で置換する。
  anchor: (text: string) => table.anchor({ self: { units: text.toLowerCase().split("") } }),
  jsonInline: Std.jsonText,
  requiredOneOfGroups: (constraints: Constraints | undefined) => requiredOneOfGroups(constraints),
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
