import { describe, it, expect } from "vitest";
import { resolve } from "node:path";
import { parseContractFile, parseContractString, resolveRefs } from "../../../src/contract-source.js";
import { runDiff } from "../../../src/commands/diff.js";
import {
  buildPolicyAuditContext,
  buildDesignAuditContext,
  buildTestProposalContext,
  buildDiffExplainContext,
  buildReferenceCheckContext,
  buildSuggestContext,
} from "../../../src/auditor/context-builder.js";

const FIXTURES = resolve(import.meta.dirname, "../../fixtures");

describe("buildPolicyAuditContext", () => {
  it("builds context from a contract with x-agent", async () => {
    const doc = await parseContractFile(
      resolve(FIXTURES, "valid-contract-with-xagent.yaml"),
    );
    const context = await buildPolicyAuditContext(doc);

    expect(context).toContain("Policy Audit Request");
    expect(context).toContain("X-Agent Test CLI");
    expect(context).toContain("safe-read");
    expect(context).toContain("dangerous-write");
    expect(context).toContain("risk_level: high");
  });

  it("marks commands without x-agent as missing", async () => {
    const doc = await parseContractFile(
      resolve(FIXTURES, "valid-contract.yaml"),
    );
    const context = await buildPolicyAuditContext(doc);

    expect(context).toContain("users.list");
    expect(context).toContain("policy missing");
    expect(context).toContain("users.import");
    expect(context).toContain("risk_level: high");
  });

  it("includes command arguments and options", async () => {
    const doc = await parseContractFile(
      resolve(FIXTURES, "valid-contract-with-xagent.yaml"),
    );
    const context = await buildPolicyAuditContext(doc);

    expect(context).toContain("Arguments: input");
    expect(context).toContain("--dry-run");
  });
});

describe("option spellings in the contexts", () => {
  it("list the --no-<name> form of a boolean option whose default is true", async () => {
    const doc = await parseContractString(`
cli_contracts: 0.1.0
info:
  title: T
  version: 0.1.0
command_sets:
  tool:
    commands:
      build:
        summary: Build.
        options:
          - name: manifest
            schema:
              type: boolean
              default: true
        exits:
          '0':
            description: OK.
`);

    expect(await buildPolicyAuditContext(doc)).toContain("- Options: --manifest | --no-manifest");
    expect(await buildTestProposalContext(doc)).toContain("- Options: --manifest | --no-manifest default: true");
  });
});

describe("buildDesignAuditContext", () => {
  it("builds context with full contract", async () => {
    const doc = await parseContractFile(
      resolve(FIXTURES, "valid-contract.yaml"),
    );
    const context = buildDesignAuditContext(doc);

    expect(context).toContain("Design Audit Request");
    expect(context).toContain("Full Contract");
    expect(context).toContain("Test CLI");
  });

  it("includes requested checks", async () => {
    const doc = await parseContractFile(
      resolve(FIXTURES, "valid-contract.yaml"),
    );
    const context = buildDesignAuditContext(doc, ["agent-policy", "exit-code"]);

    expect(context).toContain("Requested Checks");
    expect(context).toContain("agent-policy");
    expect(context).toContain("exit-code");
  });

  it("omits checks section when no checks specified", async () => {
    const doc = await parseContractFile(
      resolve(FIXTURES, "valid-contract.yaml"),
    );
    const context = buildDesignAuditContext(doc);

    expect(context).not.toContain("Requested Checks");
  });
});

describe("buildTestProposalContext", () => {
  it("builds context with test proposal header", async () => {
    const doc = await parseContractFile(
      resolve(FIXTURES, "valid-contract.yaml"),
    );
    const context = await buildTestProposalContext(doc);

    expect(context).toContain("Test Case Proposal Request");
    expect(context).toContain("Info");
    expect(context).toContain("Command Set:");
  });

  it("includes detailed argument and option info", async () => {
    const doc = await parseContractFile(
      resolve(FIXTURES, "valid-contract.yaml"),
    );
    const context = await buildTestProposalContext(doc);

    expect(context).toContain("users.import");
    expect(context).toContain("Exit codes:");
  });

  it("includes x-agent details", async () => {
    const doc = await parseContractFile(
      resolve(FIXTURES, "valid-contract-with-xagent.yaml"),
    );
    const context = await buildTestProposalContext(doc);

    expect(context).toContain("x-agent:");
    expect(context).toContain("risk_level");
  });
});

describe("buildDiffExplainContext", () => {
  it("builds context from diff result", async () => {
    const diffResult = await runDiff(
      resolve(FIXTURES, "valid-contract.yaml"),
      resolve(FIXTURES, "valid-contract-with-xagent.yaml"),
    );
    const context = buildDiffExplainContext(diffResult, "1.0.0", "2.0.0");

    expect(context).toContain("Diff Explanation Request");
    expect(context).toContain("Old: 1.0.0");
    expect(context).toContain("New: 2.0.0");
    expect(context).toContain("Diff Summary");
  });

  it("includes diff changes", async () => {
    const diffResult = await runDiff(
      resolve(FIXTURES, "valid-contract.yaml"),
      resolve(FIXTURES, "valid-contract-with-xagent.yaml"),
    );
    const context = buildDiffExplainContext(diffResult);

    expect(context).toContain("Diff Explanation Request");
    expect(context).toContain("Diff Summary");
    expect(context).toContain("Has breaking changes");
  });
});

describe("$ref resolution for LLM context", () => {
  it("buildDesignAuditContext includes resolved external schema", async () => {
    const doc = await parseContractFile(
      resolve(FIXTURES, "contract-with-external-ref.yaml"),
    );
    const resolved = resolveRefs(doc, { basePath: FIXTURES });
    const context = buildDesignAuditContext(resolved);

    expect(context).toContain("severity");
    expect(context).toContain("findings");
    expect(context).not.toContain("external-components.yaml");
  });

  it("unresolved doc leaks $ref path instead of schema", async () => {
    const doc = await parseContractFile(
      resolve(FIXTURES, "contract-with-external-ref.yaml"),
    );
    const context = buildDesignAuditContext(doc);

    expect(context).toContain("external-components.yaml");
    expect(context).not.toContain("severity");
  });

  it("buildReferenceCheckContext includes resolved external schema", async () => {
    const doc = await parseContractFile(
      resolve(FIXTURES, "contract-with-external-ref.yaml"),
    );
    const resolved = resolveRefs(doc, { basePath: FIXTURES });
    const context = await buildReferenceCheckContext(resolved);

    expect(context).toContain("severity");
    expect(context).not.toContain("external-components.yaml");
  });

  it("buildPolicyAuditContext works with resolved doc", async () => {
    const doc = await parseContractFile(
      resolve(FIXTURES, "contract-with-external-ref.yaml"),
    );
    const resolved = resolveRefs(doc, { basePath: FIXTURES });
    const context = await buildPolicyAuditContext(resolved);

    expect(context).toContain("Policy Audit Request");
    expect(context).toContain("External Ref CLI");
  });

  it("buildTestProposalContext works with resolved doc", async () => {
    const doc = await parseContractFile(
      resolve(FIXTURES, "contract-with-external-ref.yaml"),
    );
    const resolved = resolveRefs(doc, { basePath: FIXTURES });
    const context = await buildTestProposalContext(resolved);

    expect(context).toContain("Test Case Proposal Request");
    expect(context).toContain("run");
  });
});

describe("buildReferenceCheckContext: the recommended x-agent members", () => {
  // validate reports x-agent.sideEffectNote as deprecated (rule xagent-deprecated-field) for a command that declares effects, on the
  // command or on one of its options; the pre-analysis does not recommend it for such a command.
  const contract = `
cli_contracts: 0.1.0
info:
  title: T
  version: 0.1.0
command_sets:
  tool:
    commands:
      command-effects:
        summary: Effects on the command.
        effects:
          network:
            description: Calls an API.
            idempotent: true
        exits:
          '0':
            description: OK.
        x-agent:
          safeDryRunOption: show-prompt
      option-effects:
        summary: Effects on an option.
        options:
          - name: output
            schema:
              type: string
            effects:
              writes:
                - target: report file
        exits:
          '0':
            description: OK.
        x-agent:
          safeDryRunOption: show-prompt
      effects-without-x-agent:
        summary: Effects and no x-agent.
        effects:
          network: true
        exits:
          '0':
            description: OK.
      no-effects:
        summary: No effects.
        exits:
          '0':
            description: OK.
        x-agent:
          safeDryRunOption: show-prompt
`;
  const sectionOf = (context: string, command: string): string =>
    context.split("\n\n").find((s) => s.startsWith(`### Command: tool/${command}\n`))!;

  it("does not recommend sideEffectNote for a command that declares effects on the command or on an option", async () => {
    const context = await buildReferenceCheckContext(await parseContractString(contract));

    for (const command of ["command-effects", "option-effects"]) {
      expect(sectionOf(context, command)).toContain("- MISSING recommended: expectedDurationMs, retryableExitCodes\n");
    }
    expect(sectionOf(context, "effects-without-x-agent")).toContain("**x-agent** MISSING\n- MISSING required: safeDryRunOption\n- MISSING recommended: expectedDurationMs, retryableExitCodes\n");
    for (const command of ["command-effects", "option-effects", "effects-without-x-agent"]) {
      expect(sectionOf(context, command)).not.toContain("sideEffectNote");
    }
  });

  it("recommends sideEffectNote for a command without effects", async () => {
    const context = await buildReferenceCheckContext(await parseContractString(contract));

    expect(sectionOf(context, "no-effects")).toContain("- MISSING recommended: sideEffectNote, expectedDurationMs, retryableExitCodes\n");
  });
});

describe("buildSuggestContext", () => {
  it("builds context from README source", () => {
    const context = buildSuggestContext({
      readme: "# My CLI Tool\n\nUsage: my-cli init [options]\n",
    });

    expect(context).toContain("Suggestion Request");
    expect(context).toContain("Source: README");
    expect(context).toContain("my-cli init");
  });

  it("builds context from help output", () => {
    const context = buildSuggestContext({
      help: "Usage: my-cli [command]\n\nCommands:\n  init  Initialize\n",
    });

    expect(context).toContain("Source: --help output");
    expect(context).toContain("Initialize");
  });

  it("builds context from source code", () => {
    const context = buildSuggestContext({
      source: "program.command('init').description('Initialize project');",
    });

    expect(context).toContain("Source: CLI source code");
    expect(context).toContain("Initialize project");
  });

  it("includes source data without hardcoded instructions", () => {
    const context = buildSuggestContext({
      readme: "# Test",
    });

    expect(context).toContain("Suggestion Request");
    expect(context).toContain("Source: README");
    expect(context).toContain("# Test");
  });

  it("handles multiple sources", () => {
    const context = buildSuggestContext({
      readme: "# My Tool",
      source: "program.parse()",
    });

    expect(context).toContain("Source: README");
    expect(context).toContain("Source: CLI source code");
  });
});
