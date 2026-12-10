#!/usr/bin/env node
// Compares the CPU time of one run of the CLI built from the working tree (dist/cli-contracts.bundle.mjs, `npm run bundle:min`)
// with published versions of cli-contracts, and writes a markdown table to stdout. It reports and does not judge: it exits 0
// whatever the times are, and exits 1 only when it cannot run (a version cannot be fetched from the registry, the bundle of the
// working tree is missing, a run writes no CPU time).
//
//   npm run perf:compare                          the latest published version and 0.36.3, 11 runs
//   npm run perf:compare -- --runs 15 0.37.6      the versions given, 15 runs
//
// Each command (--version, validate, generate typescript, docs) runs on the same input, a copy of the test fixture
// test/parity/baseline/inputs/repo (a cli-contract.yaml and its cli-contracts.config.yaml), with a link to the installed
// agent-contracts that the contract refers to. The sides run in turns (the order
// rotates every round) after one run of each side that is not counted, and each run is a new process; the time of a run is
// the user + system CPU time of that process. The working tree runs twice: without the compile cache of Node.js
// (NODE_DISABLE_COMPILE_CACHE=1, a first run or a place where the cache cannot be written) and with it (NODE_COMPILE_CACHE,
// filled by the uncounted run). The versions fetched and the files of the runs are in a directory below the temporary
// directory of the system, removed at the end.
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { loadavg, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const FIXTURE = join(root, "test/parity/baseline/inputs/repo");
const AGENT_CONTRACTS = join(root, "node_modules/agent-contracts");
const DEFAULT_VERSIONS = ["latest", "0.36.3"];

class Failure extends Error {}

function parseArgs(argv) {
  let runs = 11;
  const versions = [];
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--runs") {
      runs = Number(argv[++i]);
      if (!Number.isInteger(runs) || runs < 1) throw new Failure(`--runs takes a positive integer, got '${argv[i]}'`);
    } else if (argv[i].startsWith("-")) {
      throw new Failure(`unknown option '${argv[i]}' (usage: perf-compare.mjs [--runs <n>] [<version>...])`);
    } else {
      versions.push(argv[i]);
    }
  }
  return { runs, versions: versions.length > 0 ? versions : DEFAULT_VERSIONS };
}

/** Runs npm: the npm that runs this script (`npm run`), else the npm on the PATH. */
function npm(args, cwd) {
  const execpath = process.env.npm_execpath;
  return execpath !== undefined && execpath.endsWith(".js")
    ? spawnSync(process.execPath, [execpath, ...args], { cwd, encoding: "utf-8" })
    : spawnSync("npm", args, { cwd, encoding: "utf-8", shell: process.platform === "win32" });
}

/** Fetches cli-contracts@<spec> from the registry into `dir` and returns its version and the path of its command. */
function fetchVersion(spec, dir) {
  const packed = npm(["pack", `cli-contracts@${spec}`, "--json", "--pack-destination", dir], dir);
  if (packed.status !== 0) {
    // The lines of npm's error (`npm error …`), not its warnings; the message of the process when npm did not start.
    const lines = (packed.stderr ?? "").split("\n").filter((line) => line.startsWith("npm error") && !/^npm error (A complete log|\s*$)/.test(line));
    const reason = lines.slice(0, 2).join(" / ") || packed.error?.message || `npm exited with ${packed.status}`;
    throw new Failure(`cannot fetch cli-contracts@${spec} from the registry: ${reason}`);
  }
  const [{ version, filename }] = JSON.parse(packed.stdout);
  const target = join(dir, version);
  mkdirSync(target, { recursive: true });
  const untar = spawnSync("tar", ["-xzf", join(dir, filename), "-C", target], { encoding: "utf-8" });
  if (untar.status !== 0) throw new Failure(`cannot extract ${filename}: ${(untar.stderr || untar.error?.message || "").trim()}`);
  return { version, bin: binOf(join(target, "package")) };
}

/** The path of the command (the bin cli-contracts) of the package in `dir`. */
function binOf(dir) {
  const pkg = JSON.parse(readFileSync(join(dir, "package.json"), "utf-8"));
  return join(dir, typeof pkg.bin === "string" ? pkg.bin : pkg.bin["cli-contracts"]);
}

const COMMANDS = [
  { name: "--version", args: () => ["--version"] },
  { name: "validate", args: () => ["validate"] },
  { name: "generate typescript", args: (out) => ["generate", "typescript", "--output", join(out, "ts")] },
  { name: "docs", args: (out) => ["docs", "--output", join(out, "cli-reference.md")] },
];

const median = (values) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];
const fmt = (ms) => ms.toFixed(1);

function main() {
  const { runs, versions } = parseArgs(process.argv.slice(2));
  const ownBin = binOf(root);
  if (!existsSync(ownBin) || !existsSync(join(root, "dist/bundle/main.mjs"))) {
    throw new Failure(`${ownBin} or dist/bundle/main.mjs is missing: run npm run bundle:min first`);
  }
  if (!existsSync(join(AGENT_CONTRACTS, "dsl_base"))) {
    throw new Failure(`${AGENT_CONTRACTS} is missing (the input refers to it): install the development dependencies (npm ci) first`);
  }

  const dir = mkdtempSync(join(tmpdir(), "cli-contracts-perf-"));
  try {
    const sides = [];
    for (const spec of versions) {
      const fetched = fetchVersion(spec, dir);
      if (!sides.some((side) => side.label === fetched.version)) sides.push({ label: fetched.version, bin: fetched.bin, env: {} });
    }
    const compared = sides.length;
    sides.push({ label: "working tree (no cache)", bin: ownBin, env: { NODE_DISABLE_COMPILE_CACHE: "1" } });
    sides.push({ label: "working tree (cache)", bin: ownBin, env: { NODE_COMPILE_CACHE: join(dir, "compile-cache") } });

    const input = join(dir, "input");
    cpSync(FIXTURE, input, { recursive: true });
    // The contract of the fixture refers to node_modules/agent-contracts (a development dependency of this package) by `$ref`.
    mkdirSync(join(input, "node_modules"));
    symlinkSync(AGENT_CONTRACTS, join(input, "node_modules", "agent-contracts"), "dir");
    const preload = join(dir, "cpu.mjs");
    writeFileSync(preload, 'process.on("exit", () => { const u = process.cpuUsage(); process.stderr.write(`\\nPERF-CPU-MS ${(u.user + u.system) / 1000}\\n`); });\n');

    const run = (side, index, command) => {
      const env = { ...process.env, ...side.env };
      if (side.env.NODE_COMPILE_CACHE === undefined) delete env.NODE_COMPILE_CACHE;
      if (side.env.NODE_DISABLE_COMPILE_CACHE === undefined) delete env.NODE_DISABLE_COMPILE_CACHE;
      const out = join(dir, "out", String(index));
      const result = spawnSync(process.execPath, ["--import", pathToFileURL(preload).href, side.bin, ...command.args(out)], { cwd: input, env, encoding: "utf-8" });
      const cpu = Number(/PERF-CPU-MS ([\d.]+)/.exec(result.stderr ?? "")?.[1]);
      if (!Number.isFinite(cpu)) throw new Failure(`${side.label} ${command.name} wrote no CPU time (exit ${result.status}): ${(result.stderr ?? result.error?.message ?? "").trim().split("\n")[0]}`);
      return { cpu, exit: result.status };
    };

    const loadBefore = loadavg();
    const rows = [];
    for (const command of COMMANDS) {
      const times = sides.map(() => []);
      const exits = sides.map(() => new Set());
      sides.forEach((side, index) => run(side, index, command));
      for (let round = 0; round < runs; round++) {
        for (let k = 0; k < sides.length; k++) {
          const index = (round + k) % sides.length;
          const { cpu, exit } = run(sides[index], index, command);
          times[index].push(cpu);
          exits[index].add(exit);
        }
      }
      rows.push({ command: command.name, medians: times.map(median), exits: exits.map((set) => [...set].join(",")) });
    }
    const loadAfter = loadavg();

    const own = [compared, compared + 1];
    const header = ["command", ...sides.map((side) => side.label), ...own.flatMap((o) => sides.slice(0, compared).map((side) => `${o === compared ? "no cache" : "cache"} / ${side.label}`))];
    const lines = [
      `CPU time of one run (user + system, ms), median of ${runs} runs in turns; Node.js ${process.version}; load average ${loadBefore.map(fmt).join(" ")} → ${loadAfter.map(fmt).join(" ")}; input test/parity/baseline/inputs/repo`,
      "",
      `| ${header.join(" | ")} |`,
      `| ${header.map((_, i) => (i === 0 ? "---" : "---:")).join(" | ")} |`,
      ...rows.map((row) => {
        const cells = row.medians.map((ms, i) => (row.exits[i] === "0" ? fmt(ms) : `${fmt(ms)} (exit ${row.exits[i]})`));
        const ratios = own.flatMap((o) => row.medians.slice(0, compared).map((base) => `${(row.medians[o] / base).toFixed(2)}`));
        return `| ${[row.command, ...cells, ...ratios].join(" | ")} |`;
      }),
    ];
    process.stdout.write(lines.join("\n") + "\n");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

try {
  main();
} catch (error) {
  if (!(error instanceof Failure)) throw error;
  process.stderr.write(`perf:compare: ${error.message}\n`);
  process.exitCode = 1;
}
