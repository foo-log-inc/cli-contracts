import type { NormalizedContext } from "../generated/contract-types.js";
import { buildRuntimeSpec, handlerOptionsName, uniqueCommands, type RuntimeSpec, type SpecCommand } from "./runtime-spec.js";
import { toCamelCase, toPascalCase } from "./typescript.js";
import { buildTypeModel, type Decl, type Field, type TypeExpr, type TypeModel } from "./type-model.js";
import type { Entry, ExtractSpec, NodeSpec, PatternSpec } from "../bc/cli-program.js";
import type { PolicyDefinition } from "../policy-leaf.js";

// The Rust program of a contract: the command tree, handler trait and
// dispatch for the runtime crate cli_contracts_runtime, which parses an
// invocation by commander's rules. Everything here is rendered from the
// runtime spec (runtime-spec.ts); nothing is decided here. Items whose layout
// depends on the contract's data carry #[rustfmt::skip].

export interface RustGeneratorOptions {
  contractYaml?: string;
}

const RUST_KEYWORDS = new Set([
  "as", "break", "const", "continue", "crate", "else", "enum", "extern", "false", "fn", "for",
  "if", "impl", "in", "let", "loop", "match", "mod", "move", "mut", "pub", "ref", "return",
  "self", "Self", "static", "struct", "super", "trait", "true", "type", "unsafe", "use", "where",
  "while", "async", "await", "dyn", "abstract", "become", "box", "do", "final", "macro",
  "override", "priv", "typeof", "unsized", "virtual", "yield", "try", "gen",
]);
/** Keywords a raw identifier cannot spell. */
const NOT_RAW = new Set(["crate", "self", "Self", "super"]);

const RUST_IDENTIFIER = /^[\p{XID_Start}_][\p{XID_Continue}]*$/u;

function rustIdentifier(name: string, contractName: string): string {
  if (!RUST_IDENTIFIER.test(name) || name === "_") {
    throw new Error(
      `Cannot generate Rust: ${JSON.stringify(contractName)} is not a Rust identifier (as ${JSON.stringify(name)})`,
    );
  }
  if (NOT_RAW.has(name)) return `${name}_`;
  return RUST_KEYWORDS.has(name) ? `r#${name}` : name;
}

/** The snake_case Rust name of a contract id, key or argument name. */
export function rustSnake(name: string): string {
  const camel = toCamelCase(name);
  return rustIdentifier(camel.replace(/\p{Lu}/gu, (c) => `_${c.toLowerCase()}`), name);
}

/** The Rust type name of a contract id. */
export function rustType(name: string): string {
  return rustIdentifier(toPascalCase(name), name);
}

/** A Rust string literal. */
export function rustString(s: string): string {
  let out = '"';
  for (const ch of s) {
    const code = ch.codePointAt(0)!;
    if (ch === '"') out += '\\"';
    else if (ch === "\\") out += "\\\\";
    else if (ch === "\n") out += "\\n";
    else if (ch === "\r") out += "\\r";
    else if (ch === "\t") out += "\\t";
    else if (code < 0x20 || code === 0x7f) out += `\\u{${code.toString(16)}}`;
    else out += ch;
  }
  return out + '"';
}


// The Rust literals of the typed values the CliProgram behaviors take
// (src/behaviors/cli-program.ts), in the types `bc generate` emits into the
// runtime crate's cli_program module. A field left out is the type's default
// (an empty list, an absent value).

const CLI_PROGRAM = "rt::cli_program";

const rsString = (s: string): string => `${rustString(s)}.to_string()`;
const rsStrings = (items: string[]): string => `vec![${items.map(rsString).join(", ")}]`;
/** An optional string, bool or list field: written only when it has a value. */
const rsSome = (v: string | boolean | string[] | null): string | null =>
  v === null ? null : `Some(${typeof v === "string" ? rsString(v) : Array.isArray(v) ? rsStrings(v) : String(v)})`;

/** A struct literal; an entry whose expression is null is left to the default. */
function rsStruct(type: string, entries: Array<[string, string | null]>): string {
  const given = entries.filter((e): e is [string, string] => e[1] !== null);
  const rest = given.length < entries.length ? ", ..Default::default()" : "";
  return `${CLI_PROGRAM}::${type} { ${given.map(([k, v]) => `${k}: ${v}`).join(", ")}${rest} }`;
}

const rsVec = (items: string[]): string => `vec![${items.join(", ")}]`;

function rsRead(r: PolicyDefinition["effects"]["reads"][number]): string {
  return rsStruct("ReadEffect", [
    ["description", rsSome(r.description)],
    ["kind", rsString(r.kind)],
    ["option", rsSome(r.option)],
    ["path", rsSome(r.path)],
    ["source", rsString(r.source)],
    ["target", rsSome(r.target)],
  ]);
}

function rsWrite(w: PolicyDefinition["effects"]["writes"][number]): string {
  return rsStruct("WriteEffect", [
    ["description", rsSome(w.description)],
    ["destructive", rsSome(w.destructive)],
    ["idempotencyKey", rsSome(w.idempotencyKey)],
    ["idempotent", rsSome(w.idempotent)],
    ["idempotentNote", rsSome(w.idempotentNote)],
    ["kind", rsString(w.kind)],
    ["mode", rsSome(w.mode)],
    ["option", rsSome(w.option)],
    ["overwrite", rsSome(w.overwrite)],
    ["path", rsSome(w.path)],
    ["source", rsString(w.source)],
    ["target", rsSome(w.target)],
  ]);
}

function rsNetwork(n: PolicyDefinition["effects"]["networkEffects"][number]): string {
  return rsStruct("NetworkEffect", [
    ["description", rsSome(n.description)],
    ["domains", rsSome(n.domains)],
    ["idempotencyKey", rsSome(n.idempotencyKey)],
    ["idempotent", rsSome(n.idempotent)],
    ["idempotentNote", rsSome(n.idempotentNote)],
    ["source", rsString(n.source)],
  ]);
}

function rsEffects(e: PolicyDefinition["effects"]): string {
  return rsStruct("EffectsDef", [
    ["confirmation", String(e.confirmation)],
    ["executionMode", rsSome(e.executionMode)],
    ["network", String(e.network)],
    ["networkEffects", rsVec(e.networkEffects.map(rsNetwork))],
    ["reads", rsVec(e.reads.map(rsRead))],
    ["riskLevel", rsString(e.riskLevel)],
    ["riskRank", String(e.riskRank)],
    ["writes", rsVec(e.writes.map(rsWrite))],
  ]);
}

function rsOptionDef(o: PolicyDefinition["options"][number]): string {
  return rsStruct("OptionDef", [
    ["effects", rsEffects(o.effects)],
    ["fileReads", rsVec(o.fileReads.map(rsRead))],
    ["fileWrites", rsVec(o.fileWrites.map(rsWrite))],
    ["isBoolean", String(o.isBoolean)],
    ["key", rsString(o.key)],
    ["name", rsString(o.name)],
    ["repeatable", String(o.repeatable)],
  ]);
}

function rsPolicyDef(def: PolicyDefinition): string {
  return rsStruct("PolicyDef", [
    ["effects", rsEffects(def.effects)],
    ["options", rsVec(def.options.map(rsOptionDef))],
    ["secrets", rsStrings(def.secrets)],
  ]);
}

function rsExtractSpec(x: ExtractSpec): string {
  const sets = x.sets.map((set) =>
    rsStruct("ExtractSet", [
      ["after", rsStrings(set.after)],
      ["before", rsStrings(set.before)],
      ["commands", rsVec(set.commands.map((c) => rsStruct("ExtractCommand", [["id", rsString(c.id)], ["text", rsString(c.text)]])))],
      ["id", rsString(set.id)],
      ["key", rsString(set.key)],
    ]),
  );
  return rsStruct("ExtractSpec", [
    ["filterHead", rsString(x.filterHead)],
    ["filterTail", rsString(x.filterTail)],
    ["jsonWithMeta", rsString(x.jsonWithMeta)],
    ["jsonWithoutMeta", rsString(x.jsonWithoutMeta)],
    ["sets", rsVec(sets)],
    ["yamlWithMeta", rsString(x.yamlWithMeta)],
    ["yamlWithoutMeta", rsString(x.yamlWithoutMeta)],
  ]);
}

function rsEntry(e: Entry): string {
  return rsStruct("Entry", [
    ["bool", String(e.bool)],
    ["key", rsString(e.key)],
    ["kind", rsString(e.kind)],
    ["strings", rsStrings(e.strings)],
    ["text", rsString(e.text)],
  ]);
}

const rsInts = (items: bigint[]): string => `vec![${items.join(", ")}]`;

function rsPatternSpec(p: PatternSpec): string {
  const states = p.states.map((s) =>
    rsStruct("PatternState", [
      ["negate", String(s.negate)],
      ["next", rsInts(s.next)],
      ["nextAtEnd", rsInts(s.nextAtEnd)],
      ["ranges", rsVec(s.ranges.map((r) => rsStruct("CharRange", [["hi", rsString(r.hi)], ["lo", rsString(r.lo)]])))],
    ]),
  );
  return rsStruct("PatternSpec", [
    ["accept", String(p.accept)],
    ["first", rsInts(p.first)],
    ["firstEmpty", rsInts(p.firstEmpty)],
    ["later", rsInts(p.later)],
    ["laterAtEnd", rsInts(p.laterAtEnd)],
    ["source", rsString(p.source)],
    ["states", rsVec(states)],
  ]);
}

function rsOptionSpec(o: NodeSpec["options"][number]): string {
  return rsStruct("OptionSpec", [
    ["choices", rsStrings(o.choices)],
    ["exclusiveMaximum", rsString(o.exclusiveMaximum)],
    ["exclusiveMinimum", rsString(o.exclusiveMinimum)],
    ["flags", rsString(o.flags)],
    ["hasChoices", String(o.hasChoices)],
    ["integer", String(o.integer)],
    ["key", rsString(o.key)],
    ["kind", rsString(o.kind)],
    ["long", rsString(o.long)],
    ["mandatory", String(o.mandatory)],
    ["maximum", rsString(o.maximum)],
    ["minimum", rsString(o.minimum)],
    ["mustExist", String(o.mustExist)],
    ["number", String(o.number)],
    ["patterns", rsVec(o.patterns.map(rsPatternSpec))],
    ["repeatable", String(o.repeatable)],
    ["short", rsString(o.short)],
    ["version", String(o.version)],
  ]);
}

function rsArgumentSpec(a: NodeSpec["arguments"][number]): string {
  return rsStruct("ArgumentSpec", [
    ["choices", rsStrings(a.choices)],
    ["exclusiveMaximum", rsString(a.exclusiveMaximum)],
    ["exclusiveMinimum", rsString(a.exclusiveMinimum)],
    ["hasChoices", String(a.hasChoices)],
    ["integer", String(a.integer)],
    ["maximum", rsString(a.maximum)],
    ["minimum", rsString(a.minimum)],
    ["mustExist", String(a.mustExist)],
    ["name", rsString(a.name)],
    ["number", String(a.number)],
    ["patterns", rsVec(a.patterns.map(rsPatternSpec))],
    ["required", String(a.required)],
    ["variadic", String(a.variadic)],
  ]);
}

function rsConstraintSpec(c: NodeSpec["constraints"][number]): string {
  const members = c.members.map((m) =>
    rsStruct("ConstraintMember", [
      ["argument", String(m.argument)],
      ["flags", rsString(m.flags)],
      ["key", rsString(m.key)],
      ["name", rsString(m.name)],
    ]),
  );
  return rsStruct("ConstraintSpec", [["kind", rsString(c.kind)], ["members", rsVec(members)]]);
}

function rsNodeSpec(n: NodeSpec): string {
  return rsStruct("NodeSpec", [
    ["action", rsString(n.action)],
    ["arguments", rsVec(n.arguments.map(rsArgumentSpec))],
    ["children", rsVec(n.children.map((c) => rsStruct("ChildSpec", [["name", rsString(c.name)], ["path", rsString(c.path)]])))],
    ["commandId", rsString(n.commandId)],
    ["commandSuggestions", rsStrings(n.commandSuggestions)],
    ["constraints", rsVec(n.constraints.map(rsConstraintSpec))],
    ["defaultCommand", rsString(n.defaultCommand)],
    ["digitShortOption", String(n.digitShortOption)],
    ["help", rsString(n.help)],
    ["helpCommand", rsString(n.helpCommand)],
    ["helpLong", rsString(n.helpLong)],
    ["helpShort", rsString(n.helpShort)],
    ["initial", rsVec(n.initial.map(rsEntry))],
    ["introspect", String(n.introspect)],
    ["llm", String(n.llm)],
    ["name", rsString(n.name)],
    ["optionSuggestions", rsStrings(n.optionSuggestions)],
    ["options", rsVec(n.options.map(rsOptionSpec))],
    ["path", rsString(n.path)],
  ]);
}

function rustStrings(items: string[]): string {
  return `vec![${items.map(rustString).join(", ")}]`;
}

// The generated items are used as the program needs them; those it does not
// are not an error in the consumer's build.
const HEADER = "// Code generated by cli-contracts. DO NOT EDIT.\n\n#![allow(dead_code)]\n";

function handlerOptionsType(cmd: SpecCommand): string {
  return handlerOptionsName(rustType(cmd.id));
}

function handlerOptionField(type: SpecCommand["options"][number]["type"]): string {
  return type === "boolean" ? "Option<bool>" : type === "strings" ? "Option<Vec<String>>" : "Option<String>";
}

export function rustHandlerSignature(cmd: SpecCommand, optionsPath = ""): string {
  const params = ["&mut self"];
  for (const arg of cmd.arguments) {
    const type = arg.variadic ? "Vec<String>" : arg.required ? "String" : "Option<String>";
    params.push(`${rustSnake(arg.name)}: ${type}`);
  }
  params.push(`options: ${optionsPath}${handlerOptionsType(cmd)}`, "parent_opts: &rt::Object");
  return `fn ${rustSnake(cmd.id)}(${params.join(", ")}) -> ${cmd.llm ? "(i32, Option<String>)" : "i32"}`;
}

function renderDispatchArm(cmd: SpecCommand): string {
  const args = cmd.arguments.map((arg, i) =>
    arg.variadic ? `inv.args[${i}].values()` : arg.required ? `inv.args[${i}].value()` : `inv.args[${i}].optional()`,
  );
  const fields = cmd.options.map((opt) => {
    const accessor = opt.type === "boolean" ? "boolean" : opt.type === "strings" ? "strings" : "string";
    return `${rustSnake(opt.key)}: inv.opts.${accessor}(${rustString(opt.key)})`;
  });
  args.push(`${handlerOptionsType(cmd)} { ${fields.join(", ")} }`, "&inv.globals");
  const call = `h.${rustSnake(cmd.id)}(${args.join(", ")})`;
  return cmd.llm
    ? `        ${rustString(cmd.id)} => {\n            let (exit_code, prompt) = ${call};\n            rt::Outcome { exit_code, prompt }\n        }`
    : `        ${rustString(cmd.id)} => rt::Outcome { exit_code: ${call}, prompt: None },`;
}

function generateProgram(spec: RuntimeSpec): string {
  const commands = uniqueCommands(spec);
  const lines: string[] = [HEADER, "use cli_contracts_runtime as rt;", ""];

  for (const cmd of commands) {
    lines.push(`/// The options the program passes to the \`${cmd.id}\` handler, as given.`);
    lines.push("#[rustfmt::skip]");
    lines.push("#[derive(Debug, Clone, Default, PartialEq)]");
    lines.push(`pub struct ${handlerOptionsType(cmd)} {`);
    for (const opt of cmd.options) lines.push(`    pub ${rustSnake(opt.key)}: ${handlerOptionField(opt.type)},`);
    lines.push("}", "");
  }

  lines.push("/// Runs the contract's commands. A handler returns the exit code; a command");
  lines.push("/// that takes `--adapter` also returns the prompt it built, which the program");
  lines.push("/// writes with `--show-prompt`.");
  lines.push("#[rustfmt::skip]");
  lines.push("#[allow(clippy::too_many_arguments)]");
  lines.push("pub trait CommandHandlers {");
  for (const cmd of commands) lines.push(`    ${rustHandlerSignature(cmd)};`);
  lines.push("}", "");

  lines.push("/// The program: its command tree, run with the handlers.");
  lines.push("pub struct Program<H: CommandHandlers> {");
  lines.push("    program: rt::Program,");
  lines.push("    handlers: H,");
  lines.push("}", "");
  lines.push("#[rustfmt::skip]");
  lines.push("impl<H: CommandHandlers> Program<H> {");
  lines.push("    /// Creates the program. `version` is what `--version` writes.");
  lines.push("    pub fn new(handlers: H, version: &str, options: rt::ProgramOptions) -> Self {");
  lines.push("        let program = rt::Program {");
  lines.push("            nodes: nodes(),");
  lines.push(`            levels: vec![${spec.levels.join(", ")}],`);
  lines.push("            version: version.to_string(),");
  lines.push("            options,");
  lines.push(
    spec.policyDefinitions
      ? "            policy: super::policy::command_definitions().into_iter().map(|(id, def)| (id.to_string(), def)).collect(),"
      : "            policy: Default::default(),",
  );
  lines.push(`            extract: ${spec.extract ? "Some(extract_spec())" : "None"},`);
  lines.push("        };");
  lines.push("        Self { program, handlers }");
  lines.push("    }", "");
  lines.push("    /// Parses an invocation, runs what it names and returns the exit code.");
  lines.push("    pub fn run(&mut self, argv: &[String], stdout: &mut dyn std::io::Write, stderr: &mut dyn std::io::Write) -> i32 {");
  lines.push("        let handlers = &mut self.handlers;");
  lines.push("        self.program.run(argv, stdout, stderr, &mut |id: &str, inv: &rt::Invocation| dispatch(handlers, id, inv))");
  lines.push("    }", "");
  lines.push("    /// Runs the program with the process's arguments and exits with its exit code.");
  lines.push("    pub fn main(mut self) -> ! {");
  lines.push("        let argv: Vec<String> = std::env::args_os().skip(1).map(|a| a.to_string_lossy().into_owned()).collect();");
  lines.push("        let code = self.run(&argv, &mut std::io::stdout(), &mut std::io::stderr());");
  lines.push("        std::process::exit(code)");
  lines.push("    }", "");
  lines.push("    pub fn handlers(&self) -> &H {");
  lines.push("        &self.handlers");
  lines.push("    }", "");
  lines.push("    pub fn handlers_mut(&mut self) -> &mut H {");
  lines.push("        &mut self.handlers");
  lines.push("    }");
  lines.push("}", "");

  lines.push("#[rustfmt::skip]");
  lines.push("fn dispatch<H: CommandHandlers>(h: &mut H, id: &str, inv: &rt::Invocation) -> rt::Outcome {");
  lines.push("    match id {");
  for (const cmd of commands) lines.push(renderDispatchArm(cmd));
  lines.push('        _ => unreachable!("the tree names only the contract\'s commands"),');
  lines.push("    }", "}", "");

  lines.push("#[rustfmt::skip]");
  lines.push(`fn nodes() -> Vec<${CLI_PROGRAM}::NodeSpec> {`);
  lines.push(`    ${rsVec(spec.nodes.map(rsNodeSpec))}`);
  lines.push("}", "");

  if (spec.extract) {
    lines.push("#[rustfmt::skip]");
    lines.push(`fn extract_spec() -> ${CLI_PROGRAM}::ExtractSpec {`);
    lines.push(`    ${rsExtractSpec(spec.extract)}`);
    lines.push("}", "");
  }
  return lines.join("\n");
}

function generatePolicy(spec: RuntimeSpec): string {
  const lines = [HEADER, "use cli_contracts_runtime as rt;", ""];
  lines.push("/// By command id, the part of each command's contract its policy is derived from.");
  lines.push("#[rustfmt::skip]");
  lines.push(`pub fn command_definitions() -> Vec<(&'static str, ${CLI_PROGRAM}::PolicyDef)> {`);
  lines.push("    vec![");
  for (const [id, def] of spec.policyDefinitions!) lines.push(`        (${rustString(id)}, ${rsPolicyDef(def)}),`);
  lines.push("    ]", "}", "");
  lines.push("/// Derives a command's policy from its option values, keyed as the program");
  lines.push("/// keys them (`dry-run` -> `dryRun`).");
  lines.push("#[rustfmt::skip]");
  lines.push("pub fn derive_command_policy(command_id: &str, option_values: &rt::Object) -> Result<rt::Value, String> {");
  lines.push("    let definition = command_definitions()");
  lines.push("        .into_iter()");
  lines.push("        .rev()");
  lines.push("        .find(|(id, _)| *id == command_id)");
  lines.push('        .ok_or_else(|| format!("Unknown command: {command_id}"))?');
  lines.push("        .1;");
  lines.push("    Ok(rt::introspect(command_id, &definition, option_values))");
  lines.push("}", "");
  return lines.join("\n");
}

function generateContract(spec: RuntimeSpec): string {
  return [
    HEADER,
    "/// The contract the program was generated from.",
    "#[rustfmt::skip]",
    `pub const CONTRACT_YAML: &str = ${rustString(spec.contract!.yaml)};`,
    "",
    "/// The contract as JSON.",
    "#[rustfmt::skip]",
    `pub const CONTRACT_JSON: &str = ${rustString(spec.contract!.json)};`,
    "",
  ].join("\n");
}

export function generateRust(ctx: NormalizedContext, options: RustGeneratorOptions = {}): Record<string, string> {
  const spec = buildRuntimeSpec(ctx, options.contractYaml);
  const model = buildTypeModel(ctx);
  const output: Record<string, string> = {
    "program.rs": generateProgram(spec),
    "types.rs": generateRustTypes(model),
    "commands.rs": generateRustCommands(model),
    "schemas.rs": generateRustSchemas(model),
  };
  const modules = ["program", "types", "commands", "schemas"];
  if (spec.policyDefinitions) {
    output["policy.rs"] = generatePolicy(spec);
    modules.push("policy");
  }
  if (spec.contract) {
    output["contract.rs"] = generateContract(spec);
    modules.push("contract");
  }
  modules.sort();
  output["mod.rs"] = [HEADER, ...modules.map((m) => `pub mod ${m};`), "", "#[allow(unused_imports)]", "pub use program::*;", ""].join("\n");
  return output;
}

// ─── types.rs, commands.rs, schemas.rs ──────────────────────────────

type Decls = Map<string, Decl>;

/** The Rust type of a type expression. */
function rustTypeOf(type: TypeExpr, decls: Decls): string {
  switch (type.kind) {
    case "string":
      return "String";
    case "integer":
      return "i64";
    case "number":
      return "f64";
    case "boolean":
      return "bool";
    case "ref":
      return rustType(type.name);
    case "literals":
      return type.values.every((v) => typeof v === "string") ? "String" : "rt::Value";
    case "array":
      return `Vec<${rustTypeOf(type.items, decls)}>`;
    default:
      return "rt::Value";
  }
}

/** A field's Rust type: an optional field is an Option, of a Box for a record (which may refer to itself). */
function rustFieldType(type: TypeExpr, optional: boolean, decls: Decls): string {
  const t = rustTypeOf(type, decls);
  if (!optional) return t;
  return type.kind === "ref" && decls.get(type.name)?.kind === "record" ? `Option<Box<${t}>>` : `Option<${t}>`;
}

/** An enum value's variant name. */
function rustVariants(values: string[]): string[] {
  const used = new Set<string>();
  return values.map((v, i) => {
    let name: string;
    try {
      name = rustType(v);
      if (name.startsWith("r#")) throw new Error("keyword");
    } catch {
      name = `V${i + 1}`;
    }
    while (used.has(name)) name = `${name}_`;
    used.add(name);
    return name;
  });
}

function rustStructFields(fields: Field[], decls: Decls, indent = "    "): string[] {
  return fields.map((f) => `${indent}pub ${rustSnake(f.name)}: ${rustFieldType(f.type, f.optional, decls)},`);
}

function generateRustTypes(model: TypeModel): string {
  const decls: Decls = new Map(model.decls.map((d) => [d.name, d]));
  const lines: string[] = [HEADER.replace(/\n$/, ""), "#![allow(clippy::enum_variant_names, clippy::large_enum_variant)]", "", "#[allow(unused_imports)]", "use cli_contracts_runtime as rt;", ""];
  for (const decl of model.decls) {
    const name = rustType(decl.name);
    lines.push("#[rustfmt::skip]");
    if (decl.kind === "record") {
      lines.push("#[derive(Debug, Clone, PartialEq)]", `pub struct ${name} {`, ...rustStructFields(decl.fields, decls), "}", "");
    } else if (decl.kind === "enum") {
      const variants = rustVariants(decl.values);
      lines.push("#[derive(Debug, Clone, Copy, PartialEq, Eq)]", `pub enum ${name} {`, ...variants.map((v) => `    ${v},`), "}", "");
      lines.push("#[rustfmt::skip]", `impl ${name} {`, "    pub fn as_str(&self) -> &'static str {", "        match self {");
      decl.values.forEach((v, i) => lines.push(`            ${name}::${variants[i]} => ${rustString(v)},`));
      lines.push("        }", "    }", "}", "");
    } else {
      lines.push(`pub type ${name} = ${rustTypeOf(decl.type, decls)};`, "");
    }
  }
  for (const cmd of model.commands) {
    const prefix = rustType(cmd.id);
    if (cmd.arguments.length > 0) {
      lines.push(`/// The arguments of \`${cmd.id}\`.`, "#[rustfmt::skip]", "#[derive(Debug, Clone, PartialEq)]", `pub struct ${prefix}Args {`);
      lines.push(...cmd.arguments.map((a) => `    pub ${rustSnake(a.name)}: ${rustFieldType(a.type, a.optional && !a.variadic, decls)},`));
      lines.push("}", "");
    }
    if (cmd.options.length > 0) {
      lines.push(`/// The options of \`${cmd.id}\`; \`None\` is not given.`, "#[rustfmt::skip]", "#[derive(Debug, Clone, Default, PartialEq)]", `pub struct ${prefix}Options {`);
      lines.push(...cmd.options.map((o) => `    pub ${rustSnake(o.name)}: ${rustFieldType(o.type, true, decls)},`));
      lines.push("}", "");
    }
    lines.push(`/// An exit code \`${cmd.id}\` declares.`, `pub type ${prefix}ExitCode = i32;`, "");
    lines.push(`/// The outcome of \`${cmd.id}\` for one of its exit codes.`, "#[rustfmt::skip]", "#[derive(Debug, Clone, PartialEq)]", `pub enum ${prefix}ExitResult {`);
    for (const exit of cmd.exits) {
      const fields: Field[] = [];
      if (exit.stdout) fields.push({ name: "stdout", optional: exit.stdout.optional, type: exit.stdout.type });
      if (exit.stderr) fields.push({ name: "stderr", optional: exit.stderr.optional, type: exit.stderr.type });
      lines.push(
        fields.length === 0
          ? `    Exit${exit.code},`
          : `    Exit${exit.code} { ${fields.map((f) => `${f.name}: ${rustFieldType(f.type, f.optional, decls)}`).join(", ")} },`,
      );
    }
    lines.push("}", "");
  }
  return lines.join("\n");
}

/** How a value of a type, given as a reference, is written as an argument. */
function rustArgString(type: TypeExpr, expr: string, decls: Decls): string {
  switch (type.kind) {
    case "string":
      return `${expr}.clone()`;
    case "integer":
    case "boolean":
      return `${expr}.to_string()`;
    case "number":
      return `rt::format_number(*${expr})`;
    case "literals":
      return type.values.every((v) => typeof v === "string") ? `${expr}.clone()` : `rt::arg_string(${expr})`;
    case "array":
      return `${expr}.iter().map(|v| ${rustArgString(type.items, "v", decls)}).collect::<Vec<String>>().join(",")`;
    case "ref": {
      const decl = decls.get(type.name);
      if (decl?.kind === "enum") return `${expr}.as_str().to_string()`;
      if (decl?.kind === "alias") return rustArgString(decl.type, expr, decls);
      return '"[object Object]".to_string()';
    }
    default:
      return `rt::arg_string(${expr})`;
  }
}

function generateRustCommands(model: TypeModel): string {
  const decls: Decls = new Map(model.decls.map((d) => [d.name, d]));
  const lines: string[] = [HEADER, "use cli_contracts_runtime as rt;", "", "#[allow(unused_imports)]", "use super::types::*;", ""];
  for (const cmd of model.commands) {
    const prefix = rustType(cmd.id);
    const params = ["executable: &str"];
    if (cmd.arguments.length > 0) params.push(`args: &${prefix}Args`);
    if (cmd.options.length > 0) params.push(`options: Option<&${prefix}Options>`);
    // The function of the command runs it with the default ExecOptions; the one that takes them is `<name>_with_exec`.
    const name = rustSnake(cmd.fullId);
    const forwarded = params.map((p) => p.slice(0, p.indexOf(":")));
    lines.push(`/// Runs \`${cmd.id}\` with the arguments and options given.`, "#[rustfmt::skip]");
    lines.push(`pub fn ${name}(${params.join(", ")}) -> rt::ExecResult {`);
    lines.push(`    ${name}_with_exec(${[...forwarded, "&rt::ExecOptions::default()"].join(", ")})`, "}", "");
    lines.push(`/// Runs \`${cmd.id}\` with the arguments and options given, as \`exec\` sets.`, "#[rustfmt::skip]");
    lines.push(`pub fn ${name}_with_exec(${[...params, "exec: &rt::ExecOptions"].join(", ")}) -> rt::ExecResult {`);
    lines.push(`    #[allow(unused_mut)]`, "    let mut positionals: Vec<String> = Vec::new();", `    #[allow(unused_mut)]`, "    let mut option_argv: Vec<String> = Vec::new();");
    for (const arg of cmd.arguments) {
      const field = `args.${rustSnake(arg.name)}`;
      if (arg.variadic) lines.push(`    positionals.extend(${field}.iter().cloned());`);
      else if (arg.optional) lines.push(`    if let Some(v) = &${field} {\n        positionals.push(${rustArgString(arg.type, "v", decls)});\n    }`);
      else lines.push(`    {\n        let v = &${field};\n        positionals.push(${rustArgString(arg.type, "v", decls)});\n    }`);
    }
    if (cmd.options.length > 0) {
      lines.push("    if let Some(options) = options {");
      for (const opt of cmd.options) {
        const field = `options.${rustSnake(opt.name)}`;
        if (opt.negated !== undefined) {
          lines.push(`        if let Some(v) = ${field} {\n            option_argv.push(if v { ${rustString(opt.long)} } else { ${rustString(opt.negated)} }.to_string());\n        }`);
        } else if (opt.boolean) {
          lines.push(`        if ${field} == Some(true) {\n            option_argv.push(${rustString(opt.long)}.to_string());\n        }`);
        } else if (opt.repeatable && opt.type.kind === "array") {
          lines.push(`        for v in ${field}.iter().flatten() {\n            option_argv.extend(rt::option_args(${rustString(opt.long)}, ${rustArgString(opt.type.items, "v", decls)}));\n        }`);
        } else {
          lines.push(`        if let Some(v) = &${field} {\n            option_argv.extend(rt::option_args(${rustString(opt.long)}, ${rustArgString(opt.type, "v", decls)}));\n        }`);
        }
      }
      lines.push("    }");
    }
    lines.push(`    rt::exec_with(executable, &rt::command_args(&[${cmd.path.map(rustString).join(", ")}], positionals, option_argv), exec)`, "}", "");
  }
  return lines.join("\n");
}

function generateRustSchemas(model: TypeModel): string {
  const lines: string[] = [HEADER];
  lines.push("/// The components' JSON Schemas as JSON, by name.", "#[rustfmt::skip]");
  lines.push(`pub const SCHEMAS: &[(&str, &str)] = &[${model.schemas.map(([n, s]) => `(${rustString(n)}, ${rustString(JSON.stringify(s))})`).join(", ")}];`, "");
  for (const cmd of model.commands) {
    lines.push(`/// The exit codes \`${cmd.id}\` declares.`);
    lines.push(`pub const ${rustSnake(cmd.id).replace(/^r#/, "").toUpperCase()}_EXIT_CODES: &[i32] = &[${cmd.exitCodes.join(", ")}];`, "");
  }
  return lines.join("\n");
}

/** A JSON value as a Rust expression of a field's type. */
export function rustLiteral(value: unknown, type: TypeExpr, optional: boolean, model: TypeModel, modulePath: string): string {
  const decls: Decls = new Map(model.decls.map((d) => [d.name, d]));
  const wrap = (expr: string): string => {
    if (!optional) return expr;
    return type.kind === "ref" && decls.get(type.name)?.kind === "record" ? `Some(Box::new(${expr}))` : `Some(${expr})`;
  };
  if (type.kind === "array" && Array.isArray(value)) {
    return wrap(`vec![${value.map((v) => rustLiteral(v, type.items, false, model, modulePath)).join(", ")}]`);
  }
  const t = rustTypeOf(type, decls);
  if (typeof value === "string" && t === "String") return wrap(`${rustString(value)}.to_string()`);
  if (typeof value === "number" && t === "i64") return wrap(`${value}i64`);
  if (typeof value === "number" && t === "f64") return wrap(Number.isInteger(value) ? `${value}.0` : `${value}f64`);
  if (typeof value === "boolean" && t === "bool") return wrap(String(value));
  if (type.kind === "ref" && decls.get(type.name)?.kind === "enum" && typeof value === "string") {
    const decl = decls.get(type.name) as { values: string[] };
    return wrap(`${modulePath}::${t}::${rustVariants(decl.values)[decl.values.indexOf(value)]}`);
  }
  if (typeof value === "string") return wrap(`rt::Value::from(${rustString(value)})`);
  throw new Error(`No Rust literal for ${JSON.stringify(value)}`);
}
