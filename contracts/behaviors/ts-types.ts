/**
 * The Behaviors of the Contracts foo.log.contracts.ts.* (contracts/ts-*.contract.yaml): the TypeScript types (types.ts) of a normalized
 * document, written in the vocabulary of behavior-contracts. The Contracts name each method with `sourceRef`; ssot-contracts takes the
 * source of the method from this file, so the file is not compiled on its own and declares no import.
 *
 * A Schema is not walked: each object under a Schema is an Instance of foo.log.contracts.ts.schema, and the operation expr of a Schema
 * reads the outputs of its children (the inverse Relations with `with`). The names of the members (the properties of a Schema) are in
 * the order the document writes them, as the inverse Relations give them.
 *
 * The names of the types and of the fields that are derived from the names of the document (the prefix of a command, the key of an
 * argument or an option) and the check that a referenced name is a TypeScript identifier are not written here: src/generators/typescript.ts
 * derives and checks them, in the order of the output of these operations.
 */
export class TsSchemaNode {
  /** The name of the member at the position of the Schema: the last name of its path (an index for a member of an array). */
  @behavior static name(self: Self): string {
    return [...self.$tsPath].reduce((last: string, c) => (c === "\u001F" ? "" : last + c), "");
  }

  /** The values of the enum of the Schema as TypeScript literals, separated by `|`: each value as its JSON text. */
  @behavior static literals(self: Self): string {
    const values: WireValue[] = self.enum ?? [];
    return values.map((v) => Std.jsonText(v)).join(" | ");
  }

  /**
   * The TypeScript type of the Schema (`ts`), whether TypeScript writes it with `|` or `&` (`compound`), the keyword that decides it
   * (`kind`: ref, oneOf, anyOf, allOf, enum, string, integer, number, boolean, array, object, map or unknown, in this order of
   * precedence), the name of the component it references (`ref`, the last name of `$ref`), whether it is an object with properties
   * (`objectWithProperties`), its properties as fields (`fields`, with the components their types reference as `fieldRefs`), the
   * members of its allOf (`allOfMembers`), and the components the type references in the order the type writes them (`refs`).
   *
   * The members (the properties in the order of the document, the elements of oneOf, anyOf and allOf by their indexes) are taken
   * from the Schema itself, and each is the child of its name (the inverse Relations). A member that is not an object has no
   * Instance: its type is `unknown`.
   */
  @behavior static expr(
    self: Self,
    properties: TsSchemaNode$expr$name[],
    items: TsSchemaNode$expr[],
    values: TsSchemaNode$expr[],
    oneOf: TsSchemaNode$expr$name[],
    anyOf: TsSchemaNode$expr$name[],
    allOf: TsSchemaNode$expr$name[],
  ): {
    ts: string;
    compound: boolean;
    kind: string;
    ref: string;
    objectWithProperties: boolean;
    fields: { key: string; optional: boolean; ts: string; refs: string[] }[];
    fieldRefs: string[];
    allOfMembers: {
      kind: string;
      objectWithProperties: boolean;
      ts: string;
      fields: { key: string; optional: boolean; ts: string; refs: string[] }[];
      fieldRefs: string[];
      refs: string[];
    }[];
    refs: string[];
  } {
    const required: string[] = self.required ?? [];
    // The properties: the key of a field is the name when it is an identifier of ASCII letters, digits, `_` and `$` that does not
    // start with a digit, else its JSON string.
    // Each name with its JSON string: the strings are in the order of the names, and differ as the names do, so the first string
    // that is left is that of the next name.
    const memberNames: string[] = Std.memberNames(self.properties);
    const quotedNames: string[] = memberNames.map((n) => Std.jsonText(n));
    const names: { name: string; quoted: string }[] = memberNames.reduce(
      (acc: { rest: string[]; names: { name: string; quoted: string }[] }, n) => ({
        rest: acc.rest.filter((q) => q !== acc.rest.reduce((first: string, x) => (first === "" ? x : first), "")),
        names: [...acc.names, { name: n, quoted: acc.rest.reduce((first: string, x) => (first === "" ? x : first), "") }],
      }),
      { rest: quotedNames, names: [] as { name: string; quoted: string }[] },
    ).names;
    const fields: { key: string; optional: boolean; ts: string; refs: string[] }[] = names
      .map((n) => ({ name: n.name, quoted: n.quoted, hits: properties.filter((p) => p.name === n.name) }))
      .map((h) => ({
        key: /^[A-Za-z_$][\w$]*$/.test(h.name) ? h.name : h.quoted,
        optional: !required.includes(h.name),
        found: h.hits.length > 0,
        ts: h.hits.map((p) => p.expr.ts).join(""),
        refs: h.hits.map((p) => p.expr.refs).flat(),
      }))
      .map((f) => ({ key: f.key, optional: f.optional, ts: f.found ? f.ts : "unknown", refs: f.refs }));
    // The members of oneOf, anyOf and allOf, by their indexes.
    const oneOfNames: string[] = (self.oneOf ?? []).reduce((acc: string[], m) => [...acc, String(acc.length as Int)], []);
    const anyOfNames: string[] = (self.anyOf ?? []).reduce((acc: string[], m) => [...acc, String(acc.length as Int)], []);
    const allOfNames: string[] = (self.allOf ?? []).reduce((acc: string[], m) => [...acc, String(acc.length as Int)], []);
    const oneOfMembers: { found: boolean; ts: string; refs: string[] }[] = oneOfNames
      .map((n) => oneOf.filter((m) => m.name === n))
      .map((hits) => ({ found: hits.length > 0, ts: hits.map((m) => m.expr.ts).join(""), refs: hits.map((m) => m.expr.refs).flat() }));
    const anyOfMembers: { found: boolean; ts: string; refs: string[] }[] = anyOfNames
      .map((n) => anyOf.filter((m) => m.name === n))
      .map((hits) => ({ found: hits.length > 0, ts: hits.map((m) => m.expr.ts).join(""), refs: hits.map((m) => m.expr.refs).flat() }));
    const allOfMembers: {
      kind: string;
      objectWithProperties: boolean;
      ts: string;
      fields: { key: string; optional: boolean; ts: string; refs: string[] }[];
      fieldRefs: string[];
      refs: string[];
    }[] = allOfNames
      .map((n) => allOf.filter((m) => m.name === n))
      .map((hits) => ({
        found: hits.length > 0,
        kind: hits.map((m) => m.expr.kind).join(""),
        objectWithProperties: hits.some((m) => m.expr.objectWithProperties),
        ts: hits.map((m) => m.expr.ts).join(""),
        fields: hits.map((m) => m.expr.fields).flat(),
        fieldRefs: hits.map((m) => m.expr.fieldRefs).flat(),
        refs: hits.map((m) => m.expr.refs).flat(),
      }))
      .map((m) => ({
        kind: m.kind,
        objectWithProperties: m.objectWithProperties,
        ts: m.found ? m.ts : "unknown",
        fields: m.fields,
        fieldRefs: m.fieldRefs,
        refs: m.refs,
      }));
    const ref: string = [...(self.$ref ?? "")].reduce((last: string, c) => (c === "/" ? "" : last + c), "");
    const kind: string =
      (self.$ref ?? "") !== "" ? "ref"
      : self.oneOf != null ? "oneOf"
      : self.anyOf != null ? "anyOf"
      : self.allOf != null ? "allOf"
      : self.enum != null ? "enum"
      : self.type === "object" ? (self.properties != null ? "object" : "map")
      : self.type === "string" || self.type === "integer" || self.type === "number" || self.type === "boolean" || self.type === "array" ? (self.type ?? "")
      : "unknown";
    // Each part is computed outside the choice of the kind (behavior-contracts does not lower a `map` inside a conditional branch);
    // the Instances of the children are only those of the keywords the Schema has.
    const itemTs: string = items.map((x) => (x.expr.compound ? "(" + x.expr.ts + ")[]" : x.expr.ts + "[]")).join("");
    const oneOfTs: string = oneOfMembers.map((m) => (m.found ? m.ts : "unknown")).join(" | ");
    const anyOfTs: string = anyOfMembers.map((m) => (m.found ? m.ts : "unknown")).join(" | ");
    const allOfTs: string = allOfMembers.map((m) => m.ts).join(" & ");
    const objectTs: string = "{ " + fields.map((f) => f.key + (f.optional ? "?" : "") + ": " + f.ts).join("; ") + " }";
    const valuesTs: string = values.map((v) => v.expr.ts).join("");
    const literals: string = this.literals(self);
    const oneOfRefs: string[] = oneOfMembers.map((m) => m.refs).flat();
    const anyOfRefs: string[] = anyOfMembers.map((m) => m.refs).flat();
    const allOfRefs: string[] = allOfMembers.map((m) => m.refs).flat();
    const itemRefs: string[] = items.map((x) => x.expr.refs).flat();
    const fieldRefs: string[] = fields.map((f) => f.refs).flat();
    const valueRefs: string[] = values.map((v) => v.expr.refs).flat();
    const noRefs: string[] = [];
    const ts: string =
      kind === "ref" ? ref
      : kind === "oneOf" ? oneOfTs
      : kind === "anyOf" ? anyOfTs
      : kind === "allOf" ? allOfTs
      : kind === "enum" ? literals
      : kind === "string" ? "string"
      : kind === "integer" || kind === "number" ? "number"
      : kind === "boolean" ? "boolean"
      : kind === "array" ? (items.length === 0 ? "unknown[]" : itemTs)
      : kind === "object" ? objectTs
      : kind === "map" ? (values.length === 0 ? "Record<string, unknown>" : "Record<string, " + valuesTs + ">")
      : "unknown";
    const refs: string[] =
      kind === "ref" ? [ref]
      : kind === "oneOf" ? oneOfRefs
      : kind === "anyOf" ? anyOfRefs
      : kind === "allOf" ? allOfRefs
      : kind === "array" ? itemRefs
      : kind === "object" ? fieldRefs
      : kind === "map" ? valueRefs
      : noRefs;
    const compound: boolean =
      (kind === "oneOf" && oneOfNames.length > 1) ||
      (kind === "anyOf" && anyOfNames.length > 1) ||
      (kind === "allOf" && allOfNames.length > 1) ||
      (kind === "enum" && (self.enum ?? []).length > 1);
    return {
      ts: ts,
      compound: compound,
      kind: kind,
      ref: ref,
      objectWithProperties: self.type === "object" && self.properties != null,
      fields: fields,
      fieldRefs: fieldRefs,
      allOfMembers: allOfMembers,
      refs: refs,
    };
  }

  /**
   * The declaration of the Schema as the component of its name: an interface with fields (`interface`, `extends` and `fields`) or a
   * type alias (`ts`), and the components it references in the order the declaration writes them (`refs`).
   *
   * - allOf: the members that are objects with properties (and not references) give the fields, a field of several members being
   *   required when one member requires it and having the intersection of their types; the other members are the bases
   *   (`extends`, or the intersection when no member gives a field; `unknown` when there is no member).
   * - An object with properties is an interface of its properties; an array with `items` is the type of its items followed by `[]`;
   *   an enum is its literals; another Schema is its type.
   */
  @behavior static declaration(
    self: Self,
    properties: TsSchemaNode$expr$name[],
    items: TsSchemaNode$expr[],
    values: TsSchemaNode$expr[],
    oneOf: TsSchemaNode$expr$name[],
    anyOf: TsSchemaNode$expr$name[],
    allOf: TsSchemaNode$expr$name[],
  ): {
    name: string;
    interface: boolean;
    extends: string;
    fields: { key: string; optional: boolean; ts: string; refs: string[] }[];
    ts: string;
    refs: string[];
  } {
    const expr = this.expr(self, properties, items, values, oneOf, anyOf, allOf);
    const merged: { key: string; optional: boolean; ts: string; refs: string[] }[] = expr.allOfMembers
      .filter((s) => s.kind !== "ref" && s.objectWithProperties)
      .map((s) => s.fields)
      .flat();
    const groups: { key: string; optional: boolean; single: boolean; ts: string; intersection: string }[] = merged
      .reduce((keys: string[], f) => (keys.includes(f.key) ? keys : [...keys, f.key]), [])
      .map((k) => ({
        key: k,
        types: merged.filter((f) => f.key === k).reduce((types: string[], f) => (types.includes(f.ts) ? types : [...types, f.ts]), []),
        optional: !merged.some((f) => f.key === k && !f.optional),
      }))
      .map((g) => ({
        key: g.key,
        optional: g.optional,
        single: g.types.length === 1,
        ts: g.types.join(""),
        intersection: g.types.map((t) => "(" + t + ")").join(" & "),
      }));
    const noRefs: string[] = [];
    const mergedFields: { key: string; optional: boolean; ts: string; refs: string[] }[] = groups.map((g) => ({
      key: g.key,
      optional: g.optional,
      ts: g.single ? g.ts : g.intersection,
      refs: noRefs,
    }));
    const bases: string[] = expr.allOfMembers.filter((s) => s.kind === "ref" || !s.objectWithProperties).map((s) => s.ts);
    const allOfRefs: string[] = expr.allOfMembers.map((s) => (s.kind !== "ref" && s.objectWithProperties ? s.fieldRefs : s.refs)).flat();
    const itemsTs: string = items.map((x) => x.expr.ts).join("");
    const itemRefs: string[] = items.map((x) => x.expr.refs).flat();
    const literals: string = this.literals(self);
    const name: string = this.name(self);
    const noFields: { key: string; optional: boolean; ts: string; refs: string[] }[] = [];
    return self.allOf != null
      ? mergedFields.length > 0
        ? { name: name, interface: true, extends: bases.length > 0 ? " extends " + bases.join(", ") : "", fields: mergedFields, ts: "", refs: allOfRefs }
        : { name: name, interface: false, extends: "", fields: noFields, ts: bases.length > 0 ? bases.join(" & ") : "unknown", refs: allOfRefs }
      : expr.objectWithProperties
        ? { name: name, interface: true, extends: "", fields: expr.fields, ts: "", refs: expr.fieldRefs }
        : self.type === "array" && self.items != null
          ? { name: name, interface: false, extends: "", fields: noFields, ts: (items.length === 0 ? "unknown" : itemsTs) + "[]", refs: itemRefs }
          : self.enum != null
            ? { name: name, interface: false, extends: "", fields: noFields, ts: literals, refs: noRefs }
            : { name: name, interface: false, extends: "", fields: noFields, ts: expr.ts, refs: expr.refs };
  }
}

/** The field of an argument: a variadic argument is `string[]`; another is the type of its Schema (`unknown` without one). */
export class TsArgument {
  @behavior static field(self: Self, schema: TsSchemaNode$expr[]): { optional: boolean; ts: string; refs: string[] } {
    const variadic: boolean = self.variadic === true;
    const type: string = schema.map((s) => s.expr.ts).join("");
    const refs: string[] = schema.map((s) => s.expr.refs).flat();
    const noRefs: string[] = [];
    return {
      optional: self.required !== true,
      ts: variadic ? "string[]" : schema.length === 0 ? "unknown" : type,
      refs: variadic ? noRefs : refs,
    };
  }
}

/**
 * The field of an option: the type of its Schema (`unknown` without one). An option that takes many values (repeatable, and whose
 * Schema is not of the type boolean) has an array: its type when it is an array, else an array of it.
 */
export class TsOption {
  @behavior static field(self: Self, schema: TsSchemaNode$expr[]): { optional: boolean; ts: string; refs: string[] } {
    const joined: string = schema.map((s) => s.expr.ts).join("");
    const type: string = schema.length === 0 ? "unknown" : joined;
    const many: boolean = (self.schema?.type ?? "") !== "boolean" && self.repeatable === true;
    const array: boolean = schema.some((s) => s.expr.kind === "array");
    const compound: boolean = schema.some((s) => s.expr.compound);
    return {
      optional: self.required !== true,
      ts: !many || array ? type : compound ? "(" + type + ")[]" : type + "[]",
      refs: schema.map((s) => s.expr.refs).flat(),
    };
  }
}

/** The variant of the result of a command for an exit: its code, and each output it declares with the type of its Schema (`unknown` without one). */
export class TsExit {
  @behavior static variant(
    self: Self,
    stdout: TsSchemaNode$expr[],
    stderr: TsSchemaNode$expr[],
  ): {
    code: Int;
    stdout: { optional: boolean; ts: string; refs: string[] } | null;
    stderr: { optional: boolean; ts: string; refs: string[] } | null;
  } {
    const stdoutTs: string = stdout.map((s) => s.expr.ts).join("");
    const stderrTs: string = stderr.map((s) => s.expr.ts).join("");
    const stdoutRefs: string[] = stdout.map((s) => s.expr.refs).flat();
    const stderrRefs: string[] = stderr.map((s) => s.expr.refs).flat();
    return {
      code: self.exit_code,
      stdout:
        self.stdout == null
          ? null
          : { optional: self.stdout.required === false, ts: stdout.length === 0 ? "unknown" : stdoutTs, refs: stdoutRefs },
      stderr:
        self.stderr == null
          ? null
          : { optional: self.stderr.required === false, ts: stderr.length === 0 ? "unknown" : stderrTs, refs: stderrRefs },
    };
  }
}

/** The types of a command: the fields of its arguments and of its options, and the variants of its exits, in the order the document writes them. */
export class TsCommand {
  @behavior static declaration(
    self: Self,
    args: TsArgument$field[],
    options: TsOption$field[],
    exits: TsExit$variant[],
  ): {
    arguments: { optional: boolean; ts: string; refs: string[] }[];
    options: { optional: boolean; ts: string; refs: string[] }[];
    exits: {
      code: Int;
      stdout: { optional: boolean; ts: string; refs: string[] } | null;
      stderr: { optional: boolean; ts: string; refs: string[] } | null;
    }[];
  } {
    return { arguments: args.map((a) => a.field), options: options.map((o) => o.field), exits: exits.map((e) => e.variant) };
  }
}

/** The declarations of the commands and of the components of a document, in the order the document writes them. */
export class TsTypes {
  @behavior static declarations(
    self: Self,
    commands: TsCommand$declaration[],
    components: TsSchemaNode$declaration[],
  ): {
    commands: {
      arguments: { optional: boolean; ts: string; refs: string[] }[];
      options: { optional: boolean; ts: string; refs: string[] }[];
      exits: {
        code: Int;
        stdout: { optional: boolean; ts: string; refs: string[] } | null;
        stderr: { optional: boolean; ts: string; refs: string[] } | null;
      }[];
    }[];
    components: {
      name: string;
      interface: boolean;
      extends: string;
      fields: { key: string; optional: boolean; ts: string; refs: string[] }[];
      ts: string;
      refs: string[];
    }[];
  } {
    return { commands: commands.map((c) => c.declaration), components: components.map((c) => c.declaration) };
  }
}
