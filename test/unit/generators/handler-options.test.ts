import { describe, it, expect } from "vitest";
import { parseContractString } from "../../../src/contract-source.js";
import { normalizeContract } from "../../../src/normalizer.js";
import { generateTypeScript } from "../../../src/generators/typescript.js";
import { generateGo } from "../../../src/generators/go.js";
import { generateRust } from "../../../src/generators/rust.js";
import { generatePython } from "../../../src/generators/python.js";
import { generatePhp } from "../../../src/generators/php.js";

const CONTRACT = `
cli_contracts: 0.1.0
info:
  title: T
  version: 0.1.0
command_sets:
  tool:
    executable: tool
    commands:
      deploy-app:
        summary: Deploy.
        options:
          - name: ratio
            value_name: number
            schema:
              type: number
          - name: dry-run
            schema:
              type: boolean
          - name: tag
            value_name: t
            repeatable: true
            schema:
              type: string
        exits:
          '0':
            description: OK.
      status:
        summary: Show the status.
        exits:
          '0':
            description: OK.
`;

async function generated() {
  const ctx = await normalizeContract(await parseContractString(CONTRACT));
  return {
    typescript: await generateTypeScript(ctx),
    go: generateGo(ctx, { package: "gen" }),
    rust: generateRust(ctx),
    python: generatePython(ctx),
    php: generatePhp(ctx, { namespace: "App\\Cli" }),
  };
}

describe("the type of the options a handler receives, named in every language (#188)", () => {
  it("is named <command>HandlerOptions by the same rule in TypeScript, Go, Rust, Python and PHP", async () => {
    const out = await generated();
    const names = {
      typescript: [...out.typescript["program.ts"]!.matchAll(/^export type (\w+HandlerOptions) = /gm)].map((m) => m[1]),
      go: [...out.go["program.go"]!.matchAll(/^type (\w+HandlerOptions) struct/gm)].map((m) => m[1]),
      rust: [...out.rust["program.rs"]!.matchAll(/^pub struct (\w+HandlerOptions) \{/gm)].map((m) => m[1]),
      python: [...out.python["program.py"]!.matchAll(/^(\w+HandlerOptions) = TypedDict\(/gm)].map((m) => m[1]),
      php: [...out.php["CommandHandlers.php"]!.matchAll(/@phpstan-type (\w+HandlerOptions) array\{/g)].map((m) => m[1]),
    };
    const expected = ["DeployAppHandlerOptions", "StatusHandlerOptions"];
    expect(names).toEqual({ typescript: expected, go: expected, rust: expected, python: expected, php: expected });
  });

  it("is exported by the TypeScript program and its index, and is the type of the handler's options", async () => {
    const { typescript } = await generated();
    const program = typescript["program.ts"]!;

    expect(program).toContain("export type DeployAppHandlerOptions = { ratio?: string; dryRun?: boolean; tag?: string[] };");
    expect(program).toContain("export type StatusHandlerOptions = Record<string, never>;");
    expect(program).toMatch(/^ {2}deployApp: \(options: DeployAppHandlerOptions, parentOpts: /m);
    expect(program).toMatch(/^ {2}status: \(options: StatusHandlerOptions, parentOpts: /m);
    expect(typescript["index.ts"]).toContain('export type { CommandHandlers, ProgramOptions, Program, UsageCommand, UsageError, DeployAppHandlerOptions, StatusHandlerOptions } from "./program.js";');
  });

  it("names the handler's options in the PHP interface's parameter", async () => {
    const { php } = await generated();
    expect(php["CommandHandlers.php"]).toContain("@param DeployAppHandlerOptions $options");
    expect(php["CommandHandlers.php"]).toContain("@phpstan-type DeployAppHandlerOptions array{ratio?: string, dryRun?: bool, tag?: list<string>}");
  });

  it("leaves the client's types of the options as they are (types.ts)", async () => {
    const { typescript } = await generated();
    expect(typescript["types.ts"]).toContain("export interface DeployAppOptions {\n  ratio?: number;\n  dryRun?: boolean;\n  tag?: string[];\n}");
  });
});
