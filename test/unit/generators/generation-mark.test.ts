import { describe, it, expect, afterAll } from "vitest";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, relative, resolve } from "node:path";
import { readSources } from "../../../src/commands/generate.js";
import { runGenerators } from "../../../src/generators/index.js";

const CONTRACT = resolve(import.meta.dirname, "../../fixtures/valid-contract-with-effects.yaml");

const markedInHead = (text: string): boolean =>
  text.split("\n").slice(0, 10).some((line) => /generated/i.test(line) && /do not edit/i.test(line));

const GENERATORS: [string, string, Record<string, unknown>, string[]][] = [
  ["markdown", "builtin:markdown", {}, ["reference.md"]],
  ["typescript", "builtin:typescript", {}, ["index.ts", "program.ts", "policy.ts", "contract.ts", "program-runtime.ts", "policy-leaf.ts", "cli-argv.ts", "bc/cli-program.ts", "bc/cli-parser.ts"]],
  ["typescript (all disabled)", "builtin:typescript", { emitTypes: false, emitClient: false, emitValidators: false, emitProgram: false }, ["types.ts", "commands.ts", "schemas.ts"]],
  ["go", "builtin:go", { package: "cli" }, ["program.go", "policy.go", "contract.go"]],
  ["rust", "builtin:rust", {}, ["mod.rs", "types.rs", "policy.rs", "contract.rs"]],
  ["python", "builtin:python", {}, ["__init__.py", "policy.py", "contract.py"]],
  ["php", "builtin:php", { namespace: "Acme\\Cli" }, ["Program.php", "Policy.php", "Contract.php"]],
];

describe("the mark of generated files", () => {
  const dirs: string[] = [];
  afterAll(async () => {
    await Promise.all(dirs.map((dir) => rm(dir, { recursive: true, force: true })));
  });

  it.each(GENERATORS)("%s writes it in the first 10 lines of every file", async (_name, templates, options, expected) => {
    const dir = await mkdtemp(join(tmpdir(), "cli-contracts-mark-"));
    dirs.push(dir);
    const sources = await readSources([CONTRACT]);
    if ("validationFailed" in sources) throw new Error("the fixture is not valid");

    const output = templates === "builtin:markdown" ? join(dir, "reference.md") : dir;
    const { generators } = await runGenerators(sources, { out: { enabled: true, output, templates, options } });

    expect(generators[0]!.error).toBeUndefined();
    const files = generators[0]!.files.map((file) => relative(dir, file));
    expect(files).toEqual(expect.arrayContaining(expected));
    for (const file of files) {
      expect(markedInHead(await readFile(join(dir, file), "utf-8")), file).toBe(true);
    }
  });
});
