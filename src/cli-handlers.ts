import { DECLARED_EXITS, type CommandHandlers } from "./generated/program.js";
import { bind } from "./bc/cli-program.js";
import { loadConfig, getContractFiles } from "./config.js";
import { formatOutput, type OutputFormat } from "./output.js";
import { ContractValidationError, EXIT_CONTRACT_INVALID, isContractInputError } from "./commands/validated-contract.js";
import { InvalidArgsError } from "./commands/invalid-args.js";

// What a command ends with, and where it is written, is decided by the
// CliProgram.resolveExit behavior (src/behaviors/cli-program.ts), from the exits
// the contract declares for the command and the global --format option. This
// file runs the command, and writes what the behavior returns.

const behaviors = bind({});

interface Outcome {
  exitCode: number;
  /** Set when the command failed. */
  error?: { code: string; message: string; details?: object };
}

interface Resolved {
  stream: "stdout" | "stderr" | "none";
  format: OutputFormat | "text";
  exitCode: number;
}

function resolveExit(commandId: string, parentOpts: Record<string, unknown>, outcome: Outcome): Resolved {
  const resolved = behaviors["resolveExit"]!({
    exits: DECLARED_EXITS[commandId],
    formatOption: typeof parentOpts.format === "string" ? parentOpts.format : "",
    outcome: { exitCode: outcome.exitCode, errorCode: outcome.error?.code ?? "", message: outcome.error?.message ?? "" },
  } as never) as { stream: Resolved["stream"]; format: Resolved["format"]; exitCode: number | bigint };
  return { stream: resolved.stream, format: resolved.format, exitCode: Number(resolved.exitCode) };
}

/** The format a command writes its result in. */
function outputFormat(commandId: string, parentOpts: Record<string, unknown>): OutputFormat {
  // resolveExit returns text only for a failure, so a result is never written as text.
  return resolveExit(commandId, parentOpts, { exitCode: 0 }).format as OutputFormat;
}

/**
 * Ends a command: writes what it produced (`produced`, in the format the
 * behavior chose) or its error, where the behavior says, and sets the exit code.
 */
function finish(
  commandId: string,
  parentOpts: Record<string, unknown>,
  outcome: Outcome,
  produced?: (format: OutputFormat) => string,
): void {
  const resolved = resolveExit(commandId, parentOpts, outcome);
  const text = outcome.error
    ? resolved.format === "text"
      ? outcome.error.message + "\n"
      : JSON.stringify(outcome.error, null, 2) + "\n"
    : produced === undefined
      ? ""
      : produced(resolved.format as OutputFormat);
  if (resolved.stream === "stdout") process.stdout.write(text);
  if (resolved.stream === "stderr") process.stderr.write(text);
  process.exitCode = resolved.exitCode;
}

/** A command that failed with an error the contract declares an exit for. */
function fail(commandId: string, parentOpts: Record<string, unknown>, exitCode: number, code: string, message: string, details?: object): void {
  finish(commandId, parentOpts, { exitCode, error: { code, message, ...(details ? { details } : {}) } });
}

/**
 * A command failed: the arguments or input are invalid, the input contract is invalid (when the contract declares exit 3 for the command), the adapter runtime is missing, the adapter failed, or the failure is unexpected.
 */
async function failed(commandId: string, parentOpts: Record<string, unknown>, err: unknown): Promise<void> {
  if (err instanceof InvalidArgsError) return fail(commandId, parentOpts, err.exitCode, err.code, err.message);
  if (isContractInputError(err) && DECLARED_EXITS[commandId]?.some((e) => e.code === EXIT_CONTRACT_INVALID)) {
    const validation = err instanceof ContractValidationError ? (err.validation as unknown as object) : undefined;
    return fail(commandId, parentOpts, EXIT_CONTRACT_INVALID, "CONTRACT_INVALID", (err as Error).message, validation);
  }
  const { EXIT_RUNTIME_MISSING, EXIT_ADAPTER_ERROR } = await import("./auditor/auditor.js");
  const exitCode = (err as { exitCode?: number }).exitCode;
  if (exitCode === EXIT_RUNTIME_MISSING) return fail(commandId, parentOpts, 11, "RUNTIME_MISSING", (err as Error).message);
  if (exitCode === EXIT_ADAPTER_ERROR) return fail(commandId, parentOpts, 12, "ADAPTER_ERROR", (err as Error).message);
  fail(commandId, parentOpts, 1, "UNEXPECTED", (err as Error).message);
}

/** The report of a command that runs an LLM adapter, in the format asked for with --report-format. */
function report(result: unknown, reportFormat: string | undefined): string {
  return reportFormat === "text" && typeof result === "string" ? result : JSON.stringify(result, null, 2) + "\n";
}

export const handlers: CommandHandlers = {
  async init(options, parentOpts) {
    const { runInit, FileExistsError } = await import("./commands/init.js");
    try {
      const result = await runInit({
        name: options.name,
        multiCommandSet: options.multiCommandSet,
        output: options.output,
        withConfig: options.withConfig,
      });
      finish("init", parentOpts, { exitCode: 0 }, (fmt) => formatOutput(result, fmt));
    } catch (err) {
      if (err instanceof FileExistsError) {
        fail("init", parentOpts, 4, "FILE_EXISTS", err.message);
        return;
      }
      await failed("init", parentOpts, err);
    }
  },

  async versionSync(options, parentOpts) {
    try {
      const configResult = await loadConfig(
        parentOpts.config as string | undefined,
      );
      const fileOpt = options.file;
      const files = fileOpt && fileOpt.length > 0
        ? fileOpt
        : getContractFiles(configResult?.config);
      const { runVersionSync } = await import("./commands/version-sync.js");
      const result = await runVersionSync(files, {
        check: options.check,
        packageFile: options.packageFile,
      });
      finish("version-sync", parentOpts, { exitCode: result.checked && !result.inSync ? 9 : 0 }, (fmt) => formatOutput(result, fmt));
    } catch (err) {
      await failed("version-sync", parentOpts, err);
    }
  },

  async validate(options, parentOpts) {
    try {
      const configResult = await loadConfig(
        parentOpts.config as string | undefined,
      );
      const fileOpt = options.file;
      const files = fileOpt && fileOpt.length > 0
        ? fileOpt
        : getContractFiles(configResult?.config);
      const { runValidate } = await import("./commands/validate.js");
      const result = await runValidate(files, {
        strict: options.strict,
        resolveRefs: options.resolveRefs,
      });
      finish("validate", parentOpts, { exitCode: result.valid ? 0 : 9 }, (fmt) => formatOutput(result, fmt));
    } catch (err) {
      await failed("validate", parentOpts, err);
    }
  },

  async resolve(options, parentOpts) {
    try {
      const configResult = await loadConfig(
        parentOpts.config as string | undefined,
      );
      const fileOpt = options.file;
      const files = fileOpt
        ? [fileOpt]
        : getContractFiles(configResult?.config);
      if (files.length === 0) {
        fail("resolve", parentOpts, 2, "INVALID_ARGS", "No contract file specified");
        return;
      }
      const { runResolve } = await import("./commands/resolve.js");
      const result = await runResolve(files[0], {
        format: outputFormat("resolve", parentOpts),
      });
      finish("resolve", parentOpts, { exitCode: 0 }, () => result.output);
    } catch (err) {
      await failed("resolve", parentOpts, err);
    }
  },

  async generate(generators, options, parentOpts) {
    try {
      const configResult = await loadConfig(
        parentOpts.config as string | undefined,
      );
      const fileOpt = options.file;
      const files = fileOpt && fileOpt.length > 0
        ? fileOpt
        : getContractFiles(configResult?.config);
      const { runGenerate } = await import("./commands/generate.js");
      const result = await runGenerate(files, {
        generators: generators.length > 0 ? generators : undefined,
        output: options.output,
        dryRun: options.dryRun,
        clean: options.clean,
        config: configResult?.config,
      });

      if ("validationFailed" in result) {
        finish("generate", parentOpts, { exitCode: 3 }, (fmt) => formatOutput(result.result, fmt));
        return;
      }

      const hasFailed = result.generators.some((g) => g.status === "failed");
      finish("generate", parentOpts, { exitCode: hasFailed ? 5 : 0 }, (fmt) => formatOutput(result, fmt));
    } catch (err) {
      await failed("generate", parentOpts, err);
    }
  },

  async docs(options, parentOpts) {
    try {
      const configResult = await loadConfig(
        parentOpts.config as string | undefined,
      );
      const fileOpt = options.file;
      const files = fileOpt && fileOpt.length > 0
        ? fileOpt
        : getContractFiles(configResult?.config);
      const { runDocs } = await import("./commands/docs.js");
      const result = await runDocs(files, { output: options.output, dryRun: options.dryRun });

      if ("validationFailed" in result) {
        finish("docs", parentOpts, { exitCode: 3 }, (fmt) => formatOutput(result.result, fmt));
        return;
      }

      const hasFailed = result.generators.some((g) => g.status === "failed");
      finish("docs", parentOpts, { exitCode: hasFailed ? 5 : 0 }, (fmt) => formatOutput(result, fmt));
    } catch (err) {
      await failed("docs", parentOpts, err);
    }
  },

  async test(options, parentOpts) {
    try {
      const configResult = await loadConfig(
        parentOpts.config as string | undefined,
      );
      const config = configResult?.config;
      const files = getContractFiles(config);
      const { runContractTests } = await import("./commands/test.js");
      const result = await runContractTests(files, {
        profile: options.profile ?? config?.contract_tests?.profile,
        caseIds: options.case,
        casesDir: options.casesDir ?? config?.contract_tests?.cases_dir,
        timeoutMs: options.timeout !== undefined ? Number(options.timeout) : config?.contract_tests?.timeout_ms,
        bail: options.bail,
        env: config?.contract_tests?.env,
        executionProfiles: config?.execution_profiles,
      });

      finish("test", parentOpts, { exitCode: result.failed > 0 ? 6 : 0 }, (fmt) => formatOutput(result, fmt));
    } catch (err) {
      await failed("test", parentOpts, err);
    }
  },

  async diff(old, newArg, options, parentOpts) {
    try {
      if (!old || !newArg) {
        fail("diff", parentOpts, 2, "INVALID_ARGS", "Both old and new contract files are required");
        return;
      }
      const { runDiff } = await import("./commands/diff.js");
      const result = await runDiff(old, newArg, {
        breakingOnly: options.breakingOnly,
      });
      finish("diff", parentOpts, { exitCode: result.has_breaking_changes ? 7 : 0 }, (fmt) => formatOutput(result, fmt));
    } catch (err) {
      await failed("diff", parentOpts, err);
    }
  },

  async proposeAgentPolicy(contract, options, parentOpts) {
    try {
      const configResult = await loadConfig(
        parentOpts.config as string | undefined,
      );
      const files = contract
        ? [contract]
        : options.file
          ? [options.file]
          : getContractFiles(configResult?.config);

      const { runProposeAgentPolicy } = await import("./commands/propose-agent-policy.js");
      const ret = await runProposeAgentPolicy(files, options);
      if (typeof ret === "string") return ret;

      const { result, exitCode } = ret;
      finish("propose-agent-policy", parentOpts, { exitCode }, () => report(result, options.reportFormat));
    } catch (err) {
      await failed("propose-agent-policy", parentOpts, err);
    }
  },

  async audit(contract, options, parentOpts) {
    try {
      const configResult = await loadConfig(
        parentOpts.config as string | undefined,
      );
      const files = contract
        ? [contract]
        : options.file
          ? [options.file]
          : getContractFiles(configResult?.config);

      const { runAuditCommand } = await import("./commands/audit.js");
      const ret = await runAuditCommand(files, options);
      if (typeof ret === "string") return ret;

      const { result, exitCode } = ret;
      finish("audit", parentOpts, { exitCode }, () => report(result, options.reportFormat));
    } catch (err) {
      await failed("audit", parentOpts, err);
    }
  },

  async proposeTests(contract, options, parentOpts) {
    try {
      const configResult = await loadConfig(
        parentOpts.config as string | undefined,
      );
      const files = contract
        ? [contract]
        : options.file
          ? [options.file]
          : getContractFiles(configResult?.config);

      const { runProposeTests } = await import("./commands/propose-tests.js");
      const ret = await runProposeTests(files, options);
      if (typeof ret === "string") return ret;

      const { result, exitCode } = ret;
      finish("propose-tests", parentOpts, { exitCode }, () => report(result, options.reportFormat));
    } catch (err) {
      await failed("propose-tests", parentOpts, err);
    }
  },

  async explainDiff(old, newArg, options, parentOpts) {
    try {
      const { runExplainDiff } = await import("./commands/explain-diff.js");
      const ret = await runExplainDiff(old, newArg, options);
      if (typeof ret === "string") return ret;

      const { result, exitCode } = ret;
      finish("explain-diff", parentOpts, { exitCode }, () => report(result, options.reportFormat));
    } catch (err) {
      await failed("explain-diff", parentOpts, err);
    }
  },

  async checkReference(contract, options, parentOpts) {
    try {
      const configResult = await loadConfig(
        parentOpts.config as string | undefined,
      );
      const files = contract
        ? [contract]
        : options.file
          ? [options.file]
          : getContractFiles(configResult?.config);

      const { runCheckReference } = await import("./commands/check-reference.js");
      const ret = await runCheckReference(files, {
        ...options,
        scope: options.scope as "contract" | "implementation" | "all" | undefined,
      });
      if (typeof ret === "string") return ret;

      const { result, exitCode } = ret;
      finish("check-reference", parentOpts, { exitCode }, () => report(result, options.reportFormat));
    } catch (err) {
      await failed("check-reference", parentOpts, err);
    }
  },

  async suggest(options, parentOpts) {
    try {
      const { runSuggest } = await import("./commands/suggest.js");
      const ret = await runSuggest(options);
      if (typeof ret === "string") return ret;

      const { result, exitCode } = ret;
      const yaml = options.reportFormat === "yaml" ? await import("yaml") : undefined;
      finish("suggest", parentOpts, { exitCode }, () =>
        yaml ? yaml.stringify(result) + "\n" : report(result, options.reportFormat),
      );
    } catch (err) {
      await failed("suggest", parentOpts, err);
    }
  },

  async bundle(options, parentOpts) {
    try {
      const { runBundle } = await import("./commands/bundle.js");
      const ret = await runBundle(options);
      if (typeof ret === "string") return ret;

      const { result, exitCode } = ret;
      finish("bundle", parentOpts, { exitCode }, () => report(result, options.reportFormat));
    } catch (err) {
      await failed("bundle", parentOpts, err);
    }
  },

  async agents(_options, parentOpts) {
    try {
      const { resolvedDsl } = await import("./generated/dsl/dsl-data.js");
      const YAML = await import("yaml");
      finish("agents", parentOpts, { exitCode: 0 }, (format) =>
        format === "json" ? JSON.stringify(resolvedDsl, null, 2) + "\n" : YAML.stringify(resolvedDsl, { lineWidth: 120 }) + "\n",
      );
    } catch (err) {
      fail("agents", parentOpts, 1, "UNEXPECTED", `Failed to output DSL: ${(err as Error).message}`);
    }
  },

  async extract(commands, options, parentOpts) {
    try {
      if (commands.length === 0 && !options.all) {
        fail("extract", parentOpts, 2, "INVALID_ARGS", "Specify command IDs or use --all");
        return;
      }
      const configResult = await loadConfig(
        parentOpts.config as string | undefined,
      );
      const files = options.file
        ? [options.file]
        : getContractFiles(configResult?.config);

      const allFlag = options.all;
      const cmdIds = allFlag ? [] : commands;

      const { runExtract } = await import("./commands/extract.js");
      const result = await runExtract(files, cmdIds, {
        format: outputFormat("extract", parentOpts),
        includeMeta: options.includeMeta,
      });
      finish("extract", parentOpts, { exitCode: 0 }, () => result.output);
    } catch (err) {
      await failed("extract", parentOpts, err);
    }
  },
};
