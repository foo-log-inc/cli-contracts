import { readFile, readdir } from "node:fs/promises";
import { resolve, join, dirname } from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { parseContractFile, parseSingleDocument, resolveRefs } from "../contract-source.js";
import { normalizeContract } from "../normalizer.js";
import { commandArgs, optionArgs } from "../cli-argv.js";
import { optionFlags } from "../option-flags.js";
import { programCommand } from "../program-options.js";
import { assertDeclaredKeys } from "./test-case-keys.js";
import { InvalidArgsError } from "./invalid-args.js";
import type { CliContractsDocument, ExecutionProfile, NormalizedContext } from "../generated/contract-types.js";

const execFileAsync = promisify(execFile);

export interface ContractTestCase {
  id: string;
  commandSet: string;
  command: string;
  profile?: string;
  args?: Record<string, unknown>;
  options?: Record<string, unknown>;
  /** The arguments after the profile's command, given as they are (the command's path included), in place of `args` and `options`. */
  argv?: string[];
  stdin?: string;
  expect: {
    exitCode: number;
    stdout?: StreamExpectation;
    stderr?: StreamExpectation;
  };
}

/** What a case expects of what a stream (stdout or stderr) writes. */
interface StreamExpectation {
  matchesSchema?: string;
  contains?: string;
  absent?: boolean;
}

export interface ContractViolation {
  type: string;
  message: string;
  expected?: unknown;
  actual?: unknown;
}

export interface TestCaseResult {
  id: string;
  status: "passed" | "failed" | "skipped";
  durationMs?: number;
  violations?: ContractViolation[];
}

export interface TestResult {
  total: number;
  passed: number;
  failed: number;
  skipped: number;
  durationMs: number;
  cases: TestCaseResult[];
}

export interface TestOptions {
  profile?: string;
  caseIds?: string[];
  casesDir?: string;
  /** How long a case may run, in milliseconds; 30000 when not given. */
  timeoutMs?: number;
  bail?: boolean;
  env?: Record<string, string>;
  executionProfiles?: Record<string, ExecutionProfile>;
  contractFile?: string;
}

/** A contract file as the test cases read it. */
interface LoadedContract {
  doc: CliContractsDocument;
  ctx: NormalizedContext;
}

export async function runContractTests(
  contractFiles: string[],
  options: TestOptions = {},
): Promise<TestResult> {
  const startTime = Date.now();
  if (options.profile !== undefined && !Object.hasOwn(options.executionProfiles ?? {}, options.profile)) {
    throw new InvalidArgsError("INVALID_ARGS", `The config declares no execution profile ${JSON.stringify(options.profile)}`);
  }
  const casesDir = resolve(options.casesDir ?? "tests/cli-contracts");
  const cases = await loadTestCases(casesDir);
  const unknownCases = (options.caseIds ?? []).filter((id) => !cases.some((c) => c.id === id));
  if (unknownCases.length > 0) {
    throw new InvalidArgsError("INVALID_ARGS", `No test case in ${casesDir} has the ID ${unknownCases.map((id) => JSON.stringify(id)).join(", ")}`);
  }

  const filteredCases = options.caseIds
    ? cases.filter((c) => options.caseIds!.includes(c.id))
    : cases;

  const contracts: LoadedContract[] = [];
  for (const file of contractFiles) {
    const contractPath = resolve(file);
    const doc = resolveRefs(await parseContractFile(contractPath), { basePath: dirname(contractPath) });
    contracts.push({ doc, ctx: await normalizeContract(doc) });
  }

  const results: TestCaseResult[] = [];
  let passed = 0;
  let failed = 0;
  let skipped = 0;

  for (const testCase of filteredCases) {
    if (options.bail && failed > 0) {
      results.push({ id: testCase.id, status: "skipped" });
      skipped++;
      continue;
    }

    // The contract file that declares the case's command set.
    const contract = contracts.find((c) => c.ctx.command_sets.some((cs) => cs.id === testCase.commandSet));
    const result = await executeTestCase(testCase, contract, options);
    results.push(result);

    if (result.status === "passed") passed++;
    else if (result.status === "failed") failed++;
    else skipped++;
  }

  return {
    total: filteredCases.length,
    passed,
    failed,
    skipped,
    durationMs: Date.now() - startTime,
    cases: results,
  };
}

async function loadTestCases(casesDir: string): Promise<ContractTestCase[]> {
  let files: string[];
  try {
    files = await readdir(casesDir);
  } catch {
    return [];
  }

  const cases: ContractTestCase[] = [];
  for (const file of files.filter((f) => f.endsWith(".yaml") || f.endsWith(".yml"))) {
    const path = join(casesDir, file);
    const content = await readFile(path, "utf-8");
    const testCase = parseSingleDocument(content, path) as ContractTestCase;
    assertDeclaredKeys(testCase, path);
    cases.push(testCase);
  }
  return cases;
}

/** The arguments a case writes out in `argv`. */
function writtenArgv({ id, argv, args, options }: ContractTestCase): string[] {
  if (args !== undefined || options !== undefined) {
    throw new Error(`Test case "${id}": argv is not given with args or options`);
  }
  if (!Array.isArray(argv) || !argv.every((item) => typeof item === "string")) {
    throw new Error(`Test case "${id}": argv is a list of strings`);
  }
  return argv;
}

async function executeTestCase(
  testCase: ContractTestCase,
  contract: LoadedContract | undefined,
  options: TestOptions,
): Promise<TestCaseResult> {
  const doc = contract?.doc;
  const startTime = Date.now();
  const violations: ContractViolation[] = [];

  const profileName = testCase.profile ?? options.profile ?? "local";
  const profile = options.executionProfiles?.[profileName];

  if (!profile) {
    return {
      id: testCase.id,
      status: "skipped",
      durationMs: Date.now() - startTime,
      violations: [{
        type: "exit_code_mismatch",
        message: `Execution profile "${profileName}" not found`,
      }],
    };
  }

  const csProfile = profile.command_sets[testCase.commandSet];
  if (!csProfile) {
    return {
      id: testCase.id,
      status: "skipped",
      durationMs: Date.now() - startTime,
      violations: [{
        type: "exit_code_mismatch",
        message: `Command set "${testCase.commandSet}" not found in profile "${profileName}"`,
      }],
    };
  }

  const cmdParts = csProfile.command.split(/\s+/);
  const executable = cmdParts[0];
  const baseArgs = cmdParts.slice(1);

  const command = contract && programCommand(contract.ctx, testCase.commandSet, testCase.command);
  if (!command) {
    throw new Error(
      `Test case "${testCase.id}": command "${testCase.command}" is not declared for ${testCase.commandSet}`,
    );
  }
  const positionals: string[] = [];
  const optionArgv: string[] = [];

  // An array (a variadic argument, a repeatable option) is given one item at a time.
  const items = (val: unknown): string[] => (Array.isArray(val) ? val : [val]).map(String);

  if (testCase.args) {
    for (const key of Object.keys(testCase.args)) {
      if (!command.arguments.some((a) => a.name === key)) {
        throw new Error(
          `Test case "${testCase.id}": argument "${key}" is not declared for ${testCase.commandSet}.${testCase.command}`,
        );
      }
    }
    // The arguments in the order the command declares them, as the generated program reads them.
    for (const { name } of command.arguments) {
      if (Object.hasOwn(testCase.args, name)) positionals.push(...items(testCase.args[name]));
    }
  }

  if (testCase.options) {
    for (const [key, val] of Object.entries(testCase.options)) {
      const definition = command.options.find((o) => o.name === key);
      if (!definition) {
        throw new Error(
          `Test case "${testCase.id}": option "${key}" is not declared for ${testCase.commandSet}.${testCase.command}`,
        );
      }
      const { long, negated } = optionFlags(definition);
      if (definition.schema?.type === "boolean") {
        if (val) optionArgv.push(long);
        else if (negated) optionArgv.push(negated);
      } else {
        for (const item of items(val)) optionArgv.push(...optionArgs(long, item));
      }
    }
  }
  const allArgs = [...baseArgs, ...(testCase.argv === undefined ? commandArgs(command.path, positionals, optionArgv) : writtenArgv(testCase))];

  let stdout = "";
  let stderr = "";
  let exitCode: number | undefined;
  /** Why the command has no exit code: it could not be started, did not end in time, or was ended by a signal. */
  let noExit: string | undefined;
  const timeoutMs = options.timeoutMs ?? 30000;

  try {
    const running = execFileAsync(executable, allArgs, {
      timeout: timeoutMs,
      env: { ...process.env, ...options.env },
      maxBuffer: Infinity,
    });
    // The case's stdin, or none: the command reads it to its end. The command
    // may end without reading all of its input (EPIPE): what the case checks is
    // how it ended and what it wrote.
    const input = running.child.stdin!;
    input.on("error", () => {});
    input.end(testCase.stdin);
    const result = await running;
    stdout = result.stdout;
    stderr = result.stderr;
    // A command that ends with an exit code once the timeout asked it to end did not end in time.
    if (running.child.killed) noExit = `did not end within ${timeoutMs} ms`;
    else exitCode = 0;
  } catch (err: unknown) {
    const e = err as { code?: number | string | null; signal?: string | null; killed?: boolean; message?: string; stdout?: string; stderr?: string };
    stdout = e.stdout ?? "";
    stderr = e.stderr ?? "";
    if (e.killed) noExit = `did not end within ${timeoutMs} ms`;
    else if (typeof e.code === "number") exitCode = e.code;
    else if (e.signal) noExit = `was ended by the signal ${e.signal}`;
    else noExit = `could not be started (${typeof e.code === "string" ? e.code : e.message})`;
  }

  if (noExit !== undefined) {
    violations.push({
      type: "exit_code_mismatch",
      message: `Expected exit code ${testCase.expect.exitCode}, but the command ${noExit}`,
      expected: testCase.expect.exitCode,
    });
  } else if (exitCode !== testCase.expect.exitCode) {
    violations.push({
      type: "exit_code_mismatch",
      message: `Expected exit code ${testCase.expect.exitCode}, got ${exitCode}`,
      expected: testCase.expect.exitCode,
      actual: exitCode,
    });
  }

  violations.push(...(await streamViolations("stdout", stdout, testCase.expect.stdout, doc)));
  violations.push(...(await streamViolations("stderr", stderr, testCase.expect.stderr, doc)));

  return {
    id: testCase.id,
    status: violations.length === 0 ? "passed" : "failed",
    durationMs: Date.now() - startTime,
    violations: violations.length > 0 ? violations : undefined,
  };
}

/** How what a stream wrote differs from what the case expects of it (`absent`, `contains`, `matchesSchema`). */
async function streamViolations(
  stream: "stdout" | "stderr",
  output: string,
  expected: StreamExpectation | undefined,
  doc: CliContractsDocument | undefined,
): Promise<ContractViolation[]> {
  const violations: ContractViolation[] = [];
  if (!expected) return violations;
  if (expected.absent && output.trim().length > 0) {
    violations.push({
      type: `${stream}_format_mismatch`,
      message: `Expected no ${stream}, but got output`,
      actual: output.slice(0, 200),
    });
  }
  if (expected.contains && !output.includes(expected.contains)) {
    violations.push({
      type: `${stream}_format_mismatch`,
      message: `${stream} does not contain expected string`,
      expected: expected.contains,
      actual: output.slice(0, 200),
    });
  }
  if (expected.matchesSchema && doc) {
    const schemaViolation = await validateAgainstSchema(output, expected.matchesSchema, doc);
    if (schemaViolation) {
      violations.push({
        type: `${stream}_schema_mismatch`,
        message: schemaViolation,
        actual: output.slice(0, 200),
      });
    }
  }
  return violations;
}

async function validateAgainstSchema(
  output: string,
  schemaRef: string,
  doc: CliContractsDocument,
): Promise<string | null> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(output);
  } catch {
    return `Output is not valid JSON`;
  }

  const schema = resolveSchemaRef(schemaRef, doc);
  if (!schema) {
    return `Schema "${schemaRef}" not found`;
  }

  // ajv is loaded only when a case checks a Schema, so the other commands do not load it.
  const { default: ajvModule } = await import("ajv");
  const Ajv = ajvModule.default ?? ajvModule;
  const ajv = new Ajv();
  const validate = ajv.compile(schema);
  if (!validate(parsed)) {
    return `Schema validation failed: ${ajv.errorsText(validate.errors)}`;
  }

  return null;
}

function resolveSchemaRef(
  ref: string,
  doc: CliContractsDocument,
): Record<string, unknown> | null {
  if (!ref.startsWith("#/")) return null;
  const parts = ref.slice(2).split("/");
  let current: unknown = doc;
  for (const part of parts) {
    if (current === null || typeof current !== "object") return null;
    current = (current as Record<string, unknown>)[part];
  }
  return current as Record<string, unknown> | null;
}
