// The TypeScript conformance programs: the generated program.ts, bundled with
// its runtime, run once per invocation.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { spawn } from "node:child_process";
import { build } from "esbuild";
import { writeGenerated } from "../../helpers/write-generated.js";
import { generateTypeScript, toCamelCase, type ProgramRuntime } from "../../../src/generators/typescript.js";
import { CLIENT_CASES } from "../cases.js";
import {
  clientCall,
  FAILING_COMMAND,
  PROGRAM_VERSION,
  VARIANTS,
  resultKey,
  type ConformanceContract,
  type Outcome,
  type Variant,
} from "../shared.js";

function harnessSource(c: ConformanceContract, variant: Variant): string {
  const ids = Object.fromEntries(c.spec.commands.map((cmd) => [toCamelCase(cmd.id), cmd.id]));
  const usage =
    variant === "usage"
      ? `{
  onUsageError(error, command) {
    process.stderr.write("USAGE " + JSON.stringify({ code: error.code, exitCode: error.exitCode, message: error.message, command: command.name() }) + "\\n");
    return 2;
  },
}`
      : "{}";
  return `import { createProgram } from "./gen/program.js";

const ids: Record<string, string> = ${JSON.stringify(ids)};
const sorted = (o: Record<string, unknown>) =>
  Object.fromEntries(Object.entries(o).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
const handlers: Record<string, (...params: unknown[]) => Promise<string>> = {};
for (const [key, id] of Object.entries(ids)) {
  handlers[key] = async (...params: unknown[]) => {
    const parentOpts = params.pop() as Record<string, unknown>;
    const opts = params.pop() as Record<string, unknown>;
    process.stdout.write("HANDLER " + JSON.stringify({ command: id, args: params, opts: sorted(opts), globals: sorted(parentOpts) }) + "\\n");
    if (id === ${JSON.stringify(FAILING_COMMAND.id)}) process.exitCode = ${FAILING_COMMAND.exitCode};
    return "PROMPT " + String(params[0]);
  };
}

createProgram(handlers as never, ${JSON.stringify(PROGRAM_VERSION)}, ${usage}).parse(process.argv);
`;
}

function runOnce(script: string, argv: string[]): Promise<Outcome> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [script, ...argv], { stdio: ["ignore", "pipe", "pipe"] });
    const out: Buffer[] = [];
    const err: Buffer[] = [];
    child.stdout.on("data", (b: Buffer) => out.push(b));
    child.stderr.on("data", (b: Buffer) => err.push(b));
    child.on("error", reject);
    child.on("close", (code) =>
      resolve({
        exitCode: code ?? 1,
        stdout: Buffer.concat(out).toString("utf-8"),
        stderr: Buffer.concat(err).toString("utf-8"),
      }),
    );
  });
}

async function runAll(script: string, argvs: string[][]): Promise<Outcome[]> {
  const outcomes: Outcome[] = new Array(argvs.length);
  let next = 0;
  const worker = async (): Promise<void> => {
    while (next < argvs.length) {
      const i = next++;
      outcomes[i] = await runOnce(script, argvs[i]!);
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
  return outcomes;
}

export async function runTypeScript(contracts: ConformanceContract[], workDir: string, programRuntime: ProgramRuntime): Promise<Map<string, Outcome[]>> {
  const results = new Map<string, Outcome[]>();
  for (const c of contracts) {
    const dir = join(workDir, c.name);
    mkdirSync(join(dir, "gen"), { recursive: true });
    writeGenerated(join(dir, "gen"), generateTypeScript(c.ctx, { contractYaml: c.yaml, programRuntime }));
    for (const variant of VARIANTS) {
      const entry = join(dir, `main-${variant}.ts`);
      const script = join(dir, `main-${variant}.cjs`);
      writeFileSync(entry, harnessSource(c, variant));
      await build({ entryPoints: [entry], bundle: true, platform: "node", format: "cjs", outfile: script, logLevel: "error" });
      results.set(resultKey(c.file, variant), await runAll(script, c.argv));
    }
  }
  return results;
}

/** Runs every command wrapper call of CLIENT_CASES with argv.sh (cwd.sh), in one process: their outcomes, and what the process wrote to stdout. */
export async function runTypeScriptClient(contracts: ConformanceContract[], workDir: string): Promise<{ results: Outcome[]; stdout: string }> {
  const dir = join(workDir, "client");
  mkdirSync(dir, { recursive: true });
  const imports: string[] = [];
  const calls: string[] = [];
  for (const c of contracts) {
    mkdirSync(join(dir, c.name), { recursive: true });
    writeGenerated(join(dir, c.name), generateTypeScript(c.ctx, { contractYaml: c.yaml }));
    imports.push(`import * as ${c.name} from "./${c.name}/commands.js";`);
  }
  for (const k of CLIENT_CASES) {
    const c = contracts.find((x) => x.file === k.contract)!;
    const cmd = c.ctx.command_sets.flatMap((cs) => cs.commands).find((x) => x.id === k.command)!;
    const call = clientCall(k);
    const params = [JSON.stringify(call.executable)];
    if (cmd.arguments.length > 0) params.push(JSON.stringify(k.args ?? {}));
    if (cmd.options.length > 0 && (k.options !== undefined || call.exec !== undefined)) params.push(k.options !== undefined ? JSON.stringify(k.options) : "undefined");
    if (call.exec !== undefined) params.push(JSON.stringify({ cwd: call.exec.cwd, stdio: call.exec.inherit ? "inherit" : "pipe" }));
    // A call with stdio inherit returns the exit code only; it captured nothing.
    calls.push(`  add(await ${c.name}.${toCamelCase(cmd.full_id)}(${params.join(", ")}));`);
  }
  const entry = join(dir, "main.ts");
  writeFileSync(
    entry,
    `${imports.join("\n")}
import { writeFileSync } from "node:fs";

async function main(): Promise<void> {
  const results: unknown[] = [];
  const add = (r: { exitCode: number; stdout?: string; stderr?: string }): void => {
    results.push({ exitCode: r.exitCode, stdout: r.stdout ?? "", stderr: r.stderr ?? "" });
  };
${calls.join("\n")}
  writeFileSync(process.argv[2]!, JSON.stringify(results));
}

void main();
`,
  );
  const script = join(dir, "main.cjs");
  await build({ entryPoints: [entry], bundle: true, platform: "node", format: "cjs", outfile: script, logLevel: "error" });
  const out = join(dir, "results.json");
  const { exitCode, stdout } = await runOnce(script, [out]);
  if (exitCode !== 0) throw new Error(`typescript: the command wrappers exited ${exitCode}`);
  return { results: JSON.parse(readFileSync(out, "utf-8")) as Outcome[], stdout };
}
