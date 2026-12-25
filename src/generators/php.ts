import type { NormalizedContext } from "../generated/contract-types.js";
import { CODE_GENERATED_MARK } from "../generation-mark.js";
import { buildRuntimeSpec, handlerOptionsName, uniqueCommands, type RuntimeSpec, type SpecCommand } from "./runtime-spec.js";
import { toCamelCase, toPascalCase } from "./typescript.js";
import { buildTypeModel, type Decl, type Field, type TypeExpr, type TypeModel } from "./type-model.js";

// runtime-spec.ts からコマンド定義、ハンドラーと配送処理を PSR-4 に従い各ファイルに生成する。
// 引数の解析は CliContracts\Runtime が Symfony Console に委譲する。

export interface PhpGeneratorOptions {
  /** The namespace of the generated classes, e.g. `App\Cli`. */
  namespace: string;
  contractYaml?: string;
}

const PHP_IDENTIFIER = /^[A-Za-z_\x80-\uffff][A-Za-z0-9_\x80-\uffff]*$/u;

function phpIdentifier(name: string, contractName: string): string {
  if (!PHP_IDENTIFIER.test(name)) {
    throw new Error(
      `Cannot generate PHP: ${JSON.stringify(contractName)} is not a PHP identifier (as ${JSON.stringify(name)})`,
    );
  }
  return name;
}

/** The PHP method name of a contract id. */
export function phpMethod(id: string): string {
  return phpIdentifier(toCamelCase(id), id);
}

/** The PHP variable name (without `$`) of an argument. */
export function phpVariable(name: string): string {
  const camel = toCamelCase(name);
  return phpIdentifier(camel === "this" ? "thisArg" : camel, name);
}

/** A PHP double-quoted string literal. */
export function phpString(s: string): string {
  let out = '"';
  for (const ch of s) {
    const code = ch.codePointAt(0)!;
    if (ch === '"') out += '\\"';
    else if (ch === "\\") out += "\\\\";
    else if (ch === "$") out += "\\$";
    else if (ch === "\n") out += "\\n";
    else if (ch === "\r") out += "\\r";
    else if (ch === "\t") out += "\\t";
    else if (code < 0x20 || code === 0x7f) out += `\\u{${code.toString(16)}}`;
    else out += ch;
  }
  return out + '"';
}

/** A value of the typed inputs of the behaviors (the policy definitions, the extract spec) as a PHP literal: stdClass objects, arrays and plain numbers. */
function phpPlain(v: unknown): string {
  if (v === null || v === undefined) return "null";
  if (typeof v === "boolean") return String(v);
  if (typeof v === "number" || typeof v === "bigint") return String(v);
  if (typeof v === "string") return phpString(v);
  if (Array.isArray(v)) return `[${v.map(phpPlain).join(", ")}]`;
  const entries = Object.entries(v as Record<string, unknown>).filter(([, value]) => value !== undefined);
  return `(object) [${entries.map(([k, value]) => `${phpString(k)} => ${phpPlain(value)}`).join(", ")}]`;
}

function phpStrings(items: string[]): string {
  return `[${items.map(phpString).join(", ")}]`;
}

function fileHeader(namespace: string): string[] {
  return ["<?php", "", `// ${CODE_GENERATED_MARK}`, "", "declare(strict_types=1);", "", `namespace ${namespace};`, ""];
}

/** The name of the type of the options a command's handler receives (a PHPStan type alias of the interface CommandHandlers). */
function handlerOptionsType(cmd: SpecCommand): string {
  return handlerOptionsName(phpIdentifier(toPascalCase(cmd.id), cmd.id));
}

function handlerOptionShape(cmd: SpecCommand): string {
  return phpDocShapeOf(
    cmd.options.map((opt) => ({
      key: opt.key,
      optional: true,
      type: opt.type === "boolean" ? "bool" : opt.type === "strings" ? "list<string>" : "string",
    })),
  );
}

export function phpHandlerSignature(cmd: SpecCommand): string {
  const params = cmd.arguments.map((arg) => {
    const type = arg.variadic ? "array" : arg.required ? "string" : "?string";
    return `${type} $${phpVariable(arg.name)}`;
  });
  params.push("array $options", "array $parentOpts");
  return `public function ${phpMethod(cmd.id)}(${params.join(", ")}): ${cmd.llm ? "int|string|array|null" : "?int"}`;
}

function generateHandlers(spec: RuntimeSpec, namespace: string): string {
  const lines = fileHeader(namespace);
  lines.push("/**");
  lines.push(" * Runs the contract's commands. A handler returns the exit code (null for 0);");
  lines.push(" * a command that takes --adapter may return the prompt it built instead, or");
  lines.push(" * both as [exit code, prompt]; the program writes the prompt with --show-prompt.");
  lines.push(" *");
  for (const cmd of uniqueCommands(spec)) {
    lines.push(` * @phpstan-type ${handlerOptionsType(cmd)} ${handlerOptionShape(cmd)}`);
  }
  lines.push(" */");
  lines.push("interface CommandHandlers");
  lines.push("{");
  uniqueCommands(spec).forEach((cmd, i) => {
    if (i > 0) lines.push("");
    lines.push("    /**");
    lines.push(`     * ${phpDocText(cmd.id)}`);
    lines.push("     *");
    for (const arg of cmd.arguments) {
      lines.push(`     * @param ${arg.variadic ? "list<string>" : arg.required ? "string" : "?string"} $${phpVariable(arg.name)}`);
    }
    lines.push(`     * @param ${handlerOptionsType(cmd)} $options the options as given, keyed as the program keys them`);
    lines.push("     * @param array<string, mixed> $parentOpts");
    lines.push("     */");
    lines.push(`    ${phpHandlerSignature(cmd)};`);
  });
  lines.push("}", "");
  return lines.join("\n");
}

function generateProgram(spec: RuntimeSpec, namespace: string): string {
  const lines = fileHeader(namespace);
  lines.push("use CliContracts\\Runtime as Rt;", "");
  lines.push("final class Program");
  lines.push("{");
  lines.push("    /**");
  lines.push("     * Creates the program. $version is what --version writes. $onUsageError ends an");
  lines.push("     * invocation the program rejects: it writes what the contract declares for");
  lines.push("     * invalid arguments to the stderr it is given (the one the program writes its");
  lines.push("     * errors to) and returns the exit code; without it, the program writes the");
  lines.push("     * error's message and exits 1.");
  lines.push("     *");
  lines.push("     * @param (\\Closure(Rt\\UsageError, Rt\\Command, resource): int)|null $onUsageError");
  lines.push("     */");
  lines.push("    public static function create(CommandHandlers $handlers, string $version, ?\\Closure $onUsageError = null): Rt\\Program");
  lines.push("    {");
  lines.push("        $dispatch = static function (string $commandId, Rt\\Invocation $inv) use ($handlers): Rt\\Outcome {");
  lines.push("            return Rt\\Outcome::of(match ($commandId) {");
  for (const cmd of uniqueCommands(spec)) {
    const args = cmd.arguments.map((_, i) => `$inv->args[${i}]`);
    args.push("$inv->opts", "$inv->globals");
    lines.push(`                ${phpString(cmd.id)} => $handlers->${phpMethod(cmd.id)}(${args.join(", ")}),`);
  }
  lines.push("                default => throw new \\LogicException(\"Unknown command: {$commandId}\"),");
  lines.push("            });");
  lines.push("        };");
  lines.push("        return new Rt\\Program(");
  lines.push("            self::nodes(),");
  lines.push(`            ${phpPlain(spec.global)},`);
  lines.push(`            ${phpPlain(spec.registrations)},`);
  lines.push("            $version,");
  lines.push("            $dispatch,");
  lines.push("            $onUsageError,");
  lines.push(`            ${spec.policyDefinitions ? "Policy::commandDefinitions()" : "[]"},`);
  lines.push(`            ${spec.extract ? "self::extractSpec()" : "null"},`);
  lines.push("        );");
  lines.push("    }", "");
  lines.push("    /**");
  lines.push("     * 登録順のコマンド検査用定義。");
  lines.push("     *");
  lines.push("     * @return list<\\stdClass>");
  lines.push("     */");
  lines.push("    private static function nodes(): array");
  lines.push("    {");
  lines.push(`        return ${phpPlain(spec.nodes)};`);
  lines.push("    }");
  if (spec.extract) {
    lines.push("", "    private static function extractSpec(): \\stdClass");
    lines.push("    {");
    lines.push(`        return ${phpPlain(spec.extract)};`);
    lines.push("    }");
  }
  lines.push("}", "");
  return lines.join("\n");
}

function generatePolicy(spec: RuntimeSpec, namespace: string): string {
  const lines = fileHeader(namespace);
  lines.push("use CliContracts\\Runtime as Rt;", "");
  lines.push("final class Policy");
  lines.push("{");
  lines.push("    /**");
  lines.push("     * By command id, the part of each command's contract its policy is derived from.");
  lines.push("     *");
  lines.push("     * @return array<string, \\stdClass>");
  lines.push("     */");
  lines.push("    public static function commandDefinitions(): array");
  lines.push("    {");
  lines.push("        $definitions = [];");
  for (const [id, def] of spec.policyDefinitions!) lines.push(`        $definitions[${phpString(id)}] = ${phpPlain(def)};`);
  lines.push("        return $definitions;");
  lines.push("    }", "");
  lines.push("    /**");
  lines.push("     * Derives a command's policy from its option values, keyed as the program");
  lines.push("     * keys them (dry-run -> dryRun).");
  lines.push("     *");
  lines.push("     * @param array<string, mixed> $optionValues");
  lines.push("     */");
  lines.push("    public static function deriveCommandPolicy(string $commandId, array $optionValues): Rt\\JsonObject");
  lines.push("    {");
  lines.push("        $definitions = self::commandDefinitions();");
  lines.push("        if (!array_key_exists($commandId, $definitions)) {");
  lines.push("            throw new \\InvalidArgumentException(\"Unknown command: {$commandId}\");");
  lines.push("        }");
  lines.push("        return Rt\\Program::introspect($commandId, $definitions[$commandId], $optionValues);");
  lines.push("    }");
  lines.push("}", "");
  return lines.join("\n");
}

function generateContract(spec: RuntimeSpec, namespace: string): string {
  const lines = fileHeader(namespace);
  lines.push("final class Contract");
  lines.push("{");
  lines.push("    /** The contract the program was generated from. */");
  lines.push(`    public const YAML = ${phpString(spec.contract!.yaml)};`, "");
  lines.push("    /** The contract as JSON. */");
  lines.push(`    public const JSON = ${phpString(spec.contract!.json)};`);
  lines.push("}", "");
  return lines.join("\n");
}

const PHP_NAMESPACE = /^[A-Za-z_][A-Za-z0-9_]*(\\[A-Za-z_][A-Za-z0-9_]*)*$/;

export function generatePhp(ctx: NormalizedContext, options: PhpGeneratorOptions): Record<string, string> {
  if (!PHP_NAMESPACE.test(options.namespace)) {
    throw new Error(`Cannot generate PHP: ${JSON.stringify(options.namespace)} is not a namespace`);
  }
  const spec = buildRuntimeSpec(ctx, options.contractYaml);
  const output: Record<string, string> = {
    "CommandHandlers.php": generateHandlers(spec, options.namespace),
    "Program.php": generateProgram(spec, options.namespace),
  };
  const model = buildTypeModel(ctx);
  const decls: Decls = new Map(model.decls.map((d) => [d.name, d]));
  output["Types.php"] = generatePhpTypes(model, options.namespace);
  output["Commands.php"] = generatePhpCommands(model, options.namespace);
  output["Schemas.php"] = generatePhpSchemas(model, options.namespace);
  for (const cmd of model.commands) {
    const prefix = phpIdentifier(toPascalCase(cmd.id), cmd.id);
    if (cmd.arguments.length > 0) {
      output[`${prefix}Args.php`] = phpValueClass(`${prefix}Args`, `The arguments of ${phpDocText(cmd.id)}.`, cmd.arguments.map((a) => ({ ...a, optional: a.optional })), options.namespace, decls);
    }
    if (cmd.options.length > 0) {
      output[`${prefix}Options.php`] = phpValueClass(`${prefix}Options`, `The options of ${phpDocText(cmd.id)}; null is not given.`, cmd.options.map((o) => ({ ...o, optional: true })), options.namespace, decls);
    }
  }
  if (spec.policyDefinitions) output["Policy.php"] = generatePolicy(spec, options.namespace);
  if (spec.contract) output["Contract.php"] = generateContract(spec, options.namespace);
  return output;
}

// ─── Types.php, <Cmd>Args.php, <Cmd>Options.php, Commands.php, Schemas.php ──

type Decls = Map<string, Decl>;

/** The PHPStan type of a type expression. */
function phpDocType(type: TypeExpr): string {
  switch (type.kind) {
    case "string":
      return "string";
    case "integer":
      return "int";
    case "number":
      return "float";
    case "boolean":
      return "bool";
    case "ref":
      return phpIdentifier(type.name, type.name);
    case "literals":
      return type.values.length === 0 ? "mixed" : type.values.map(phpDocLiteral).join("|");
    case "union":
      return type.members.length === 0 ? "mixed" : type.members.map(phpDocType).join("|");
    case "array":
      return `list<${phpDocType(type.items)}>`;
    case "map":
      return "array<string, mixed>";
    default:
      return "mixed";
  }
}

/** The text that ends a doc comment: a contract's text that holds it is not written into a type of a doc comment. */
const COMMENT_END = "*/";

function phpDocLiteral(v: unknown): string {
  if (v === null) return "null";
  if (typeof v === "string") return v.includes(COMMENT_END) ? "string" : `'${v.replace(/\\/g, "\\\\").replace(/'/g, "\\'")}'`;
  return String(v);
}

function phpDocKey(name: string): string {
  return /^[A-Za-z_][A-Za-z0-9_]*$/.test(name) ? name : phpDocLiteral(name);
}

/** An array shape of keys, whether each is optional, and the type of each; `array<string, mixed>` when a key holds the end of a doc comment. */
function phpDocShapeOf(entries: Array<{ key: string; optional: boolean; type: string }>): string {
  return entries.some((e) => e.key.includes(COMMENT_END))
    ? "array<string, mixed>"
    : `array{${entries.map((e) => `${phpDocKey(e.key)}${e.optional ? "?" : ""}: ${e.type}`).join(", ")}}`;
}

function phpDocShape(fields: Field[]): string {
  return phpDocShapeOf(fields.map((f) => ({ key: f.name, optional: f.optional, type: phpDocType(f.type) })));
}

/** A contract's text in the prose of a doc comment, with the end of a comment broken. */
function phpDocText(text: string): string {
  return text.split(COMMENT_END).join("*\\/");
}

/** The PHP property type of a type expression. */
function phpPropertyType(type: TypeExpr, decls: Decls): string {
  switch (type.kind) {
    case "string":
      return "string";
    case "integer":
      return "int";
    case "number":
      return "float";
    case "boolean":
      return "bool";
    case "literals":
      return type.values.every((v) => typeof v === "string") ? "string" : "mixed";
    case "array":
    case "map":
      return "array";
    case "ref": {
      const decl = decls.get(type.name);
      if (decl?.kind === "enum") return "string";
      if (decl?.kind === "record") return "array";
      return decl?.kind === "alias" ? phpPropertyType(decl.type, decls) : "mixed";
    }
    default:
      return "mixed";
  }
}

function generatePhpTypes(model: TypeModel, namespace: string): string {
  const lines = fileHeader(namespace);
  lines.push("/**", " * The contract's types, as PHPStan type aliases (import them with @phpstan-import-type).", " *");
  for (const decl of model.decls) {
    const name = phpIdentifier(decl.name, decl.name);
    const type =
      decl.kind === "record"
        ? phpDocShape(decl.fields)
        : decl.kind === "enum"
          ? decl.values.map(phpDocLiteral).join("|")
          : phpDocType(decl.type);
    lines.push(` * @phpstan-type ${name} ${type}`);
  }
  for (const cmd of model.commands) {
    const prefix = phpIdentifier(toPascalCase(cmd.id), cmd.id);
    lines.push(` * @phpstan-type ${prefix}ExitCode ${cmd.exitCodes.join("|")}`);
    const variants = cmd.exits.map((exit) => {
      const fields: Field[] = [{ name: "exitCode", optional: false, type: { kind: "literals", values: [exit.code] } }];
      if (exit.stdout) fields.push({ name: "stdout", optional: exit.stdout.optional, type: exit.stdout.type });
      if (exit.stderr) fields.push({ name: "stderr", optional: exit.stderr.optional, type: exit.stderr.type });
      return phpDocShape(fields);
    });
    lines.push(` * @phpstan-type ${prefix}ExitResult ${variants.join("|")}`);
  }
  lines.push(" */", "final class Types", "{", "}", "");
  return lines.join("\n");
}

/** A class of named, typed, read-only values: a command's arguments or options. */
function phpValueClass(name: string, description: string, fields: Array<{ name: string; type: TypeExpr; optional: boolean; variadic?: boolean }>, namespace: string, decls: Decls): string {
  const lines = fileHeader(namespace);
  // A parameter with a default follows those without one.
  const ordered = [...fields.filter((f) => !f.optional), ...fields.filter((f) => f.optional)];
  lines.push("/**", ` * ${description}`, " *");
  for (const f of ordered) lines.push(` * @param ${phpDocType(f.type)}${f.optional ? "|null" : ""} $${phpVariable(f.name)}`);
  lines.push(" */", `final class ${name}`, "{", "    public function __construct(");
  for (const f of ordered) {
    const t = phpPropertyType(f.type, decls);
    const declared = f.optional ? (t === "mixed" ? "mixed" : `?${t}`) : t;
    lines.push(`        public readonly ${declared} $${phpVariable(f.name)}${f.optional ? " = null" : ""},`);
  }
  lines.push("    ) {", "    }", "}", "");
  return lines.join("\n");
}

/** How a value of a type is written as an argument. */
function phpArgString(type: TypeExpr, expr: string, decls: Decls): string {
  const t = phpPropertyType(type, decls);
  if (t === "string") return expr;
  if (t === "int") return `(string) ${expr}`;
  if (t === "float") return `Rt\\Client::formatNumber(${expr})`;
  if (t === "bool") return `(${expr} ? 'true' : 'false')`;
  return `Rt\\Client::argString(${expr})`;
}

function generatePhpCommands(model: TypeModel, namespace: string): string {
  const decls: Decls = new Map(model.decls.map((d) => [d.name, d]));
  const lines = fileHeader(namespace);
  lines.push("use CliContracts\\Runtime as Rt;", "", "final class Commands", "{");
  model.commands.forEach((cmd, i) => {
    const prefix = phpIdentifier(toPascalCase(cmd.id), cmd.id);
    const params = ["string $executable"];
    if (cmd.arguments.length > 0) params.push(`${prefix}Args $args`);
    if (cmd.options.length > 0) params.push(`?${prefix}Options $options = null`);
    params.push("?Rt\\ExecOptions $exec = null");
    if (i > 0) lines.push("");
    lines.push(`    /** Runs ${phpDocText(cmd.id)} with the arguments and options given, as $exec sets. */`);
    lines.push(`    public static function ${phpMethod(cmd.fullId)}(${params.join(", ")}): Rt\\ExecResult`, "    {");
    lines.push("        $positionals = [];", "        $optionArgv = [];");
    for (const arg of cmd.arguments) {
      const field = `$args->${phpVariable(arg.name)}`;
      if (arg.variadic) lines.push(`        array_push($positionals, ...(${field} ?? []));`);
      else if (arg.optional) lines.push(`        if (${field} !== null) {`, `            $positionals[] = ${phpArgString(arg.type, field, decls)};`, "        }");
      else lines.push(`        $positionals[] = ${phpArgString(arg.type, field, decls)};`);
    }
    if (cmd.options.length > 0) {
      lines.push("        if ($options !== null) {");
      for (const opt of cmd.options) {
        const field = `$options->${phpVariable(opt.name)}`;
        if (opt.negated !== undefined) {
          lines.push(`            if (${field} !== null) {`, `                $optionArgv[] = ${field} ? ${phpString(opt.long)} : ${phpString(opt.negated)};`, "            }");
        } else if (opt.boolean) {
          lines.push(`            if (${field} === true) {`, `                $optionArgv[] = ${phpString(opt.long)};`, "            }");
        } else if (opt.repeatable && opt.type.kind === "array") {
          lines.push(`            foreach (${field} ?? [] as $v) {`, `                array_push($optionArgv, ...Rt\\Client::optionArgs(${phpString(opt.long)}, ${phpArgString(opt.type.items, "$v", decls)}));`, "            }");
        } else {
          lines.push(`            if (${field} !== null) {`, `                array_push($optionArgv, ...Rt\\Client::optionArgs(${phpString(opt.long)}, ${phpArgString(opt.type, field, decls)}));`, "            }");
        }
      }
      lines.push("        }");
    }
    lines.push(`        return Rt\\Client::exec($executable, Rt\\Client::commandArgs(${phpStrings(cmd.path)}, $positionals, $optionArgv), $exec);`, "    }");
  });
  lines.push("}", "");
  return lines.join("\n");
}

function generatePhpSchemas(model: TypeModel, namespace: string): string {
  const lines = fileHeader(namespace);
  lines.push("final class Schemas", "{");
  lines.push("    /** The components' JSON Schemas as JSON, by name. */");
  lines.push(`    public const SCHEMAS = [${model.schemas.map(([n, s]) => `${phpString(n)} => ${phpString(JSON.stringify(s))}`).join(", ")}];`);
  for (const cmd of model.commands) {
    lines.push("", `    /** The exit codes ${phpDocText(cmd.id)} declares. */`);
    lines.push(`    public const ${toCamelCase(cmd.id).replace(/\p{Lu}/gu, (c) => `_${c}`).toUpperCase()}_EXIT_CODES = [${cmd.exitCodes.join(", ")}];`);
  }
  lines.push("}", "");
  return lines.join("\n");
}

/** A JSON value as a PHP literal of a type. */
export function phpLiteral(value: unknown, type: TypeExpr, model: TypeModel): string {
  const decls: Decls = new Map(model.decls.map((d) => [d.name, d]));
  if (Array.isArray(value)) return `[${value.map((v) => phpLiteral(v, type.kind === "array" ? type.items : { kind: "unknown" }, model)).join(", ")}]`;
  if (typeof value === "string") return phpString(value);
  if (typeof value === "boolean") return String(value);
  if (typeof value === "number") {
    return phpPropertyType(type, decls) === "float" && Number.isInteger(value) ? `${value}.0` : String(value);
  }
  throw new Error(`No PHP literal for ${JSON.stringify(value)}`);
}
