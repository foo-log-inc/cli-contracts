/**
 * The Behaviors of the Contracts foo.log.contracts.ts.* (contracts/ts-*.contract.yaml): the TypeScript types (types.ts) of a normalized
 * document, written in the vocabulary of behavior-contracts. The Contracts name each method with `sourceRef`; ssot-contracts takes the
 * source of the method from this file, so the file is not compiled on its own and declares no import.
 *
 * A JSON Schema is a tree of any depth: the Leaf TsTypeExpr (src/type-expr.ts) walks it by recursion and gives its TypeScript type, and
 * the Behaviors assemble the declarations of the commands and the components from its output.
 *
 * The names of the types and of the fields that are derived from the names of the document (the prefix of a command, the key of an
 * argument or an option) and the check that a referenced name is a TypeScript identifier are not written here: src/generators/typescript.ts
 * derives and checks them, in the order of the output of these operations.
 */
/**
 * The declaration of a component, from the parts of its Schema (the Leaf TsTypeExpr.componentParts):
 *
 * - allOf: the members that are objects with properties give the fields, a field of several members being required when one
 *   member requires it and having the intersection of their types; the other members are the bases (`extends`, or the
 *   intersection when no member gives a field; `unknown` when there is no member).
 * - An object with properties is an interface of its properties; an array with `items` is the type of its items followed by `[]`;
 *   an enum is its literals; another Schema is its type.
 *
 * The components the declaration references are in the order it writes them (`refs`).
 */
export class TsComponent {
  @behavior static declaration(self: Self): {
    name: string;
    interface: boolean;
    extends: string;
    fields: { key: string; optional: boolean; ts: string; refs: string[] }[];
    ts: string;
    refs: string[];
  } {
    const parts = TsTypeExpr.componentParts(self);
    const merged: { key: string; optional: boolean; ts: string; refs: string[] }[] = parts.allOf
      .filter((s) => s.kind === "fields")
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
    const bases: string[] = parts.allOf.filter((s) => s.kind !== "fields").map((s) => s.ts);
    const allOfRefs: string[] = parts.allOf.map((s) => s.refs).flat();
    const fieldRefs: string[] = parts.fields.map((f) => f.refs).flat();
    const noFields: { key: string; optional: boolean; ts: string; refs: string[] }[] = [];
    const name: string = self.$tsName;
    return parts.hasAllOf
      ? mergedFields.length > 0
        ? { name: name, interface: true, extends: bases.length > 0 ? " extends " + bases.join(", ") : "", fields: mergedFields, ts: "", refs: allOfRefs }
        : { name: name, interface: false, extends: "", fields: noFields, ts: bases.length > 0 ? bases.join(" & ") : "unknown", refs: allOfRefs }
      : parts.objectWithProperties
        ? { name: name, interface: true, extends: "", fields: parts.fields, ts: "", refs: fieldRefs }
        : parts.arrayWithItems
          ? { name: name, interface: false, extends: "", fields: noFields, ts: parts.items.ts + "[]", refs: parts.items.refs }
          : parts.hasEnum
            ? { name: name, interface: false, extends: "", fields: noFields, ts: parts.literals, refs: noRefs }
            : { name: name, interface: false, extends: "", fields: noFields, ts: parts.type.ts, refs: parts.type.refs };
  }
}

/** The field of an argument: a variadic argument is `string[]`; another is the type of its Schema (the Leaf TsTypeExpr.schemaTs). */
export class TsArgument {
  @behavior static field(self: Self): { optional: boolean; ts: string; refs: string[] } {
    const type = TsTypeExpr.schemaTs(self.schema ?? null);
    const variadic: boolean = self.variadic === true;
    const noRefs: string[] = [];
    return { optional: self.required !== true, ts: variadic ? "string[]" : type.ts, refs: variadic ? noRefs : type.refs };
  }
}

/** The field of an option: the type of its value (the Leaf TsTypeExpr.optionTs). */
export class TsOption {
  @behavior static field(self: Self): { optional: boolean; ts: string; refs: string[] } {
    const type = TsTypeExpr.optionTs(self);
    return { optional: self.required !== true, ts: type.ts, refs: type.refs };
  }
}

/** The variant of the result of a command for an exit: its code, and each output it declares with the type of its Schema (the Leaf TsTypeExpr.schemaTs). */
export class TsExit {
  @behavior static variant(self: Self): {
    code: Int;
    stdout: { optional: boolean; ts: string; refs: string[] } | null;
    stderr: { optional: boolean; ts: string; refs: string[] } | null;
  } {
    const stdout = TsTypeExpr.schemaTs(self.stdout?.schema ?? null);
    const stderr = TsTypeExpr.schemaTs(self.stderr?.schema ?? null);
    return {
      code: self.exit_code,
      stdout: self.stdout == null ? null : { optional: self.stdout.required === false, ts: stdout.ts, refs: stdout.refs },
      stderr: self.stderr == null ? null : { optional: self.stderr.required === false, ts: stderr.ts, refs: stderr.refs },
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
    components: TsComponent$declaration[],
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
