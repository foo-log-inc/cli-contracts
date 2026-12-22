/**
 * The types a contract declares, as a type expression of its JSON Schema (`schemaType`, `optionField`), and the TypeScript text of a
 * type expression (`typeToTs`). Every generator reads the types through these functions: src/generators/type-model.ts for the
 * languages without structural types, and the Leaf TsTypeExpr, which the Behaviors of the Contracts foo.log.contracts.ts.*
 * (contracts/behaviors/ts-types.ts) call for types.ts. A JSON Schema is a tree of any depth, so it is walked here by recursion (the
 * Behaviors are not recursive).
 *
 * This module is the Leaf module of ssot.config.yaml: it imports only ssot-contracts/bc-authoring, and declares the members of a
 * JSON Schema and of an option that it reads.
 */
import { leaf, type WireValue } from "ssot-contracts/bc-authoring";

/** The members of a JSON Schema that the types read. */
export type JsonSchema = {
  $ref?: string;
  type?: string | string[];
  properties?: Record<string, JsonSchema>;
  required?: string[];
  items?: JsonSchema;
  enum?: unknown[];
  additionalProperties?: boolean | JsonSchema;
  oneOf?: JsonSchema[];
  anyOf?: JsonSchema[];
  allOf?: JsonSchema[];
  [key: string]: unknown;
};

/** The members of an option that its type reads. */
export interface OptionTypeSource {
  schema?: JsonSchema;
  repeatable?: boolean;
}

export type TypeExpr =
  | { kind: "unknown" }
  | { kind: "string" }
  | { kind: "integer" }
  | { kind: "number" }
  | { kind: "boolean" }
  /** A component, by its name. */
  | { kind: "ref"; name: string }
  /** An enum: one of the values. */
  | { kind: "literals"; values: unknown[] }
  /** oneOf or anyOf. */
  | { kind: "union"; members: TypeExpr[] }
  /** allOf. */
  | { kind: "intersection"; members: TypeExpr[] }
  | { kind: "array"; items: TypeExpr }
  | { kind: "object"; fields: Field[] }
  /** An object of any keys; `values` is the type of every value when the schema gives one (`additionalProperties`). */
  | { kind: "map"; values?: TypeExpr };

export interface Field {
  name: string;
  optional: boolean;
  type: TypeExpr;
}

/** The name of the component a `$ref` references: its last name. */
export function refName(ref: string): string {
  const parts = ref.split("/");
  return parts[parts.length - 1]!;
}

/** A JSON Schema as a type expression. */
export function schemaType(schema?: JsonSchema): TypeExpr {
  if (!schema) return { kind: "unknown" };
  if (schema.$ref) return { kind: "ref", name: refName(schema.$ref) };
  if (schema.oneOf) return { kind: "union", members: schema.oneOf.map(schemaType) };
  if (schema.anyOf) return { kind: "union", members: schema.anyOf.map(schemaType) };
  if (schema.allOf) return { kind: "intersection", members: schema.allOf.map(schemaType) };
  if (schema.enum) return { kind: "literals", values: schema.enum };
  switch (schema.type) {
    case "string":
      return { kind: "string" };
    case "integer":
      return { kind: "integer" };
    case "number":
      return { kind: "number" };
    case "boolean":
      return { kind: "boolean" };
    case "array":
      return { kind: "array", items: schemaType(schema.items) };
    case "object":
      if (schema.properties) {
        const required = new Set(schema.required ?? []);
        return {
          kind: "object",
          fields: Object.entries(schema.properties).map(([name, s]) => ({
            name,
            optional: !required.has(name),
            type: schemaType(s),
          })),
        };
      }
      if (typeof schema.additionalProperties === "object" && schema.additionalProperties !== null) {
        return { kind: "map", values: schemaType(schema.additionalProperties) };
      }
      return { kind: "map" };
    default:
      return { kind: "unknown" };
  }
}

/**
 * Whether the option's values are collected into an array: a value option the
 * contract declares `repeatable`, given once per value (`--tag a --tag b`).
 */
export function optionTakesManyValues(opt: OptionTypeSource): boolean {
  return opt.schema?.type !== "boolean" && opt.repeatable === true;
}

/**
 * The client's type of an option's value, in every language. A repeatable
 * option is given once for each of its values: its type is the array of the
 * schema's items when the schema is an array, else of the schema (the program
 * checks each value against the same: the items, else the schema).
 */
export function optionField(opt: OptionTypeSource): TypeExpr {
  const type = schemaType(opt.schema);
  if (!optionTakesManyValues(opt)) return type;
  return type.kind === "array" ? type : { kind: "array", items: type };
}

const IDENTIFIER = /^[A-Za-z_$][\w$]*$/;

/** A key as a property name in an object type: the key when it is an identifier of ASCII letters, digits, `_` and `$`, else its JSON string. */
export function propertyName(key: string): string {
  return IDENTIFIER.test(key) ? key : JSON.stringify(key);
}

/** A type TypeScript writes with `|` or `&`. */
export function isCompound(type: TypeExpr): boolean {
  return (
    ((type.kind === "union" || type.kind === "intersection") && type.members.length > 1) ||
    (type.kind === "literals" && type.values.length > 1)
  );
}

/**
 * A type expression as TypeScript (`ts`), and the names of the components it references in the order it writes them (`refs`). The
 * names are written as they are: the generator checks that each is an identifier.
 */
export function typeToTs(type: TypeExpr): { ts: string; refs: string[] } {
  const refs: string[] = [];
  const text = (t: TypeExpr): string => {
    switch (t.kind) {
      case "unknown":
        return "unknown";
      case "ref":
        refs.push(t.name);
        return t.name;
      case "union":
        return t.members.map(text).join(" | ");
      case "intersection":
        return t.members.map(text).join(" & ");
      case "literals":
        return t.values.map((v) => (typeof v === "string" ? JSON.stringify(v) : String(v))).join(" | ");
      case "string":
        return "string";
      case "integer":
      case "number":
        return "number";
      case "boolean":
        return "boolean";
      case "array":
        // An element type of several members is parenthesized: `("a" | "b")[]`.
        return isCompound(t.items) ? `(${text(t.items)})[]` : `${text(t.items)}[]`;
      case "object":
        return `{ ${t.fields.map((f) => `${propertyName(f.name)}${f.optional ? "?" : ""}: ${text(f.type)}`).join("; ")} }`;
      case "map":
        if (t.values === undefined) return "Record<string, unknown>";
        return `Record<string, ${text(t.values)}>`;
    }
  };
  return { ts: text(type), refs };
}

type FieldText = { key: string; optional: boolean; ts: string; refs: string[] };

function fieldsOf(schema: JsonSchema): FieldText[] {
  const required = new Set(schema.required ?? []);
  return Object.entries(schema.properties ?? {}).map(([key, s]) => ({ key: propertyName(key), optional: !required.has(key), ...typeToTs(schemaType(s)) }));
}

/** The Leaf the Behaviors of the Contracts foo.log.contracts.ts.* call for the types of types.ts. */
export class TsTypeExpr {
  /** The TypeScript type of a JSON Schema (`unknown` without one). */
  @leaf static schemaTs(schema: WireValue): { ts: string; refs: string[] } {
    return typeToTs(schemaType((schema ?? undefined) as JsonSchema | undefined));
  }

  /** The TypeScript type of an option's value. */
  @leaf static optionTs(option: WireValue): { ts: string; refs: string[] } {
    return typeToTs(optionField(option as OptionTypeSource));
  }

  /**
   * What the declaration of a component reads from its Schema: each member of its allOf (a reference by its name, an object with
   * properties by its fields, another Schema by its type), its properties as fields when it is an object with properties, the type
   * of its items when it is an array with items, its enum as literals, and its type.
   */
  @leaf static componentParts(schema: WireValue): {
    hasAllOf: boolean;
    allOf: { kind: string; ts: string; fields: { key: string; optional: boolean; ts: string; refs: string[] }[]; refs: string[] }[];
    objectWithProperties: boolean;
    fields: { key: string; optional: boolean; ts: string; refs: string[] }[];
    arrayWithItems: boolean;
    items: { ts: string; refs: string[] };
    hasEnum: boolean;
    literals: string;
    type: { ts: string; refs: string[] };
  } {
    const s = schema as JsonSchema;
    const objectWithProperties = (x: JsonSchema): boolean => x.type === "object" && !!x.properties;
    return {
      hasAllOf: !!s.allOf,
      allOf: (s.allOf ?? []).map((sub) =>
        sub.$ref
          ? { kind: "ref", ts: refName(sub.$ref), fields: [], refs: [refName(sub.$ref)] }
          : objectWithProperties(sub)
            ? ((fields) => ({ kind: "fields", ts: "", fields, refs: fields.flatMap((f) => f.refs) }))(fieldsOf(sub))
            : { kind: "type", fields: [], ...typeToTs(schemaType(sub)) },
      ),
      objectWithProperties: objectWithProperties(s),
      fields: objectWithProperties(s) ? fieldsOf(s) : [],
      arrayWithItems: s.type === "array" && !!s.items,
      items: typeToTs(schemaType(s.items)),
      hasEnum: !!s.enum,
      literals: s.enum ? typeToTs({ kind: "literals", values: s.enum }).ts : "",
      type: typeToTs(schemaType(s)),
    };
  }
}
