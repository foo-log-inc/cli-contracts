import type { NormalizedContext } from "../generated/contract-types.js";
import { CODE_GENERATED_MARK } from "../generation-mark.js";
import { buildRuntimeSpec, handlerOptionsName, uniqueCommands, type RuntimeSpec, type SpecCommand } from "./runtime-spec.js";
import { toCamelCase, toPascalCase } from "./typescript.js";
import { buildTypeModel, type Field, type TypeExpr, type TypeModel } from "./type-model.js";

// 共通の登録列・検査用の定義と Python のハンドラーを接続する。

export interface PythonGeneratorOptions {
  contractYaml?: string;
}

const PYTHON_KEYWORDS = new Set([
  "False", "None", "True", "and", "as", "assert", "async", "await", "break", "class", "continue",
  "def", "del", "elif", "else", "except", "finally", "for", "from", "global", "if", "import", "in",
  "is", "lambda", "nonlocal", "not", "or", "pass", "raise", "return", "try", "while", "with", "yield",
]);

const PYTHON_IDENTIFIER = /^[\p{XID_Start}_][\p{XID_Continue}]*$/u;

function pythonIdentifier(name: string, contractName: string): string {
  if (!PYTHON_IDENTIFIER.test(name)) {
    throw new Error(
      `Cannot generate Python: ${JSON.stringify(contractName)} is not a Python identifier (as ${JSON.stringify(name)})`,
    );
  }
  return PYTHON_KEYWORDS.has(name) ? `${name}_` : name;
}

/** The snake_case Python name of a contract id or argument name. */
export function pythonSnake(name: string): string {
  return pythonIdentifier(toCamelCase(name).replace(/\p{Lu}/gu, (c) => `_${c.toLowerCase()}`), name);
}

/** The Python type name of a contract id. */
export function pythonType(name: string): string {
  return pythonIdentifier(toPascalCase(name), name);
}

/** A Python string literal. JSON's escapes are Python's. */
export function pythonString(s: string): string {
  return JSON.stringify(s);
}

/** A value of the typed inputs of the behaviors (the policy definitions, the extract spec) as a Python literal: dicts, lists and plain numbers. */
function pythonPlain(v: unknown): string {
  if (v === null || v === undefined) return "None";
  if (typeof v === "boolean") return v ? "True" : "False";
  if (typeof v === "number" || typeof v === "bigint") return String(v);
  if (typeof v === "string") return pythonString(v);
  if (Array.isArray(v)) return `[${v.map(pythonPlain).join(", ")}]`;
  const entries = Object.entries(v as Record<string, unknown>).filter(([, value]) => value !== undefined);
  return `{${entries.map(([k, value]) => `${pythonString(k)}: ${pythonPlain(value)}`).join(", ")}}`;
}

function pythonStrings(items: string[]): string {
  return `[${items.map(pythonString).join(", ")}]`;
}

const HEADER = `# ${CODE_GENERATED_MARK}\n`;

function handlerOptionsType(cmd: SpecCommand): string {
  return handlerOptionsName(pythonType(cmd.id));
}

function handlerOptionType(type: SpecCommand["options"][number]["type"]): string {
  return type === "boolean" ? "bool" : type === "strings" ? "List[str]" : "str";
}

export function pythonHandlerSignature(cmd: SpecCommand, optionsPrefix = ""): string {
  const params = ["self"];
  for (const arg of cmd.arguments) {
    const type = arg.variadic ? "List[str]" : arg.required ? "str" : "Optional[str]";
    params.push(`${pythonSnake(arg.name)}: ${type}`);
  }
  params.push(`options: ${optionsPrefix}${handlerOptionsType(cmd)}`, "parent_opts: Dict[str, Any]");
  const returns = cmd.llm ? "Union[int, str, Tuple[int, Optional[str]], None]" : "Optional[int]";
  return `def ${pythonSnake(cmd.id)}(${params.join(", ")}) -> ${returns}`;
}

function dispatchCall(cmd: SpecCommand): string {
  const args = cmd.arguments.map((_, i) => `inv.args[${i}]`);
  args.push("dict(inv.opts)", "inv.globals");
  return `handlers.${pythonSnake(cmd.id)}(${args.join(", ")})`;
}

function generateProgram(spec: RuntimeSpec): string {
  const commands = uniqueCommands(spec);
  const lines: string[] = [
    HEADER,
    "from __future__ import annotations",
    "",
    "from typing import IO, Any, Callable, Dict, List, Optional, Tuple, Union",
    "",
    "from typing import Protocol, TypedDict",
    "",
    "import cli_contracts_runtime as rt",
    "",
  ];
  if (spec.policyDefinitions) lines.push("from .policy import COMMAND_DEFINITIONS", "");

  for (const cmd of commands) {
    lines.push(`# The options the program passes to the ${cmd.id} handler, as given, keyed as the program keys them.`);
    const fields = cmd.options.map((opt) => `${pythonString(opt.key)}: ${handlerOptionType(opt.type)}`);
    lines.push(`${handlerOptionsType(cmd)} = TypedDict(${pythonString(handlerOptionsType(cmd))}, {${fields.join(", ")}}, total=False)`, "");
  }
  lines.push("");

  lines.push("class CommandHandlers(Protocol):");
  lines.push('    """Runs the contract\'s commands. A handler returns the exit code (None for 0);');
  lines.push("    a command that takes --adapter may return the prompt it built instead, or");
  lines.push('    both as (exit code, prompt); the program writes the prompt with --show-prompt."""');
  for (const cmd of commands) {
    lines.push("", `    ${pythonHandlerSignature(cmd)}:`, "        ...");
  }
  lines.push("", "");

  lines.push("def create_program(");
  lines.push("    handlers: CommandHandlers,");
  lines.push("    version: str,");
  lines.push("    on_usage_error: Optional[Callable[[rt.UsageError, rt.Command, IO[str]], int]] = None,");
  lines.push(") -> rt.Program:");
  lines.push('    """Creates the program. ``version`` is what --version writes. ``on_usage_error``');
  lines.push("    ends an invocation the program rejects: it writes what the contract declares");
  lines.push("    for invalid arguments to the stderr it is given (the one the program writes");
  lines.push("    its errors to) and returns the exit code; without it, the program writes the");
  lines.push('    error\'s message and exits 1."""');
  lines.push("");
  lines.push("    def dispatch(command_id: str, inv: rt.Invocation) -> rt.Outcome:");
  commands.forEach((cmd, i) => {
    lines.push(`        ${i === 0 ? "if" : "elif"} command_id == ${pythonString(cmd.id)}:`);
    lines.push(`            return rt.outcome(${dispatchCall(cmd)})`);
  });
  lines.push('        raise KeyError(command_id)');
  lines.push("");
  lines.push("    return rt.Program(");
  lines.push("        _nodes(),");
  lines.push(`        ${pythonPlain(spec.global)},`);
  lines.push(`        ${pythonPlain(spec.registrations)},`);
  lines.push("        version,");
  lines.push("        dispatch,");
  lines.push("        on_usage_error,");
  lines.push(`        ${spec.policyDefinitions ? "COMMAND_DEFINITIONS" : "None"},`);
  lines.push(`        ${spec.extract ? "_extract_spec()" : "None"},`);
  lines.push("    )", "", "");

  lines.push("def _nodes() -> List[Dict[str, Any]]:");
  lines.push(`    """契約検査用の定義を登録順に返す。"""`);
  lines.push(`    return ${pythonPlain(spec.nodes)}`);
  lines.push("");

  if (spec.extract) {
    lines.push("", "def _extract_spec() -> Dict[str, Any]:");
    lines.push(`    return ${pythonPlain(spec.extract)}`, "");
  }
  return lines.filter((line, i, all) => !(line === "" && all[i - 1] === "" && all[i - 2] === "")).join("\n");
}

function generatePolicy(spec: RuntimeSpec): string {
  const lines = [HEADER, "from __future__ import annotations", "", "from typing import Any, Dict", "", "import cli_contracts_runtime as rt", ""];
  lines.push("# By command id, the part of each command's contract its policy is derived from.");
  lines.push("COMMAND_DEFINITIONS: Dict[str, Any] = {");
  for (const [id, def] of spec.policyDefinitions!) lines.push(`    ${pythonString(id)}: ${pythonPlain(def)},`);
  lines.push("}", "", "");
  lines.push("def derive_command_policy(command_id: str, option_values: Dict[str, Any]) -> Dict[str, Any]:");
  lines.push('    """Derives a command\'s policy from its option values, keyed as the program');
  lines.push('    keys them (dry-run -> dryRun)."""');
  lines.push("    if command_id not in COMMAND_DEFINITIONS:");
  lines.push('        raise ValueError(f"Unknown command: {command_id}")');
  lines.push("    return rt.introspect(command_id, COMMAND_DEFINITIONS[command_id], option_values)");
  lines.push("");
  return lines.join("\n");
}

function generateContract(spec: RuntimeSpec): string {
  return [
    HEADER,
    "# The contract the program was generated from.",
    `CONTRACT_YAML = ${pythonString(spec.contract!.yaml)}`,
    "",
    "# The contract as JSON.",
    `CONTRACT_JSON = ${pythonString(spec.contract!.json)}`,
    "",
  ].join("\n");
}

export function generatePython(ctx: NormalizedContext, options: PythonGeneratorOptions = {}): Record<string, string> {
  const spec = buildRuntimeSpec(ctx, options.contractYaml);
  const model = buildTypeModel(ctx);
  const output: Record<string, string> = {
    "program.py": generateProgram(spec),
    "types.py": generatePythonTypes(model),
    "commands.py": generatePythonCommands(model),
    "schemas.py": generatePythonSchemas(model),
  };
  const exports = [
    "from .program import CommandHandlers, create_program",
    "from .types import *  # noqa: F401,F403",
    "from .commands import *  # noqa: F401,F403",
    "from .schemas import *  # noqa: F401,F403",
  ];
  if (spec.policyDefinitions) {
    output["policy.py"] = generatePolicy(spec);
    exports.push("from .policy import COMMAND_DEFINITIONS, derive_command_policy");
  }
  if (spec.contract) {
    output["contract.py"] = generateContract(spec);
    exports.push("from .contract import CONTRACT_JSON, CONTRACT_YAML");
  }
  output["__init__.py"] = [HEADER, ...exports, ""].join("\n");
  return output;
}

// ─── types.py, commands.py, schemas.py ──────────────────────────────

/** A Python literal for an enum value. */
function pythonLiteralValue(v: unknown): string {
  return v === null ? "None" : typeof v === "string" ? pythonString(v) : typeof v === "boolean" ? (v ? "True" : "False") : String(v);
}

/** The Python type of a type expression; a component is a forward reference. */
function pythonTypeOf(type: TypeExpr): string {
  switch (type.kind) {
    case "string":
      return "str";
    case "integer":
      return "int";
    case "number":
      return "float";
    case "boolean":
      return "bool";
    case "ref":
      return pythonString(pythonType(type.name));
    case "literals":
      return type.values.length === 0 ? "Any" : `Literal[${type.values.map(pythonLiteralValue).join(", ")}]`;
    case "union":
      return type.members.length === 0 ? "Any" : `Union[${type.members.map(pythonTypeOf).join(", ")}]`;
    case "array":
      return `List[${pythonTypeOf(type.items)}]`;
    case "map":
      return "Dict[str, Any]";
    default:
      return "Any";
  }
}

function typedDict(name: string, fields: Field[]): string {
  const entries = fields.map((f) => {
    const t = pythonTypeOf(f.type);
    return `${pythonString(f.name)}: ${f.optional ? `NotRequired[${t}]` : t}`;
  });
  return `${name} = TypedDict(${pythonString(name)}, {${entries.join(", ")}})`;
}

function generatePythonTypes(model: TypeModel): string {
  const lines: string[] = [
    HEADER,
    "from typing import Any, Dict, List, Literal, TypedDict, Union  # noqa: F401",
    "",
    "from cli_contracts_runtime import NotRequired  # noqa: F401",
    "",
  ];
  for (const decl of model.decls) {
    const name = pythonType(decl.name);
    if (decl.kind === "record") lines.push(typedDict(name, decl.fields));
    else if (decl.kind === "enum") lines.push(`${name} = Literal[${decl.values.map(pythonString).join(", ")}]`);
    else lines.push(`${name} = ${pythonTypeOf(decl.type)}`);
  }
  for (const cmd of model.commands) {
    const prefix = pythonType(cmd.id);
    lines.push("", `# ${cmd.id}`);
    if (cmd.arguments.length > 0) lines.push(typedDict(`${prefix}Args`, cmd.arguments.map((a) => ({ ...a, optional: a.optional && !a.variadic }))));
    if (cmd.options.length > 0) lines.push(typedDict(`${prefix}Options`, cmd.options.map((o) => ({ ...o, optional: true }))));
    lines.push(`${prefix}ExitCode = Literal[${cmd.exitCodes.join(", ")}]`);
    const variants: string[] = [];
    for (const exit of cmd.exits) {
      const variant = `${prefix}Exit${exit.code}`;
      const fields: Field[] = [{ name: "exitCode", optional: false, type: { kind: "literals", values: [exit.code] } }];
      if (exit.stdout) fields.push({ name: "stdout", optional: exit.stdout.optional, type: exit.stdout.type });
      if (exit.stderr) fields.push({ name: "stderr", optional: exit.stderr.optional, type: exit.stderr.type });
      lines.push(typedDict(variant, fields));
      variants.push(pythonString(variant));
    }
    lines.push(`${prefix}ExitResult = Union[${variants.join(", ")}]`);
  }
  lines.push("");
  return lines.join("\n");
}

function generatePythonCommands(model: TypeModel): string {
  const lines: string[] = [
    HEADER,
    "from __future__ import annotations",
    "",
    "from typing import List, Optional",
    "",
    "import cli_contracts_runtime as rt",
    "",
    "from .types import *  # noqa: F401,F403",
    "",
  ];
  for (const cmd of model.commands) {
    const prefix = pythonType(cmd.id);
    const params = ["executable: str"];
    if (cmd.arguments.length > 0) params.push(`args: ${prefix}Args`);
    if (cmd.options.length > 0) params.push(`options: Optional[${prefix}Options] = None`);
    params.push("exec_options: Optional[rt.ExecOptions] = None");
    lines.push("", `def ${pythonSnake(cmd.fullId)}(${params.join(", ")}) -> rt.ExecResult:`);
    lines.push(`    """Runs ${cmd.id} with the arguments and options given, as exec_options sets."""`);
    lines.push("    positionals: List[str] = []", "    option_argv: List[str] = []");
    for (const arg of cmd.arguments) {
      const key = pythonString(arg.name);
      if (arg.variadic) lines.push(`    if args.get(${key}) is not None:`, `        positionals.extend(args[${key}])`);
      else lines.push(`    if ${key} in args:`, `        positionals.append(rt.arg_string(args[${key}]))`);
    }
    if (cmd.options.length > 0) {
      lines.push("    if options:");
      for (const opt of cmd.options) {
        const key = pythonString(opt.name);
        if (opt.negated !== undefined) {
          lines.push(`        if ${key} in options:`, `            option_argv.append(${pythonString(opt.long)} if options[${key}] else ${pythonString(opt.negated)})`);
        } else if (opt.boolean) {
          lines.push(`        if options.get(${key}):`, `            option_argv.append(${pythonString(opt.long)})`);
        } else if (opt.repeatable) {
          lines.push(`        for v in options.get(${key}) or []:`, `            option_argv.extend(rt.option_args(${pythonString(opt.long)}, rt.arg_string(v)))`);
        } else {
          lines.push(`        if ${key} in options:`, `            option_argv.extend(rt.option_args(${pythonString(opt.long)}, rt.arg_string(options[${key}])))`);
        }
      }
    }
    lines.push(`    return rt.exec_cli(executable, rt.command_args([${cmd.path.map(pythonString).join(", ")}], positionals, option_argv), exec_options)`, "");
  }
  return lines.join("\n");
}

function generatePythonSchemas(model: TypeModel): string {
  const lines: string[] = [HEADER, "from typing import Any, Dict", ""];
  lines.push("# The components' JSON Schemas, by name.");
  lines.push(`SCHEMAS: Dict[str, Any] = {${model.schemas.map(([n, s]) => `${pythonString(n)}: ${pythonJsonValue(s)}`).join(", ")}}`, "");
  for (const cmd of model.commands) {
    lines.push(`# The exit codes ${cmd.id} declares.`);
    lines.push(`${pythonSnake(cmd.id).replace(/_$/, "").toUpperCase()}_EXIT_CODES = (${cmd.exitCodes.join(", ")}${cmd.exitCodes.length === 1 ? "," : ""})`, "");
  }
  return lines.join("\n");
}

/** A JSON value as a plain Python literal (numbers as numbers). */
export function pythonJsonValue(v: unknown): string {
  if (v === null || v === undefined) return "None";
  if (typeof v === "boolean") return v ? "True" : "False";
  if (typeof v === "number") return Number.isFinite(v) ? JSON.stringify(v) : "None";
  if (typeof v === "string") return pythonString(v);
  if (Array.isArray(v)) return `[${v.map(pythonJsonValue).join(", ")}]`;
  return `{${Object.entries(v as Record<string, unknown>).map(([k, x]) => `${pythonString(k)}: ${pythonJsonValue(x)}`).join(", ")}}`;
}
