import { describe, it, expect } from "vitest";
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve } from "node:path";
import { parseContractFile } from "../../../src/contract-source.js";
import { normalizeContract } from "../../../src/normalizer.js";
import { runGenerators } from "../../../src/generators/index.js";

const REPO = resolve(import.meta.dirname, "../../..");
const CONTRACT = resolve(REPO, "test/fixtures/templates/basic/contract.yaml");

/** The first fenced block of README.md that holds the manifest of the custom generator (`name: go`). */
function readmeManifest(): string {
  const readme = readFileSync(resolve(REPO, "README.md"), "utf-8");
  const block = [...readme.matchAll(/```yaml\n([\s\S]*?)```/g)].map((m) => m[1] as string).find((text) => text.startsWith("name: go\n"));
  if (block === undefined) throw new Error("README.md has no custom generator manifest");
  return block;
}

/** Writes a template directory (the manifest and the templates) and returns its path. */
function templateDirectory(manifest: string, templates: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), "cli-contracts-templates-"));
  writeFileSync(join(dir, "generator.yaml"), manifest);
  for (const [name, text] of Object.entries(templates)) {
    mkdirSync(dirname(join(dir, name)), { recursive: true });
    writeFileSync(join(dir, name), text);
  }
  return dir;
}

/** Runs the custom generator of `dir`; the paths of the files it wrote are relative to the output directory. */
async function run(dir: string, options: Record<string, unknown> = { packageName: "cli" }) {
  const ctx = await normalizeContract(await parseContractFile(CONTRACT));
  const out = mkdtempSync(join(tmpdir(), "cli-contracts-templates-out-"));
  const result = await runGenerators([{ file: CONTRACT, ctx }], { custom: { enabled: true, output: out, templates: dir, options } });
  const generator = result.generators[0]!;
  const files = generator.files.map((file) => relative(out, file));
  return { generator, files, read: (file: string) => readFileSync(join(out, file), "utf-8") };
}

const GO_TEMPLATES = { "types.go.hbs": "package {{options.packageName}}\n", "command.go.hbs": "// {{commandSet.id}}\n" };

describe("the generator.yaml example of README.md", () => {
  it("writes types.go and one <set>_commands.go for each command set", async () => {
    const { generator, files, read } = await run(templateDirectory(readmeManifest(), GO_TEMPLATES));
    expect(generator.status).toBe("success");
    expect(files).toEqual(["cli/types.go", "cli/my-tool_commands.go", "cli/adminTool_commands.go"]);
    expect(read("cli/types.go")).toBe("package cli\n");
    expect(read("cli/my-tool_commands.go")).toBe("// my-tool\n");
    expect(read("cli/adminTool_commands.go")).toBe("// adminTool\n");
  });
});

describe("each", () => {
  const manifest = (each: string) => `name: m\nentrypoints:\n  - template: command.go.hbs\n    output: '{{commandSet.id}}.go'\n    each: ${each}\n`;

  it("accepts the name of the field of the contract and the same name in camelCase, with the same result", async () => {
    const snake = await run(templateDirectory(manifest("command_sets"), GO_TEMPLATES));
    const camel = await run(templateDirectory(manifest("commandSets"), GO_TEMPLATES));
    expect(snake.files).toEqual(["my-tool.go", "adminTool.go"]);
    expect(camel.files).toEqual(snake.files);
  });

  it("rejects any other name and lists the names that are accepted", async () => {
    const { generator, files } = await run(templateDirectory(manifest("commands"), GO_TEMPLATES));
    expect(generator.status).toBe("failed");
    expect(generator.error).toContain("each 'commands'");
    expect(generator.error).toContain("command_sets, commandSets");
    expect(files).toEqual([]);
  });

  it("rejects an output that holds no value of the element, which would write one path for every element", async () => {
    const dir = templateDirectory(`name: m\nentrypoints:\n  - template: command.go.hbs\n    output: all.go\n    each: command_sets\n`, GO_TEMPLATES);
    const { generator } = await run(dir);
    expect(generator.status).toBe("failed");
    expect(generator.error).toContain("placeholder");
  });
});

describe("an entry without each", () => {
  it("writes the file of an output path that holds no value", async () => {
    const dir = templateDirectory(`name: m\nentrypoints:\n  - template: types.go.hbs\n    output: gen/types.go\n`, GO_TEMPLATES);
    const { generator, files, read } = await run(dir);
    expect(generator.status).toBe("success");
    expect(files).toEqual(["gen/types.go"]);
    expect(read("gen/types.go")).toBe("package cli\n");
  });

  it("does not give a template the helpers of the reference templates", async () => {
    const dir = templateDirectory(`name: m\nentrypoints:\n  - template: t.hbs\n    output: t.txt\n`, { "t.hbs": "{{anchor info.title}}" });
    const { generator } = await run(dir);
    expect(generator.status).toBe("failed");
    expect(generator.error).toContain('Missing helper: "anchor"');
  });
});

describe("the output path", () => {
  it("lists the written files in the order of the entries, an output path of digits (an integer-like key) included", async () => {
    const dir = templateDirectory(
      `name: m\nentrypoints:\n  - template: types.go.hbs\n    output: z.txt\n  - template: types.go.hbs\n    output: '10'\n  - template: types.go.hbs\n    output: '2'\n`,
      GO_TEMPLATES,
    );
    const { generator, files, read } = await run(dir);
    expect(generator.status).toBe("success");
    expect(files).toEqual(["z.txt", "10", "2"]);
    expect(read("10")).toBe("package cli\n");
  });

  it("rejects a Handlebars expression other than a value", async () => {
    const dir = templateDirectory(`name: m\nentrypoints:\n  - template: types.go.hbs\n    output: '{{upper options.packageName}}/types.go'\n`, GO_TEMPLATES);
    const { generator } = await run(dir);
    expect(generator.status).toBe("failed");
    expect(generator.error).toContain("may contain only values");
  });

  it("rejects a value that the data do not have, instead of writing to the root", async () => {
    const dir = templateDirectory(`name: m\nentrypoints:\n  - template: types.go.hbs\n    output: '{{options.missing}}/types.go'\n`, GO_TEMPLATES);
    const { generator } = await run(dir);
    expect(generator.status).toBe("failed");
    expect(generator.error).toContain("options.missing");
  });
});

describe("the manifest", () => {
  it("rejects a manifest without entrypoints", async () => {
    const { generator } = await run(templateDirectory(`name: m\n`, {}));
    expect(generator.status).toBe("failed");
    expect(generator.error).toContain("entrypoints must be a list");
  });

  it("rejects an entry without the template or the output", async () => {
    const { generator } = await run(templateDirectory(`name: m\nentrypoints:\n  - template: a.hbs\n`, { "a.hbs": "" }));
    expect(generator.status).toBe("failed");
    expect(generator.error).toContain("entrypoints[0] must have the strings template and output");
  });
});
