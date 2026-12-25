import type { NormalizedContext } from "../generated/contract-types.js";
import { CODE_GENERATED_MARK } from "../generation-mark.js";
import type { Entry, ExtractSpec, NodeSpec, PatternSpec } from "../bc/cli-program.js";
import type { PolicyDefinition } from "../policy-leaf.js";
import { buildRuntimeSpec, handlerOptionsName, uniqueCommands, type RuntimeSpec, type SpecCommand } from "./runtime-spec.js";
import { toPascalCase, toCamelCase } from "./typescript.js";
import { buildTypeModel, type Decl, type Field, type TypeExpr, type TypeModel } from "./type-model.js";

// The Go program of a contract: the command tree and handler interface for the
// runtime github.com/foo-log-inc/cli-contracts/go/cli_contracts_runtime, which
// parses an invocation by commander's rules. Everything here is rendered from
// the runtime spec (runtime-spec.ts); nothing is decided here.

export const GO_RUNTIME_IMPORT = "github.com/foo-log-inc/cli-contracts/go/cli_contracts_runtime";
/** The package `bc generate` emits the behaviors into. */
export const GO_CLIPROGRAM_IMPORT = `${GO_RUNTIME_IMPORT}/cliprogram`;

export interface GoGeneratorOptions {
  /** The Go package name of the generated files. */
  package: string;
  contractYaml?: string;
}

const GO_KEYWORDS = new Set([
  "break", "case", "chan", "const", "continue", "default", "defer", "else", "fallthrough",
  "for", "func", "go", "goto", "if", "import", "interface", "map", "package", "range",
  "return", "select", "struct", "switch", "type", "var",
]);

const GO_IDENTIFIER = /^[\p{L}_][\p{L}\p{Nd}_]*$/u;

/** A Go identifier for a contract name; a name that does not give one fails the generation. */
export function goIdentifier(name: string, contractName: string): string {
  if (GO_IDENTIFIER.test(name) && !GO_KEYWORDS.has(name)) return name;
  throw new Error(
    `Cannot generate Go: ${JSON.stringify(contractName)} is not a Go identifier (as ${JSON.stringify(name)})`,
  );
}

/** The exported Go name of a contract id or key. */
export function goExported(name: string): string {
  const pascal = toPascalCase(name);
  return goIdentifier(pascal.charAt(0).toUpperCase() + pascal.slice(1), name);
}

/** A Go parameter name for an argument. */
export function goParam(name: string): string {
  const camel = toCamelCase(name);
  return goIdentifier(GO_KEYWORDS.has(camel) ? `${camel}Arg` : camel, name);
}

/** A Go string literal. JSON's escapes are Go's. */
export function goString(s: string): string {
  return JSON.stringify(s);
}

function goStrings(items: string[]): string {
  return `[]string{${items.map(goString).join(", ")}}`;
}

const HEADER = `// ${CODE_GENERATED_MARK}\n`;

/** The type of the handler's options of a command. */
function handlerOptionsType(cmd: SpecCommand): string {
  return handlerOptionsName(goExported(cmd.id));
}

function handlerOptionField(type: SpecCommand["options"][number]["type"]): string {
  return type === "boolean" ? "*bool" : type === "strings" ? "[]string" : "*string";
}

function handlerSignature(cmd: SpecCommand): string {
  const params = cmd.arguments.map((arg) => {
    const type = arg.variadic ? "[]string" : arg.required ? "string" : "*string";
    return `${goParam(arg.name)} ${type}`;
  });
  params.push(`options ${handlerOptionsType(cmd)}`, "parentOpts *rt.Object");
  return `${goExported(cmd.id)}(${params.join(", ")}) ${cmd.llm ? "(int, *string)" : "int"}`;
}

function renderHandler(cmd: SpecCommand, indent: string): string {
  const args = cmd.arguments.map((arg, i) =>
    arg.variadic ? `inv.Args[${i}].Values` : arg.required ? `inv.Args[${i}].Value` : `inv.Args[${i}].Optional()`,
  );
  const fields = cmd.options.map((opt) => {
    const accessor = opt.type === "boolean" ? "Bool" : opt.type === "strings" ? "Strings" : "String";
    return `${goExported(opt.key)}: inv.Opts.${accessor}(${goString(opt.key)})`;
  });
  args.push(`${handlerOptionsType(cmd)}{${fields.join(", ")}}`, "inv.Globals");
  const call = `h.${goExported(cmd.id)}(${args.join(", ")})`;
  const i2 = indent + "\t";
  return cmd.llm
    ? `func(inv *rt.Invocation) rt.Outcome {\n${i2}code, prompt := ${call}\n${i2}return rt.Outcome{ExitCode: code, Prompt: prompt}\n${indent}}`
    : `func(inv *rt.Invocation) rt.Outcome {\n${i2}return rt.Outcome{ExitCode: ${call}}\n${indent}}`;
}

/** Struct fields (name, type and an optional tag), their columns aligned as gofmt aligns them. */
function goFields(fields: Array<[string, string] | [string, string, string]>): string[] {
  const nameWidth = Math.max(0, ...fields.map((f) => f[0].length));
  const typeWidth = Math.max(0, ...fields.map((f) => (f.length === 3 ? f[1].length : 0)));
  return fields.map((f) =>
    f.length === 3 ? `\t${f[0].padEnd(nameWidth)} ${f[1].padEnd(typeWidth)} ${f[2]}` : `\t${f[0].padEnd(nameWidth)} ${f[1]}`,
  );
}

// The Go literals of the typed values the CliProgram behaviors take
// (src/behaviors/cli-program.ts), in the types `bc generate` emits into the
// cliprogram package. Each literal is on one line, which gofmt leaves as it is.

const CLIPROGRAM = "cliprogram";

/** A nullable string or bool field: a pointer, made with the policyPtr helper of policy.go. */
function goOptional(v: string | boolean | null): string {
  return v === null ? "nil" : `policyPtr(${typeof v === "string" ? goString(v) : String(v)})`;
}

function goOptionalStrings(v: string[] | null): string {
  return v === null ? "nil" : `policyPtr(${goStrings(v)})`;
}

function goList(type: string, items: string[]): string {
  return `[]${CLIPROGRAM}.${type}{${items.join(", ")}}`;
}

function goRead(r: PolicyDefinition["effects"]["reads"][number]): string {
  return `{Description: ${goOptional(r.description)}, Kind: ${goString(r.kind)}, Option: ${goOptional(r.option)}, Path: ${goOptional(r.path)}, Source: ${goString(r.source)}, Target: ${goOptional(r.target)}}`;
}

function goWrite(w: PolicyDefinition["effects"]["writes"][number]): string {
  return `{Description: ${goOptional(w.description)}, Destructive: ${goOptional(w.destructive)}, IdempotencyKey: ${goOptional(w.idempotencyKey)}, Idempotent: ${goOptional(w.idempotent)}, IdempotentNote: ${goOptional(w.idempotentNote)}, Kind: ${goString(w.kind)}, Mode: ${goOptional(w.mode)}, Option: ${goOptional(w.option)}, Overwrite: ${goOptional(w.overwrite)}, Path: ${goOptional(w.path)}, Source: ${goString(w.source)}, Target: ${goOptional(w.target)}}`;
}

function goNetwork(n: PolicyDefinition["effects"]["networkEffects"][number]): string {
  return `{Description: ${goOptional(n.description)}, Domains: ${goOptionalStrings(n.domains)}, IdempotencyKey: ${goOptional(n.idempotencyKey)}, Idempotent: ${goOptional(n.idempotent)}, IdempotentNote: ${goOptional(n.idempotentNote)}, Source: ${goString(n.source)}}`;
}

function goEffects(e: PolicyDefinition["effects"]): string {
  return `${CLIPROGRAM}.EffectsDef{Confirmation: ${e.confirmation}, ExecutionMode: ${goOptional(e.executionMode)}, Network: ${e.network}, NetworkEffects: ${goList("NetworkEffect", e.networkEffects.map(goNetwork))}, Reads: ${goList("ReadEffect", e.reads.map(goRead))}, RiskLevel: ${goString(e.riskLevel)}, RiskRank: ${e.riskRank}, Writes: ${goList("WriteEffect", e.writes.map(goWrite))}}`;
}

function goOptionDef(o: PolicyDefinition["options"][number]): string {
  return `{Effects: ${goEffects(o.effects)}, FileReads: ${goList("ReadEffect", o.fileReads.map(goRead))}, FileWrites: ${goList("WriteEffect", o.fileWrites.map(goWrite))}, IsBoolean: ${o.isBoolean}, Key: ${goString(o.key)}, Name: ${goString(o.name)}, Repeatable: ${o.repeatable}}`;
}

function goPolicyDef(def: PolicyDefinition): string {
  return `${CLIPROGRAM}.PolicyDef{Effects: ${goEffects(def.effects)}, Options: ${goList("OptionDef", def.options.map(goOptionDef))}, Secrets: ${goStrings(def.secrets)}}`;
}

function goExtractSpec(x: ExtractSpec): string {
  const sets = x.sets.map(
    (set) =>
      `{After: ${goStrings(set.after)}, Before: ${goStrings(set.before)}, Commands: ${goList("ExtractCommand", set.commands.map((c) => `{Id: ${goString(c.id)}, Text: ${goString(c.text)}}`))}, Id: ${goString(set.id)}, Key: ${goString(set.key)}}`,
  );
  return `${CLIPROGRAM}.ExtractSpec{FilterHead: ${goString(x.filterHead)}, FilterTail: ${goString(x.filterTail)}, JsonWithMeta: ${goString(x.jsonWithMeta)}, JsonWithoutMeta: ${goString(x.jsonWithoutMeta)}, Sets: ${goList("ExtractSet", sets)}, YamlWithMeta: ${goString(x.yamlWithMeta)}, YamlWithoutMeta: ${goString(x.yamlWithoutMeta)}}`;
}

// 契約の検査と引数解析の登録列を各パッケージの生成型に合わせる。

function goEntry(e: Entry): string {
  return `{Bool: ${e.bool}, Key: ${goString(e.key)}, Kind: ${goString(e.kind)}, Strings: ${goStrings(e.strings)}, Text: ${goString(e.text)}}`;
}

function goInts(items: number[]): string {
  return `[]int64{${items.join(", ")}}`;
}

function goPatternSpec(p: PatternSpec): string {
  const states = p.states.map(
    (s) =>
      `{Negate: ${s.negate}, Next: ${goInts(s.next)}, NextAtEnd: ${goInts(s.nextAtEnd)}, Ranges: ${goList("CharRange", s.ranges.map((r) => `{Hi: ${r.hi}, Lo: ${r.lo}}`))}}`,
  );
  return `{Accept: ${p.accept}, First: ${goInts(p.first)}, FirstEmpty: ${goInts(p.firstEmpty)}, Later: ${goInts(p.later)}, LaterAtEnd: ${goInts(p.laterAtEnd)}, Source: ${goString(p.source)}, States: ${goList("PatternState", states)}}`;
}

function goOptionSpec(o: NodeSpec["options"][number]): string {
  return `{Choices: ${goStrings(o.choices)}, ExclusiveMaximum: ${goString(o.exclusiveMaximum)}, ExclusiveMinimum: ${goString(o.exclusiveMinimum)}, Flags: ${goString(o.flags)}, HasChoices: ${o.hasChoices}, Integer: ${o.integer}, Key: ${goString(o.key)}, Mandatory: ${o.mandatory}, Maximum: ${goString(o.maximum)}, Minimum: ${goString(o.minimum)}, MustExist: ${o.mustExist}, Number: ${o.number}, Patterns: ${goList("PatternSpec", o.patterns.map(goPatternSpec))}}`;
}

function goArgumentSpec(a: NodeSpec["arguments"][number]): string {
  return `{Choices: ${goStrings(a.choices)}, ExclusiveMaximum: ${goString(a.exclusiveMaximum)}, ExclusiveMinimum: ${goString(a.exclusiveMinimum)}, HasChoices: ${a.hasChoices}, Integer: ${a.integer}, Maximum: ${goString(a.maximum)}, Minimum: ${goString(a.minimum)}, MustExist: ${a.mustExist}, Name: ${goString(a.name)}, Number: ${a.number}, Patterns: ${goList("PatternSpec", a.patterns.map(goPatternSpec))}, Required: ${a.required}, Variadic: ${a.variadic}}`;
}

function goConstraintSpec(c: NodeSpec["constraints"][number]): string {
  const members = c.members.map((m) => `{Argument: ${m.argument}, Flags: ${goString(m.flags)}, Key: ${goString(m.key)}, Name: ${goString(m.name)}}`);
  return `{Kind: ${goString(c.kind)}, Members: ${goList("ConstraintMember", members)}}`;
}

function goNodeSpec(n: NodeSpec): string {
  return `{Action: ${goString(n.action)}, Arguments: ${goList("ArgumentSpec", n.arguments.map(goArgumentSpec))}, CommandId: ${goString(n.commandId)}, Constraints: ${goList("ConstraintSpec", n.constraints.map(goConstraintSpec))}, Initial: ${goList("Entry", n.initial.map(goEntry))}, Introspect: ${n.introspect}, Llm: ${n.llm}, Name: ${goString(n.name)}, Options: ${goList("OptionSpec", n.options.map(goOptionSpec))}}`;
}

function generateProgram(spec: RuntimeSpec, pkg: string): string {
  const lines: string[] = [
    HEADER,
    `package ${pkg}`,
    "",
    `import rt ${goString(GO_RUNTIME_IMPORT)}`,
    `import parser ${goString(GO_RUNTIME_IMPORT + "/cliparser")}`,
    `import ${CLIPROGRAM} ${goString(GO_CLIPROGRAM_IMPORT)}`,
  ];
  lines.push("");

  for (const cmd of spec.commands) {
    lines.push(`// ${handlerOptionsType(cmd)} are the options the program passes to the ${cmd.id} handler, as given.`);
    lines.push(`type ${handlerOptionsType(cmd)} struct {`);
    lines.push(...goFields(cmd.options.map((opt) => [goExported(opt.key), handlerOptionField(opt.type)])));
    lines.push("}", "");
  }

  lines.push("// CommandHandlers run the contract's commands. A handler returns the exit code;");
  lines.push("// a command that takes --adapter also returns the prompt it built, which the");
  lines.push("// program writes with --show-prompt.");
  lines.push("type CommandHandlers interface {");
  for (const cmd of spec.commands) lines.push(`\t${handlerSignature(cmd)}`);
  lines.push("}", "");

  lines.push("// NewProgram creates the program. version is what --version writes.");
  lines.push("func NewProgram(handlers CommandHandlers, version string, options rt.ProgramOptions) *rt.Program {");
  lines.push(
    `\treturn rt.NewProgram(commandNodes(), ${CLIPROGRAM}.NodeSpec${goNodeSpec(spec.global)}, registrations(), commandHandlers(handlers), version, options, ${spec.policyDefinitions ? "commandDefinitions()" : "nil"}, ${spec.extract ? "&extractSpec" : "nil"})`,
  );
  lines.push("}", "");

  lines.push("func registrations() parser.Registrations {", "\treturn parser.Registrations{");
  lines.push("\t\tCommands: []parser.CommandRegistration{");
  for (const c of spec.registrations.commands) {
    lines.push(`\t\t\t{Node: ${c.node}, Parent: ${c.parent}, Name: ${goString(c.name)}, Description: ${goString(c.description)}, Action: ${goString(c.action)}, HasChildren: ${c.hasChildren}, LongHelp: ${c.longHelp}},`);
  }
  lines.push("\t\t},", "\t\tOptions: []parser.OptionRegistration{");
  for (const o of spec.registrations.options) {
    lines.push(`\t\t\t{Node: ${o.node}, Global: ${o.global}, ShadowedAt: ${o.shadowedAt}, Key: ${goString(o.key)}, Short: ${goString(o.short)}, Long: ${goString(o.long)}, Kind: ${goString(o.kind)}, Numeric: ${o.numeric}, Repeatable: ${o.repeatable}, Description: ${goString(o.description)}},`);
  }
  lines.push("\t\t},", "\t\tArgs: []parser.ArgumentRegistration{");
  for (const a of spec.registrations.args) {
    lines.push(`\t\t\t{Node: ${a.node}, Numeric: ${a.numeric}, Name: ${goString(a.name)}, Required: ${a.required}, Variadic: ${a.variadic}, Description: ${goString(a.description)}},`);
  }
  lines.push("\t\t},", "\t}", "}", "");
  lines.push(`func commandNodes() []${CLIPROGRAM}.NodeSpec {`);
  lines.push(`\treturn []${CLIPROGRAM}.NodeSpec{`);
  for (const node of spec.nodes) lines.push(`\t\t${goNodeSpec(node)},`);
  lines.push("\t}", "}", "");

  lines.push("// commandHandlers are the handlers of the contract's commands, by command id.");
  lines.push("func commandHandlers(h CommandHandlers) map[string]rt.Handler {");
  lines.push("\thandlers := map[string]rt.Handler{}");
  for (const cmd of uniqueCommands(spec)) lines.push(`\thandlers[${goString(cmd.id)}] = ${renderHandler(cmd, "\t")}`);
  lines.push("\treturn handlers", "}", "");

  if (spec.extract) {
    lines.push(`var extractSpec = ${goExtractSpec(spec.extract)}`, "");
  }
  return lines.join("\n");
}

function generatePolicy(spec: RuntimeSpec, pkg: string): string {
  const lines: string[] = [
    HEADER,
    `package ${pkg}`,
    "",
    "import (",
    '\t"fmt"',
    "",
    `\trt ${goString(GO_RUNTIME_IMPORT)}`,
    `\t${CLIPROGRAM} ${goString(GO_CLIPROGRAM_IMPORT)}`,
    ")",
    "",
  ];
  lines.push("func policyPtr[T any](v T) *T { return &v }", "");
  lines.push("// commandDefinitions holds, by command id, the part of each command's contract");
  lines.push("// its policy is derived from.");
  lines.push(`func commandDefinitions() map[string]${CLIPROGRAM}.PolicyDef {`);
  lines.push(`\tdefinitions := map[string]${CLIPROGRAM}.PolicyDef{}`);
  for (const [id, def] of spec.policyDefinitions!) {
    lines.push(`\tdefinitions[${goString(id)}] = ${goPolicyDef(def)}`);
  }
  lines.push("\treturn definitions", "}", "");
  lines.push("// CommandDefinitions returns, by command id, the part of each command's contract");
  lines.push("// its policy is derived from.");
  lines.push(`func CommandDefinitions() map[string]${CLIPROGRAM}.PolicyDef {`);
  lines.push("\treturn commandDefinitions()");
  lines.push("}", "");
  lines.push("// DeriveCommandPolicy derives a command's policy from its option values, keyed");
  lines.push("// as the program keys them (dry-run -> dryRun).");
  lines.push("func DeriveCommandPolicy(commandID string, optionValues *rt.Object) (*rt.Object, error) {");
  lines.push("\tdefinition, ok := commandDefinitions()[commandID]");
  lines.push("\tif !ok {");
  lines.push('\t\treturn nil, fmt.Errorf("Unknown command: %s", commandID)');
  lines.push("\t}");
  lines.push("\treturn rt.Introspect(commandID, definition, optionValues), nil");
  lines.push("}", "");
  return lines.join("\n");
}

function generateContract(spec: RuntimeSpec, pkg: string): string {
  return [
    HEADER,
    `package ${pkg}`,
    "",
    "// ContractYAML is the contract the program was generated from.",
    `const ContractYAML = ${goString(spec.contract!.yaml)}`,
    "",
    "// ContractJSON is the contract as JSON.",
    `const ContractJSON = ${goString(spec.contract!.json)}`,
    "",
  ].join("\n");
}

export function generateGo(ctx: NormalizedContext, options: GoGeneratorOptions): Record<string, string> {
  const pkg = goIdentifier(options.package, options.package);
  const spec = buildRuntimeSpec(ctx, options.contractYaml);
  const model = buildTypeModel(ctx);
  const output: Record<string, string> = {
    "program.go": generateProgram(spec, pkg),
    "types.go": generateGoTypes(model, pkg),
    "commands.go": generateGoCommands(model, pkg),
    "schemas.go": generateGoSchemas(model, pkg),
  };
  if (spec.policyDefinitions) output["policy.go"] = generatePolicy(spec, pkg);
  if (spec.contract) output["contract.go"] = generateContract(spec, pkg);
  return output;
}

// ─── types.go, commands.go, schemas.go ──────────────────────────────

/** The Go type of a type expression. */
function goType(type: TypeExpr, decls: Map<string, Decl>): string {
  switch (type.kind) {
    case "string":
      return "string";
    case "integer":
      return "int64";
    case "number":
      return "float64";
    case "boolean":
      return "bool";
    case "ref":
      return goExported(type.name);
    case "literals":
      return type.values.every((v) => typeof v === "string") ? "string" : "any";
    case "array":
      return `[]${goType(type.items, decls)}`;
    case "map":
      return "map[string]any";
    default:
      return "any";
  }
}

/** A field's Go type: an optional field that has no nil value is a pointer. */
function goFieldType(type: TypeExpr, optional: boolean, decls: Map<string, Decl>): string {
  const t = goType(type, decls);
  const nilable = t === "any" || t.startsWith("[]") || t.startsWith("map[");
  return optional && !nilable ? `*${t}` : t;
}

function goStructFields(fields: Field[], decls: Map<string, Decl>): string[] {
  return goFields(
    fields.map((f) => [
      goExported(f.name),
      goFieldType(f.type, f.optional, decls),
      `\`json:"${f.name}${f.optional ? ",omitempty" : ""}"\``,
    ]),
  );
}

function generateGoTypes(model: TypeModel, pkg: string): string {
  const decls = new Map(model.decls.map((d) => [d.name, d]));
  const lines: string[] = [HEADER, `package ${pkg}`, ""];
  for (const decl of model.decls) {
    const name = goExported(decl.name);
    if (decl.kind === "record") {
      lines.push(`type ${name} struct {`, ...goStructFields(decl.fields, decls), "}", "");
    } else if (decl.kind === "enum") {
      lines.push(`type ${name} string`, "", "const (");
      const consts: Array<[string, string]> = decl.values.map((v, i) => {
        let constName: string;
        try {
          constName = goExported(`${decl.name}-${v}`);
        } catch {
          constName = `${name}${i + 1}`;
        }
        return [constName, `${name} = ${goString(v)}`];
      });
      lines.push(...goFields(consts), ")", "");
    } else {
      lines.push(`type ${name} ${goType(decl.type, decls)}`, "");
    }
  }
  for (const cmd of model.commands) {
    const prefix = goExported(cmd.id);
    if (cmd.arguments.length > 0) {
      lines.push(`// ${prefix}Args are the arguments of ${cmd.id}.`);
      lines.push(`type ${prefix}Args struct {`);
      lines.push(...goFields(cmd.arguments.map((a) => [goExported(a.name), goFieldType(a.type, a.optional && !a.variadic, decls)])));
      lines.push("}", "");
    }
    if (cmd.options.length > 0) {
      lines.push(`// ${prefix}Options are the options of ${cmd.id}; a nil field is not given.`);
      lines.push(`type ${prefix}Options struct {`);
      lines.push(...goFields(cmd.options.map((o) => [goExported(o.name), goFieldType(o.type, true, decls)])));
      lines.push("}", "");
    }
    lines.push(`// ${prefix}ExitCode is an exit code ${cmd.id} declares.`);
    lines.push(`type ${prefix}ExitCode int`, "");
    lines.push("const (");
    lines.push(...goFields(cmd.exitCodes.map((c) => [`${prefix}ExitCode${c}`, `${prefix}ExitCode = ${c}`])));
    lines.push(")", "");
    lines.push(`// ${prefix}ExitResult is the outcome of ${cmd.id} for one of its exit codes.`);
    lines.push(`type ${prefix}ExitResult interface {`, `\tExitCode() ${prefix}ExitCode`, "}", "");
    for (const exit of cmd.exits) {
      const variant = `${prefix}Exit${exit.code}`;
      const fields: Field[] = [];
      if (exit.stdout) fields.push({ name: "stdout", optional: exit.stdout.optional, type: exit.stdout.type });
      if (exit.stderr) fields.push({ name: "stderr", optional: exit.stderr.optional, type: exit.stderr.type });
      lines.push(`type ${variant} struct {`, ...goStructFields(fields, decls), "}", "");
      lines.push(`func (${variant}) ExitCode() ${prefix}ExitCode { return ${exit.code} }`, "");
    }
  }
  return lines.join("\n");
}

/** How a value of a type is written as an argument. */
function goArgString(type: TypeExpr, expr: string, decls: Map<string, Decl>): string {
  const t = goType(type, decls);
  if (t === "string") return expr;
  if (t === "int64") return `rt.FormatInt(${expr})`;
  if (t === "float64") return `rt.FormatNumber(${expr})`;
  return `rt.ArgString(${expr})`;
}

function generateGoCommands(model: TypeModel, pkg: string): string {
  const decls = new Map(model.decls.map((d) => [d.name, d]));
  const lines: string[] = [HEADER, `package ${pkg}`, "", `import rt ${goString(GO_RUNTIME_IMPORT)}`, ""];
  for (const cmd of model.commands) {
    const prefix = goExported(cmd.id);
    const funcName = goExported(cmd.fullId);
    const params = ["executable string"];
    if (cmd.arguments.length > 0) params.push(`args ${prefix}Args`);
    if (cmd.options.length > 0) params.push(`options *${prefix}Options`);
    params.push("execOptions ...rt.ExecOptions");
    lines.push(`// ${funcName} runs ${cmd.id} with the arguments and options given, as execOptions sets (its first, when given).`);
    lines.push(`func ${funcName}(${params.join(", ")}) rt.ExecResult {`);
    if (cmd.arguments.length > 0) lines.push("\tvar positionals []string");
    for (const arg of cmd.arguments) {
      const field = `args.${goExported(arg.name)}`;
      if (arg.variadic) lines.push(`\tpositionals = append(positionals, ${field}...)`);
      else if (arg.optional) {
        const value = goFieldType(arg.type, true, decls) === goType(arg.type, decls) ? field : `*${field}`;
        lines.push(`\tif ${field} != nil {\n\t\tpositionals = append(positionals, ${goArgString(arg.type, value, decls)})\n\t}`);
      }
      else lines.push(`\tpositionals = append(positionals, ${goArgString(arg.type, field, decls)})`);
    }
    if (cmd.options.length > 0) {
      lines.push("\tvar optionArgv []string", "\tif options != nil {");
      for (const opt of cmd.options) {
        const field = `options.${goExported(opt.name)}`;
        const long = goString(opt.long);
        if (opt.negated !== undefined) {
          lines.push(`\t\tif ${field} != nil {\n\t\t\tif *${field} {\n\t\t\t\toptionArgv = append(optionArgv, ${long})\n\t\t\t} else {\n\t\t\t\toptionArgv = append(optionArgv, ${goString(opt.negated)})\n\t\t\t}\n\t\t}`);
        } else if (opt.boolean) {
          lines.push(`\t\tif ${field} != nil && *${field} {\n\t\t\toptionArgv = append(optionArgv, ${long})\n\t\t}`);
        } else if (opt.repeatable && opt.type.kind === "array") {
          lines.push(`\t\tfor _, v := range ${field} {\n\t\t\toptionArgv = append(optionArgv, rt.OptionArgs(${long}, ${goArgString(opt.type.items, "v", decls)})...)\n\t\t}`);
        } else {
          const nilable = goFieldType(opt.type, true, decls) === goType(opt.type, decls);
          const value = nilable ? field : `*${field}`;
          lines.push(`\t\tif ${field} != nil {\n\t\t\toptionArgv = append(optionArgv, rt.OptionArgs(${long}, ${goArgString(opt.type, value, decls)})...)\n\t\t}`);
        }
      }
      lines.push("\t}");
    }
    const positionals = cmd.arguments.length > 0 ? "positionals" : "nil";
    const optionArgv = cmd.options.length > 0 ? "optionArgv" : "nil";
    lines.push(`\treturn rt.Exec(executable, rt.CommandArgs(${goStrings(cmd.path)}, ${positionals}, ${optionArgv}), execOptions...)`, "}", "");
  }
  return lines.join("\n");
}

function generateGoSchemas(model: TypeModel, pkg: string): string {
  const lines: string[] = [HEADER, `package ${pkg}`, ""];
  if (model.schemas.length > 0) {
    lines.push("// Schemas holds the components' JSON Schemas as JSON, by name.");
    lines.push("var Schemas = schemas()", "");
    lines.push("func schemas() map[string]string {", "\tm := map[string]string{}");
    for (const [name, schema] of model.schemas) lines.push(`\tm[${goString(name)}] = ${goString(JSON.stringify(schema))}`);
    lines.push("\treturn m", "}", "");
  }
  for (const cmd of model.commands) {
    lines.push(`// ${goExported(cmd.id)}ExitCodes are the exit codes ${cmd.id} declares.`);
    lines.push(`var ${goExported(cmd.id)}ExitCodes = []int{${cmd.exitCodes.join(", ")}}`, "");
  }
  return lines.join("\n");
}

/** A JSON value as a Go literal of a field's type (a pointer field's through `ptr`). */
export function goLiteral(value: unknown, type: TypeExpr, optional: boolean, model: TypeModel, pkg: string): string {
  const decls = new Map(model.decls.map((d) => [d.name, d]));
  const pointer = goFieldType(type, optional, decls).startsWith("*");
  const t = goType(type, decls);
  const qualified = type.kind === "ref" ? `${pkg}.${t}` : t;
  const scalar = (text: string): string => (pointer ? `ptr[${qualified}](${text})` : text);
  if (type.kind === "array" && Array.isArray(value)) {
    const items = value.map((v) => goLiteral(v, type.items, false, model, pkg));
    const itemType = type.items.kind === "ref" ? `${pkg}.${goType(type.items, decls)}` : goType(type.items, decls);
    return `[]${itemType}{${items.join(", ")}}`;
  }
  if (typeof value === "string") return scalar(goString(value));
  if (typeof value === "number" || typeof value === "boolean") return scalar(String(value));
  throw new Error(`No Go literal for ${JSON.stringify(value)}`);
}
