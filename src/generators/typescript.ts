import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import type { Components, NormalizedContext, NormalizedCommandSet, NormalizedCommand, NormalizedExit, NormalizedOption } from "../generated/contract-types.js";
import type { JsonSchema } from "../json-schema.js";
import { camelCase, optionFlags, optionTakesManyValues } from "../option-flags.js";
import {
  commandIsLlmPowered,
  commandOptions,
  contextHasEffects,
  registeredGlobalOptions,
} from "../program-options.js";
import { optionField, schemaType, type TypeExpr } from "./type-model.js";
import { buildPolicyDefinitions } from "./cli-model.js";
import { buildRuntimeSpec, handlerOptionSpec, handlerOptionsName, uniqueCommands, type HandlerOptionSpec, type HandlerOptionType, type RuntimeSpec } from "./runtime-spec.js";
import { contractDocument } from "../contract-source.js";
import { GENERATED_MARK } from "../generation-mark.js";

export interface TypeScriptGeneratorOptions {
  emitTypes?: boolean;
  emitClient?: boolean;
  emitValidators?: boolean;
  emitProgram?: boolean;
  contractYaml?: string;
  /** 旧設定との互換用。直接実行版には不要。 */
  runtimeImport?: string;
}

export interface TypeScriptOutput {
  [filename: string]: string;
}

/** The first line of every TypeScript file this generator writes. */
const TS_MARK = `// ${GENERATED_MARK}`;

export function generateTypeScript(
  ctx: NormalizedContext,
  options: TypeScriptGeneratorOptions = {},
): TypeScriptOutput {
  const {
    emitTypes = true,
    emitClient = true,
    emitValidators = true,
    emitProgram = true,
    contractYaml,
  } = options;

  const hasEffects = contextHasEffects(ctx);
  const hasExtract = contractYaml !== undefined;

  const spec = emitProgram ? buildRuntimeSpec(ctx, contractYaml) : undefined;
  const output: TypeScriptOutput = {
    "index.ts": generateIndex(ctx, { spec, hasEffects, hasExtract }),
    "types.ts": emitTypes ? generateTypes(ctx) : disabledModule("types"),
    "commands.ts": emitClient ? generateCommands(ctx) : disabledModule("client"),
    "schemas.ts": emitValidators ? generateSchemas(ctx) : disabledModule("validators"),
  };

  const runtime = runtimeSources();

  for (const [path, source] of Object.entries(runtime)) {
    // The files under src/ are written there by hand (src/bc/ by scripts/bc.mjs); each copy of them is a generated file.
    const text = `${TS_MARK}\n${source}`;
    if (path === "bc/cli-program.ts" && (emitProgram || hasEffects)) output[path] = text;
    if (path === "bc/cli-parser.ts" && emitProgram) output[path] = text;
    if (path === "program-runtime.ts" && emitProgram) output[path] = text;
    if (path === "policy-leaf.ts" && hasEffects) output[path] = text;
    if (path === "cli-argv.ts" && emitClient) output[path] = text;
  }

  if (spec !== undefined) {
    output["program.ts"] = generateProgram(ctx, spec);
  }

  if (hasExtract && contractYaml) {
    output["contract.ts"] = generateContractModule(ctx, contractYaml);
  }

  if (hasEffects) {
    output["policy.ts"] = generatePolicyModule(ctx);
  }

  return output;
}

/** The module written in place of one whose generation the options disable. */
function disabledModule(name: string): string {
  return `${TS_MARK}\n// ${name} generation disabled\nexport {};\n`;
}

function generateIndex(
  ctx: NormalizedContext,
  opts: { spec: RuntimeSpec | undefined; hasEffects: boolean; hasExtract: boolean },
): string {
  const lines: string[] = [];
  lines.push(TS_MARK);
  lines.push('export * from "./types.js";');
  lines.push('export * from "./commands.js";');
  lines.push('export * from "./schemas.js";');
  if (opts.spec !== undefined) {
    lines.push('export { createProgram } from "./program.js";');
    const handlerOptions = uniqueCommands(opts.spec).map((cmd) => handlerOptionsName(commandTypeName(cmd)));
    lines.push(`export type { ${["CommandHandlers", "ProgramOptions", "Program", "UsageCommand", "UsageError", ...handlerOptions].join(", ")} } from "./program.js";`);
  }
  if (opts.hasEffects) {
    lines.push('export { commandDefinitions, deriveCommandPolicy } from "./policy.js";');
  }
  if (opts.hasExtract) {
    lines.push('export { CONTRACT_YAML, CONTRACT_JSON_STR } from "./contract.js";');
  }
  lines.push("");
  return lines.join("\n");
}

function generateTypes(ctx: NormalizedContext): string {
  const lines: string[] = [];
  lines.push(TS_MARK);
  lines.push("");

  for (const cs of ctx.command_sets) {
    for (const cmd of cs.commands) {
      generateCommandTypes(cmd, cs, lines, ctx.components);
    }
  }

  if (ctx.components.schemas) {
    for (const [name, schema] of Object.entries(ctx.components.schemas)) {
      generateSchemaType(identifier(name, name), schema, lines);
    }
  }

  return lines.join("\n");
}

function generateCommandTypes(
  cmd: NormalizedCommand,
  cs: NormalizedCommandSet,
  lines: string[],
  components: Components,
): void {
  const prefix = commandTypeName(cmd);

  // Arguments type
  if (cmd.arguments.length > 0) {
    lines.push(`export interface ${prefix}Args {`);
    for (const arg of cmd.arguments) {
      const optional = arg.required ? "" : "?";
      const tsType = arg.variadic ? "string[]" : jsonSchemaToTs(arg.schema);
      lines.push(`  ${propertyName(toCamelCase(arg.name))}${optional}: ${tsType};`);
    }
    lines.push("}");
    lines.push("");
  }

  // Options type
  if (cmd.options.length > 0) {
    lines.push(`export interface ${prefix}Options {`);
    for (const opt of cmd.options) {
      const optional = opt.required ? "" : "?";
      const tsType = typeToTs(optionField(opt));
      lines.push(`  ${propertyName(optionFlags(opt).key)}${optional}: ${tsType};`);
    }
    lines.push("}");
    lines.push("");
  }

  if (cmd.exits.length > 0) {
    const exitCodes = cmd.exits.map((e) => e.exit_code);
    lines.push(`export type ${prefix}ExitCode = ${exitCodes.join(" | ")};`);
    lines.push("");

    const resultVariants: string[] = [];
    for (const exit of cmd.exits) {
      const variant = buildExitResultVariant(exit, prefix, components);
      resultVariants.push(variant);
    }
    lines.push(`export type ${prefix}ExitResult =`);
    lines.push(`  ${resultVariants.join("\n  | ")};`);
    lines.push("");
  }
}

function buildExitResultVariant(
  exit: NormalizedExit,
  prefix: string,
  components: Components,
): string {
  const parts: string[] = [`exitCode: ${exit.exit_code}`];

  if (exit.stdout) {
    const type = resolveOutputType(exit.stdout.schema, components);
    const opt = exit.stdout.required === false ? "?" : "";
    parts.push(`stdout${opt}: ${type}`);
  }

  if (exit.stderr) {
    const type = resolveOutputType(exit.stderr.schema, components);
    const opt = exit.stderr.required === false ? "?" : "";
    parts.push(`stderr${opt}: ${type}`);
  }

  return `{ ${parts.join("; ")} }`;
}

function resolveOutputType(
  schema: JsonSchema | undefined,
  components: Components,
): string {
  if (!schema) return "unknown";
  if (schema.$ref) {
    const name = refToTypeName(schema.$ref);
    return name;
  }
  return jsonSchemaToTs(schema);
}

function generateCommands(ctx: NormalizedContext): string {
  const lines: string[] = [];
  lines.push(TS_MARK);
  lines.push('import { execFile, spawn } from "node:child_process";');
  lines.push('import { promisify } from "node:util";');
  const hasValueOption = ctx.command_sets.some((cs) => cs.commands.some((cmd) => cmd.options.some((o) => o.schema?.type !== "boolean")));
  lines.push(`import { ${hasValueOption ? "commandArgs, optionArgs" : "commandArgs"} } from "./cli-argv.js";`);
  lines.push("");
  lines.push("const execFileAsync = promisify(execFile);");
  lines.push("");

  lines.push("export interface ExecResult {");
  lines.push("  exitCode: number;");
  lines.push("  stdout: string;");
  lines.push("  stderr: string;");
  lines.push("}");
  lines.push("");
  lines.push("/** How a command wrapper runs the CLI. */");
  lines.push("export interface ExecOptions {");
  lines.push("  /** The working directory of the CLI's process; this process's when absent. */");
  lines.push("  cwd?: string;");
  lines.push("  /**");
  lines.push("   * `pipe` (the default): the result holds what the CLI writes to stdout and stderr.");
  lines.push("   * `inherit`: the CLI reads and writes this process's stdin, stdout and stderr, and the result holds its exit code only.");
  lines.push("   */");
  lines.push('  stdio?: "pipe" | "inherit";');
  lines.push("}");
  lines.push("");
  lines.push("/** The result of a command wrapper run with `stdio: \"inherit\"`: the CLI's exit code. */");
  lines.push("export interface InheritedResult {");
  lines.push("  exitCode: number;");
  lines.push("}");
  lines.push("");
  lines.push("/**");
  lines.push(" * Runs the CLI. A CLI that cannot be started, or is ended by a signal, has the exit code 1 (as the");
  lines.push(" * runtimes of the other languages run it).");
  lines.push(" */");
  lines.push("function runCli(executable: string, cmdArgs: string[], exec: ExecOptions = {}): Promise<ExecResult | InheritedResult> {");
  lines.push("  const cwd = exec.cwd !== undefined ? { cwd: exec.cwd } : {};");
  lines.push('  if (exec.stdio === "inherit") {');
  lines.push("    return new Promise((resolve) => {");
  lines.push('      const child = spawn(executable, cmdArgs, { ...cwd, stdio: "inherit" });');
  lines.push('      child.once("error", () => resolve({ exitCode: 1 }));');
  lines.push('      child.once("close", (code) => resolve({ exitCode: code ?? 1 }));');
  lines.push("    });");
  lines.push("  }");
  lines.push("  // The CLI's whole output is kept, and its stdin is closed: a CLI that reads stdin ends.");
  lines.push("  const running = execFileAsync(executable, cmdArgs, { ...cwd, maxBuffer: Infinity });");
  lines.push('  running.child.stdin?.on("error", () => {});');
  lines.push("  running.child.stdin?.end();");
  lines.push("  return running.then(");
  lines.push("    (result) => ({ exitCode: 0, stdout: result.stdout, stderr: result.stderr }),");
  lines.push("    (err: unknown) => {");
  lines.push("      const e = err as { code?: number; stdout?: string; stderr?: string };");
  lines.push("      return {");
  lines.push("        exitCode: typeof e.code === 'number' ? e.code : 1,");
  lines.push("        stdout: e.stdout ?? '',");
  lines.push("        stderr: e.stderr ?? '',");
  lines.push("      };");
  lines.push("    },");
  lines.push("  );");
  lines.push("}");
  lines.push("");

  for (const cs of ctx.command_sets) {
    for (const cmd of cs.commands) {
      generateCommandFunction(cmd, cs, lines);
    }
  }

  return lines.join("\n");
}

function generateCommandFunction(
  cmd: NormalizedCommand,
  cs: NormalizedCommandSet,
  lines: string[],
): void {
  const funcName = identifier(toCamelCase(cmd.full_id), cmd.full_id);
  const prefix = commandTypeName(cmd);
  const hasArgs = cmd.arguments.length > 0;
  const hasOpts = cmd.options.length > 0;

  const params: string[] = ["executable: string"];
  if (hasArgs) params.push(`args: import("./types.js").${prefix}Args`);
  const optionsType = `Partial<import("./types.js").${prefix}Options>`;

  // Two signatures: with `stdio: "inherit"` the result is the exit code only.
  const signature = (options: string | undefined, exec: string, result: string): void => {
    lines.push(`export function ${funcName}(`);
    lines.push(`  ${[...params, ...(options !== undefined ? [options] : []), exec].join(",\n  ")},`);
    lines.push(`): Promise<${result}>;`);
  };
  signature(hasOpts ? `options?: ${optionsType}` : undefined, 'exec?: ExecOptions & { stdio?: "pipe" }', "ExecResult");
  signature(hasOpts ? `options: ${optionsType} | undefined` : undefined, 'exec: ExecOptions & { stdio: "inherit" }', "InheritedResult");
  lines.push(`export async function ${funcName}(`);
  lines.push(`  ${[...params, ...(hasOpts ? [`options?: ${optionsType}`] : []), "exec?: ExecOptions"].join(",\n  ")},`);
  lines.push(`): Promise<ExecResult | InheritedResult> {`);
  if (hasArgs) {
    lines.push("  const positionals: string[] = [];");
    for (const arg of cmd.arguments) {
      const value = propertyAccess("args", toCamelCase(arg.name));
      if (arg.variadic) {
        lines.push(`  if (${value}) positionals.push(...${value}.map(String));`);
      } else {
        lines.push(`  if (${value} !== undefined) positionals.push(String(${value}));`);
      }
    }
  }

  if (hasOpts) {
    lines.push("  const optionArgv: string[] = [];");
    lines.push("  if (options) {");
    for (const opt of cmd.options) {
      const { long, negated, key } = optionFlags(opt);
      const value = propertyAccess("options", key);
      const longFlag = JSON.stringify(long);
      if (negated) {
        lines.push(`    if (${value} !== undefined) optionArgv.push(${value} ? ${longFlag} : ${JSON.stringify(negated)});`);
      } else if (opt.schema?.type === "boolean") {
        lines.push(`    if (${value}) optionArgv.push(${longFlag});`);
      } else if (optionTakesManyValues(opt)) {
        lines.push(`    if (${value} !== undefined) for (const v of ${value}) optionArgv.push(...optionArgs(${longFlag}, String(v)));`);
      } else {
        lines.push(`    if (${value} !== undefined) optionArgv.push(...optionArgs(${longFlag}, String(${value})));`);
      }
    }
    lines.push("  }");
  }

  lines.push("");
  lines.push(`  return runCli(executable, commandArgs(${JSON.stringify(cmd.path)}, ${hasArgs ? "positionals" : "[]"}, ${hasOpts ? "optionArgv" : "[]"}), exec);`);
  lines.push("}");
  lines.push("");
}

function generateSchemas(ctx: NormalizedContext): string {
  const lines: string[] = [];
  lines.push(TS_MARK);
  lines.push("");

  if (!ctx.components.schemas || Object.keys(ctx.components.schemas).length === 0) {
    lines.push("export {};");
    lines.push("");
    return lines.join("\n");
  }

  lines.push("export const schemas = {");
  for (const [name, schema] of Object.entries(ctx.components.schemas)) {
    lines.push(`  ${propertyName(name)}: ${JSON.stringify(schema, null, 2).replace(/\n/g, "\n  ")},`);
  }
  lines.push("} as const;");
  lines.push("");

  for (const cs of ctx.command_sets) {
    for (const cmd of cs.commands) {
      const exitCodes = cmd.exits.map((e) => e.exit_code);
      const constName = identifier(`${toCamelCase(cmd.id)}ExitCodes`, cmd.id);
      lines.push(`export const ${constName} = [${exitCodes.join(", ")}] as const;`);
    }
  }
  lines.push("");

  return lines.join("\n");
}

function generateSchemaType(
  name: string,
  schema: JsonSchema,
  lines: string[],
): void {
  if (schema.allOf) {
    generateAllOfSchemaType(name, schema.allOf, lines);
  } else if (schema.type === "object" && schema.properties) {
    lines.push(`export interface ${name} {`);
    const required = new Set(schema.required ?? []);
    for (const [prop, propSchema] of Object.entries(schema.properties)) {
      const opt = required.has(prop) ? "" : "?";
      const tsType = jsonSchemaToTs(propSchema);
      lines.push(`  ${propertyName(prop)}${opt}: ${tsType};`);
    }
    lines.push("}");
    lines.push("");
  } else if (schema.type === "array" && schema.items) {
    lines.push(`export type ${name} = ${jsonSchemaToTs(schema.items)}[];`);
    lines.push("");
  } else if (schema.enum) {
    const values = schema.enum.map((v) =>
      typeof v === "string" ? JSON.stringify(v) : String(v),
    );
    lines.push(`export type ${name} = ${values.join(" | ")};`);
    lines.push("");
  } else {
    lines.push(`export type ${name} = ${jsonSchemaToTs(schema)};`);
    lines.push("");
  }
}

function generateAllOfSchemaType(
  name: string,
  allOf: JsonSchema[],
  lines: string[],
): void {
  const bases: string[] = [];
  const ownProps = new Map<string, { optional: boolean; tsTypes: string[] }>();

  for (const sub of allOf) {
    if (sub.$ref) {
      bases.push(refToTypeName(sub.$ref));
    } else if (sub.type === "object" && sub.properties) {
      const required = new Set(sub.required ?? []);
      for (const [key, propSchema] of Object.entries(sub.properties)) {
        const tsType = jsonSchemaToTs(propSchema);
        const merged = ownProps.get(key);
        if (!merged) {
          ownProps.set(key, { optional: !required.has(key), tsTypes: [tsType] });
          continue;
        }
        // Every allOf branch has to hold at once, so a property required by
        // any branch is required and differing types intersect.
        merged.optional = merged.optional && !required.has(key);
        if (!merged.tsTypes.includes(tsType)) merged.tsTypes.push(tsType);
      }
    } else {
      bases.push(jsonSchemaToTs(sub));
    }
  }

  if (ownProps.size > 0) {
    const extendsClause = bases.length > 0 ? ` extends ${bases.join(", ")}` : "";
    lines.push(`export interface ${name}${extendsClause} {`);
    for (const [key, prop] of ownProps) {
      const opt = prop.optional ? "?" : "";
      const tsType =
        prop.tsTypes.length === 1
          ? prop.tsTypes[0]
          : prop.tsTypes.map((t) => `(${t})`).join(" & ");
      lines.push(`  ${propertyName(key)}${opt}: ${tsType};`);
    }
    lines.push("}");
    lines.push("");
  } else if (bases.length > 0) {
    lines.push(`export type ${name} = ${bases.join(" & ")};`);
    lines.push("");
  } else {
    lines.push(`export type ${name} = unknown;`);
    lines.push("");
  }
}

function jsonSchemaToTs(schema?: JsonSchema): string {
  return typeToTs(schemaType(schema));
}

/** A type TypeScript writes with `|` or `&`. */
function isCompound(type: TypeExpr): boolean {
  return (
    ((type.kind === "union" || type.kind === "intersection") && type.members.length > 1) ||
    (type.kind === "literals" && type.values.length > 1)
  );
}

function typeToTs(type: TypeExpr): string {
  switch (type.kind) {
    case "unknown":
      return "unknown";
    case "ref":
      return identifier(type.name, type.name);
    case "union":
      return type.members.map(typeToTs).join(" | ");
    case "intersection":
      return type.members.map(typeToTs).join(" & ");
    case "literals":
      return type.values.map((v) => (typeof v === "string" ? JSON.stringify(v) : String(v))).join(" | ");
    case "string":
      return "string";
    case "integer":
    case "number":
      return "number";
    case "boolean":
      return "boolean";
    case "array":
      // An element type of several members is parenthesized: `("a" | "b")[]`.
      return isCompound(type.items) ? `(${typeToTs(type.items)})[]` : `${typeToTs(type.items)}[]`;
    case "object":
      return `{ ${type.fields.map((f) => `${propertyName(f.name)}${f.optional ? "?" : ""}: ${typeToTs(f.type)}`).join("; ")} }`;
    case "map":
      if (type.values === undefined) return "Record<string, unknown>";
      return `Record<string, ${typeToTs(type.values)}>`;
  }
}

function refToTypeName(ref: string): string {
  const parts = ref.split("/");
  const name = parts[parts.length - 1];
  return identifier(name, name);
}

// An id or name as an identifier: its `.`-, `-`- and `_`-separated words
// joined by the same camelCase rule as an option's key.
export function toPascalCase(str: string): string {
  const camel = camelCase(str.replace(/[._]/g, "-"));
  return camel.charAt(0).toUpperCase() + camel.slice(1);
}

export function toCamelCase(str: string): string {
  const camel = camelCase(str.replace(/[._]/g, "-"));
  return camel.charAt(0).toLowerCase() + camel.slice(1);
}

const IDENTIFIER = /^[A-Za-z_$][\w$]*$/;

/** A key as a property name in an object type. */
function propertyName(key: string): string {
  return IDENTIFIER.test(key) ? key : JSON.stringify(key);
}

/** An expression that reads `key` from `object`. */
function propertyAccess(object: string, key: string): string {
  return IDENTIFIER.test(key) ? `${object}.${key}` : `${object}[${JSON.stringify(key)}]`;
}

const JS_RESERVED = new Set([
  "break", "case", "catch", "class", "const", "continue", "debugger",
  "default", "delete", "do", "else", "export", "extends", "false",
  "finally", "for", "function", "if", "import", "in", "instanceof",
  "let", "new", "null", "return", "super", "switch", "this", "throw",
  "true", "try", "typeof", "undefined", "var", "void", "while", "with",
  "yield", "enum", "await", "implements", "interface", "package",
  "private", "protected", "public", "static",
]);

function safeIdentifier(name: string): string {
  const camel = toCamelCase(name);
  return identifier(JS_RESERVED.has(camel) ? `${camel}Arg` : camel, name);
}

/** A TypeScript identifier, Unicode letters included. */
const TS_IDENTIFIER = /^[\p{ID_Start}$_][\p{ID_Continue}$‌‍]*$/u;

/**
 * The name the generated source declares (a type, function, parameter or
 * variable) for a contract name. It is written into the source as code, so a
 * contract name that does not give an identifier fails the generation.
 */
function identifier(name: string, contractName: string): string {
  if (TS_IDENTIFIER.test(name) && !JS_RESERVED.has(name)) return name;
  throw new Error(
    `Cannot generate TypeScript: ${JSON.stringify(contractName)} is not a TypeScript identifier (as ${JSON.stringify(name)})`,
  );
}

/** The prefix of the types generated for a command. */
function commandTypeName(cmd: { id: string }): string {
  return identifier(toPascalCase(cmd.id), cmd.id);
}

// ─── program.ts generator ───────────────────────────────────────

/**
 * A value as a TypeScript literal, laid out as `JSON.stringify(value, null, 2)`
 * lays it out; an integer the behaviors read (a bigint) is written `BigInt(n)`.
 */
function tsLiteral(value: unknown, indent = ""): string {
  if (typeof value === "bigint") return `BigInt(${value})`;
  const inner = indent + "  ";
  if (Array.isArray(value)) {
    return value.length === 0 ? "[]" : `[\n${value.map((v) => inner + tsLiteral(v, inner)).join(",\n")}\n${indent}]`;
  }
  if (value !== null && typeof value === "object") {
    const entries = Object.entries(value).filter(([, v]) => v !== undefined);
    return entries.length === 0
      ? "{}"
      : `{\n${entries.map(([k, v]) => `${inner}${JSON.stringify(k)}: ${tsLiteral(v, inner)}`).join(",\n")}\n${indent}}`;
  }
  return JSON.stringify(value);
}

/**
 * The program: the registration sequence (cli-model.ts) as a
 * literal, the handlers each contract command runs, and the runtime
 * (program-runtime.ts, copied next to the program) that parses an invocation
 * by commander's rules.
 */
function generateProgram(ctx: NormalizedContext, spec: RuntimeSpec): string {
  const lines: string[] = [];
  const hasEffects = spec.policyDefinitions !== undefined;
  const hasExtract = spec.extract !== undefined;

  lines.push(TS_MARK);
  lines.push(hasExtract ? 'import { createProgramRuntime, runExtract } from "./program-runtime.js";' : 'import { createProgramRuntime } from "./program-runtime.js";');
  lines.push('import type { Program, UsageCommand, UsageError } from "./program-runtime.js";');
  lines.push('import type { RuntimeInput } from "./program-runtime.js";');
  if (hasEffects) {
    // The program body only derives policy. commandDefinitions stays internal to
    // policy.ts and reaches consumers through the index.ts re-export.
    lines.push('import { deriveCommandPolicy } from "./policy.js";');
  }
  if (hasExtract) lines.push('import type { ExtractSpec } from "./bc/cli-program.js";');
  lines.push("");
  lines.push("export type { Program, UsageCommand, UsageError };");
  lines.push("");

  // The type of the options each handler receives (one per command id, as CommandHandlers has one handler per id)
  for (const cmd of uniqueCommands(spec)) {
    lines.push(`/** The options the program passes to the ${cmd.id} handler, keyed as the program keys them. */`);
    lines.push(`export type ${handlerOptionsName(commandTypeName(cmd))} = ${handlerOptionsType(cmd.options.map(handlerOptionField))};`);
  }
  lines.push("");

  // Build the CommandHandlers interface
  lines.push("export interface CommandHandlers {");
  for (const cs of ctx.command_sets) {
    for (const cmd of cs.commands) {
      const sig = buildHandlerSignature(ctx, cmd);
      lines.push(`  ${propertyName(toCamelCase(cmd.id))}: ${sig};`);
    }
  }
  lines.push("}");
  lines.push("");
  lines.push("/**");
  lines.push(" * Gives the handlers when the program runs a command, so a program that only writes its version, its help or an");
  lines.push(" * invalid-argument error does not load the modules of its handlers (`async () => (await import(\"./handlers.js\")).handlers`).");
  lines.push(" */");
  lines.push("export type CommandHandlersLoader = () => Promise<CommandHandlers>;");
  lines.push("");

  lines.push("export interface ProgramOptions {");
  lines.push("  /**");
  lines.push("   * Ends an invocation whose arguments the program rejects (an unknown option,");
  lines.push("   * an option without its value, a missing argument, a value outside the");
  lines.push("   * contract's enum or that does not match its pattern, a value that is not an");
  lines.push("   * integer or a number in the range the contract declares, a required option");
  lines.push("   * left out, a broken constraint, a file that must exist and does not): writes");
  lines.push("   * what the contract declares for invalid arguments and returns the exit code.");
  lines.push("   * The program then writes nothing of its own.");
  lines.push("   * Without it, the program writes the error's message and exits 1.");
  lines.push("   */");
  lines.push("  onUsageError?: (error: UsageError, command: UsageCommand) => number;");
  lines.push("}");
  lines.push("");

  const {commands: registrations, args, options} = spec.registrations;
  const input = {
    positional: options.some(o => o.shadowedAt >= 0),
    commands: registrations,
    args: args.map(({ numeric, ...arg }) => arg),
    options: options.map(({ short, long, numeric, ...option }) => option),
    nodes: spec.nodes,
    global: spec.global,
  };
  lines.push(`const INPUT: RuntimeInput = ${tsLiteral(input)};`);
  lines.push("");

  // The handlers' exit codes the contract declares, by command id (one entry per id, the last wins).
  const commands = uniqueCommands(spec);
  lines.push("// The exit codes the contract declares for each command.");
  lines.push("const EXIT_CODES: Record<string, readonly number[]> = {");
  for (const cmd of commands) lines.push(`  ${JSON.stringify(cmd.id)}: ${JSON.stringify(cmd.exitCodes)},`);
  lines.push("};");
  lines.push("");

  // The exits the contract declares, and whether each declares what the command writes to stdout.
  lines.push("/** The exits the contract declares for each command, and whether each declares stdout. */");
  lines.push("export const DECLARED_EXITS: Readonly<Record<string, ReadonlyArray<{ code: number; stdout: boolean; stderr: boolean; stderrFormat: string }>>> = {");
  for (const cmd of commands) lines.push(`  ${JSON.stringify(cmd.id)}: ${JSON.stringify(cmd.declaredExits)},`);
  lines.push("};");
  lines.push("");

  if (spec.extract) {
    lines.push("// The output of the built-in extract command, computed from the embedded contract.");
    lines.push(`const EXTRACT_SPEC: ExtractSpec = ${JSON.stringify(spec.extract, null, 2)};`);
    lines.push("");
  }

  lines.push("/**");
  lines.push(" * Creates the program. `handlers` are the handlers, or a loader that gives them: the loader is called when the program");
  lines.push(" * runs a command, once for the program (a failure of the loader is that of the command, and of every later one).");
  lines.push(" */");
  lines.push("export function createProgram(");
  lines.push("  handlers: CommandHandlers | CommandHandlersLoader,");
  lines.push("  version: string,");
  lines.push("  options: ProgramOptions = {},");
  lines.push("): Program {");
  lines.push("  let loaded: Promise<CommandHandlers> | undefined;");
  lines.push("  const handlersOf = (): Promise<CommandHandlers> => (loaded ??= typeof handlers === \"function\" ? handlers() : Promise.resolve(handlers));");
  lines.push("  return createProgramRuntime(INPUT, version, {");
  lines.push("    exitCodes: EXIT_CODES,");
  // Underscore keeps an unread parameter out of the way of the consumer's noUnusedParameters.
  const argsParam = commands.some((cmd) => cmd.arguments.length > 0) ? "args" : "_args";
  lines.push(`    command: async (commandId, ${argsParam}, opts, globals) => {`);
  lines.push("      const handlers = await handlersOf();");
  lines.push("      switch (commandId) {");
  for (const cmd of commands) {
    const key = toCamelCase(cmd.id);
    const call = [
      ...cmd.arguments.map((arg, i) => {
        const type = arg.variadic ? "string[]" : arg.required ? "string" : "string | undefined";
        return `args[${i}] as ${type}`;
      }),
      `opts as Parameters<CommandHandlers[${JSON.stringify(key)}]>[${cmd.arguments.length}]`,
      `globals as Parameters<CommandHandlers[${JSON.stringify(key)}]>[${cmd.arguments.length + 1}]`,
    ];
    lines.push(`        case ${JSON.stringify(cmd.id)}:`);
    lines.push(`          return ${propertyAccess("handlers", key)}(${call.join(", ")});`);
  }
  lines.push("        default:");
  lines.push("          throw new Error(`Unknown command: ${commandId}`);");
  lines.push("      }");
  lines.push("    },");
  if (hasEffects) {
    lines.push("    introspect: (commandId, globals) => {");
    lines.push("      console.log(JSON.stringify(deriveCommandPolicy(commandId, globals), null, 2));");
    lines.push("    },");
  }
  if (hasExtract) {
    lines.push("    extract: async (args, opts) => {");
    lines.push("      runExtract(EXTRACT_SPEC, args, opts);");
    lines.push("    },");
  }
  lines.push("    ...(options.onUsageError ? { onUsageError: options.onUsageError } : {}),");
  lines.push("  });");
  lines.push("}");
  lines.push("");

  return lines.join("\n");
}

function buildHandlerSignature(ctx: NormalizedContext, cmd: NormalizedCommand): string {
  const params: string[] = [];

  // commander rejects an invocation that leaves out a required argument before
  // the action runs, so only an optional one can arrive undefined.
  for (const arg of cmd.arguments) {
    const type = arg.variadic ? "string[]" : arg.required ? "string" : "string | undefined";
    params.push(`${safeIdentifier(arg.name)}: ${type}`);
  }

  const own = commandOptions(ctx, cmd);
  params.push(`options: ${handlerOptionsName(commandTypeName(cmd))}`);
  params.push(`parentOpts: ${handlerOptionsType(handlerGlobalFields(ctx, own))}`);

  const isLlm = commandIsLlmPowered(cmd);
  const returnType = isLlm ? "Promise<void | string>" : "Promise<void>";
  return `(${params.join(", ")}) => ${returnType}`;
}

/** An option's field in what a handler receives: its key, the type of its value, and whether it always has one. */
interface HandlerField {
  key: string;
  type: string;
  present: boolean;
}

/** The type of the option values a handler receives, from their fields. */
function handlerOptionsType(fields: HandlerField[]): string {
  return fields.length === 0
    ? "Record<string, never>"
    : `{ ${fields.map((f) => `${propertyName(f.key)}${f.present ? "" : "?"}: ${f.type}`).join("; ")} }`;
}

/** The TypeScript type of each value a handler receives for an option (runtime-spec.ts handlerOptionType). */
const HANDLER_OPTION_TS: Record<HandlerOptionType, string> = { boolean: "boolean", string: "string", strings: "string[]" };

/** An option's field in what a handler receives (runtime-spec.ts handlerOptionSpec). */
function handlerOptionField(o: HandlerOptionSpec): HandlerField {
  return { key: o.key, type: HANDLER_OPTION_TS[o.type], present: o.present };
}

/**
 * The fields of a handler's second parameter: the option values of the command
 * and its ancestors, which are the program's global options and the command's
 * own options (`own`). An ancestor's value of a key replaces the command's, so
 * a key both have holds the global option's value, or the command's when the
 * global option has none.
 */
function handlerGlobalFields(ctx: NormalizedContext, own: NormalizedOption[]): HandlerField[] {
  const globals = registeredGlobalOptions(ctx).map((o) => handlerOptionField(handlerOptionSpec(o)));
  const ownFields = own.map((o) => handlerOptionField(handlerOptionSpec(o)));
  return [
    ...globals.map((g): HandlerField => {
      const shadowed = ownFields.find((f) => f.key === g.key);
      return shadowed === undefined || g.present
        ? g
        : { key: g.key, type: g.type === shadowed.type ? g.type : `${g.type} | ${shadowed.type}`, present: shadowed.present };
    }),
    ...ownFields.filter((f) => !globals.some((g) => g.key === f.key)),
  ];
}


// <runtime-sources> (esbuild.bundle.mjs replaces what is between these markers with the files themselves)
const __dirname = dirname(fileURLToPath(import.meta.url));

/**
 * The files under src/ copied next to the generated files, by path: the command wrappers' arguments, the
 * runtimes, and the behaviors they call with the runtime those import (src/bc/).
 */
function runtimeSources(): Record<string, string> {
  const src = resolve(__dirname, "..", "..", "src");
  const bcDir = resolve(src, "bc");
  const bc = readdirSync(bcDir, { recursive: true, encoding: "utf-8" })
    .filter((path) => statSync(resolve(bcDir, path)).isFile())
    .map((path) => `bc/${path.split(sep).join("/")}`);
  return Object.fromEntries(
    ["cli-argv.ts", "policy-leaf.ts", "program-runtime.ts", ...bc].map((path) => [path, readFileSync(resolve(src, path), "utf-8")]),
  );
}
// </runtime-sources>

function generatePolicyModule(ctx: NormalizedContext): string {
  const lines: string[] = [];
  lines.push(TS_MARK);
  lines.push('import { introspectCommand } from "./policy-leaf.js";');
  lines.push('import type { DerivedPolicy, IntrospectionResult, PolicyDefinition } from "./policy-leaf.js";');
  lines.push("");
  lines.push("export type { DerivedPolicy, IntrospectionResult, PolicyDefinition };");
  lines.push("");

  lines.push("// The part of each command's contract its policy is derived from.");
  lines.push("export const commandDefinitions: Readonly<Record<string, PolicyDefinition>> = {");
  for (const [id, cmdDef] of buildPolicyDefinitions(ctx)) {
    lines.push(`  ${JSON.stringify(id)}: ${JSON.stringify(cmdDef)},`);
  }
  lines.push("};");
  lines.push("");

  lines.push(
    "export function deriveCommandPolicy(",
  );
  lines.push("  command_id: string,");
  lines.push("  optionValues: Record<string, unknown>,");
  lines.push("): IntrospectionResult {");
  lines.push("  const def = commandDefinitions[command_id];");
  lines.push('  if (!def) throw new Error(`Unknown command: ${command_id}`);');
  lines.push("  return introspectCommand(command_id, def, optionValues);");
  lines.push("}");
  lines.push("");

  return lines.join("\n");
}

// ─── contract.ts generator ──────────────────────────────────────

function generateContractModule(
  ctx: NormalizedContext,
  contractYaml: string,
): string {
  const jsonDoc = buildContractJson(ctx, contractYaml);
  const jsonStr = JSON.stringify(jsonDoc, null, 2);

  const lines: string[] = [];
  lines.push(TS_MARK);
  lines.push("// Embedded contract for the extract subcommand.");
  lines.push("");
  lines.push(`export const CONTRACT_YAML: string = ${JSON.stringify(contractYaml)};`);
  lines.push("");
  lines.push(`export const CONTRACT_JSON_STR: string = ${JSON.stringify(jsonStr)};`);
  lines.push("");
  return lines.join("\n");
}

function buildContractJson(
  _ctx: NormalizedContext,
  contractYaml: string,
): Record<string, unknown> {
  return contractDocument(contractYaml);
}
