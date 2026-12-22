import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const execFileAsync = promisify(execFile);
const CLI = resolve(import.meta.dirname, "../../dist/cli.js");

/** A contract whose enum values and property names hold the text that ends a doc comment. */
const CONTRACT = `cli_contracts: 0.1.0
info:
  title: T
  version: 1.0.0
command_sets:
  tool:
    commands:
      get:
        summary: Get.
        options:
          - name: accept
            value_name: type
            schema:
              type: string
              enum: ["*/*", "text/plain"]
        exits:
          '0':
            description: OK.
            stdout:
              format: json
              schema:
                $ref: '#/components/schemas/Got'
components:
  schemas:
    Media:
      type: string
      enum: ["*/*", "text/plain"]
    Got:
      type: object
      properties:
        "path*/name":
          type: string
`;

describe("the doc comments of the generated PHP hold the contract's text as text", () => {
  let dir: string;
  let files: Record<string, string>;

  beforeAll(async () => {
    dir = await mkdtemp(join(tmpdir(), "cli-contracts-php-doc-"));
    await writeFile(join(dir, "cli-contract.yaml"), CONTRACT, "utf-8");
    const config = join(dir, "cli-contracts.config.yaml");
    await writeFile(
      config,
      `version: 0.1.0\ninput:\n  files:\n    - ${join(dir, "cli-contract.yaml")}\ngenerators:\n  php:\n    enabled: true\n    output: ${join(dir, "gen")}\n    templates: builtin:php\n    options:\n      namespace: App\\Cli\n`,
      "utf-8",
    );
    const { stdout } = await execFileAsync(process.execPath, [CLI, "--format", "json", "generate", "-c", config]);
    const generated = JSON.parse(stdout) as { generators: { status: string; files: string[] }[] };
    expect(generated.generators.map((g) => g.status)).toEqual(["success"]);
    files = Object.fromEntries(await Promise.all(generated.generators[0]!.files.map(async (f) => [f.slice(join(dir, "gen").length + 1), await readFile(f, "utf-8")] as const)));
  }, 60000);

  afterAll(async () => {
    if (dir) await rm(dir, { recursive: true, force: true });
  });

  it("every doc comment of every file ends where it is meant to end: at the end of a line", () => {
    for (const [file, text] of Object.entries(files)) {
      // Where the first `*/` after each `/**` is, the rest of its line.
      const ends = text
        .split("/**")
        .slice(1)
        .map((after) => after.slice(after.indexOf("*/") + 2).split("\n")[0]!.trim());
      expect([file, ends.filter((rest) => rest !== "")]).toEqual([file, []]);
    }
  });

  it("an enum value and a property name that hold the end of a doc comment are typed as a string and an array", () => {
    expect(files["Types.php"]).toContain(" * @phpstan-type Media string|'text/plain'\n");
    expect(files["Types.php"]).toContain(" * @phpstan-type Got array<string, mixed>\n");
    expect(files["GetOptions.php"]).toContain(" * @param string|'text/plain'|null $accept\n");
  });
});
