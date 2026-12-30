# CLI Contracts

[![npm version](https://img.shields.io/npm/v/cli-contracts.svg)](https://www.npmjs.com/package/cli-contracts)
[![license](https://img.shields.io/npm/l/cli-contracts.svg)](https://github.com/foo-log-inc/cli-contracts/blob/main/LICENSE)

A contract-first toolchain for CLI interfaces.

CLI Contracts is a contract-first toolchain for CLI interfaces. It does not implement your CLI. Instead, it defines the external contract of your CLI and uses that contract to generate types, documentation, wrappers, contract tests, and breaking-change reports.

CLI tools are APIs too — but most of them are documented manually, tested loosely, and changed without compatibility checks. CLI Contracts brings an OpenAPI-like contract-first workflow to command line interfaces: define the contract once, then validate, generate, test, and diff.

For teams that expose CLIs to users, CI/CD pipelines, automation scripts, and AI agents, CLI Contracts provides a single source of truth for commands, inputs, outputs, exit codes, generated files, streams, tests, and breaking changes.

## Why CLI Contracts?

CLIs are APIs. They have inputs, outputs, errors, compatibility concerns, and consumers — humans, scripts, CI jobs, and AI agents.

But unlike HTTP APIs, most CLIs do not have a contract-first workflow. Documentation drifts from implementation, breaking changes go undetected, and there is no standard way to validate that a CLI conforms to its own specification.

CLI Contracts brings an OpenAPI-like workflow to command line tools: define the contract once, then use it to generate types, docs, wrappers, tests, and breaking-change reports.

CLI Contracts can also provide AI-agent execution policies through **option-level effect declarations** and runtime introspection (`--introspect`). Effects declare what a command does to the outside world (file writes, network calls, risk levels, idempotency) at both command and option granularity, enabling deterministic policy derivation without hand-written metadata. The `x-agent` extension remains available for non-derivable supplementary information (rollback, human review, recommendations).

## What it does

Use the same contract to:

- **Define** commands, arguments, options, exit codes, stdout/stderr schemas, files, and streams in a single YAML contract
- **Validate** contracts for structural correctness, duplicate IDs, invalid refs, and exit code consistency
- **Generate** programs, types, CLI wrappers and JSON Schema constants in TypeScript, Go, Rust, Python and PHP, Markdown documentation, and custom output via Handlebars templates
- **Test** real CLI implementations against the contract
- **Diff** contract versions to detect breaking changes before release
- **Declare execution effects** — option-level and command-level effect declarations (writes, network, risk level, idempotency) with runtime introspection via `--introspect`
- **Declare AI-agent execution policies** — supplementary agent-facing metadata (rollback, human review, recommendations) via `x-agent`
- **Audit** contract design quality, propose `x-agent` policies, generate test cases, explain diffs, check LLM command conformance against the reference specification, and draft contracts from existing sources — all via LLM-backed commands

Key contract features:

- stdout, stderr, and generated files can be contracted per exit code with format and JSON Schema
- stdin/stdout/stderr streaming is modeled with framing, item schemas, and flush policies
- file arguments and options carry media types, encodings, and schemas
- `$ref` and shared components allow modular, reusable definitions

## Install

```bash
npm install --save-dev cli-contracts
```

CLI Contracts is a development-time toolchain. Install it as a devDependency and run commands via `npx` or npm scripts.

生成したアプリの実行に npm パッケージ `cli-contracts` は不要です。TypeScript の生成コードは外部のパッケージを import せず、Node.js 22 以上で実行します。Go・Rust・Python・PHP では、各言語の runtime が必要です（下の言語別の表を参照）。

## Quick Start

```bash
# Initialize a new contract
npx cli-contracts init --name my-tool

# Validate
npx cli-contracts validate

# Generate docs + code (requires cli-contracts.config.yaml)
npx cli-contracts generate

# Generate Markdown docs only
npx cli-contracts docs --output docs/cli-reference.md

# Run contract tests against a real CLI
npx cli-contracts test

# Detect breaking changes
npx cli-contracts diff old.yaml new.yaml

# Introspect derived execution policy without running
npx cli-contracts generate --introspect

# Audit contract design quality (requires agent-contracts-runtime)
npx cli-contracts audit cli-contract.yaml --adapter openai

# Check LLM command conformance against the reference specification
npx cli-contracts check-reference path/to/cli-contract.yaml --adapter openai

# Generate a contract draft from an existing README
npx cli-contracts suggest --from-readme README.md --adapter claude
```

After running `generate`, you get:

```
src/generated/
  types.ts       # argument/option interfaces, exit code unions, result types
  commands.ts    # typed CLI execution wrappers
  schemas.ts     # JSON Schema constants and exit code arrays
  program.ts     # program definition (createProgram + CommandHandlers + ProgramOptions + --introspect)
  program-parser.ts   # 引数の解析と help の組み立て
  program-runtime.ts  # 解析結果を契約の検査に渡す
  bc/cli-parser.ts    # コマンド、option、位置引数の登録順と解析の呼び出し
  bc/cli-program.ts   # 既定値、契約検査、handler への引数
  policy.ts      # deterministic policy derivation engine (when effects are declared)
docs/
  cli-reference.md  # human-readable CLI reference documentation
```

## Contract File

The primary artifact is `cli-contract.yaml`. It describes one or more CLI executables, their commands, inputs, outputs, and behavior.

```yaml
cli_contracts: 0.1.0

info:
  title: My CLI Contracts
  version: 1.0.0

command_sets:
  my-tool:
    summary: My command line tool.
    global_options:
      - name: verbose
        aliases: [v]
        schema:
          type: boolean
          default: false

    commands:
      users.import:
        summary: Import users from CSV.
        arguments:
          - name: input
            required: true
            description: Input CSV file.
            schema:
              type: string
            file:
              mode: read
              exists: true
              media_type: text/csv
        options:
          - name: dry-run
            aliases: [n]
            description: Validate only.
            schema:
              type: boolean
              default: false
        exits:
          '0':
            description: Import succeeded.
            stdout:
              format: json
              schema:
                $ref: '#/components/schemas/ImportResult'
          '2':
            description: Invalid argument.
            stderr:
              format: json
              schema:
                $ref: '#/components/schemas/Error'
        effects:
          risk_level: high
          requires_confirmation: true
          writes:
            - target: "user database"
              description: "Writes imported users to the database"
              idempotent: false
        x-agent:
          recommended_before_use:
            - Validate the CSV schema.
            - Run with --dry-run before actual import.

components:
  schemas:
    ImportResult:
      type: object
      required: [status, importedCount]
      properties:
        status:
          type: string
        importedCount:
          type: integer
          minimum: 0
    Error:
      type: object
      required: [code, message]
      properties:
        code:
          type: string
        message:
          type: string
```

### Top-level fields

| Field | Required | Description |
|---|:---:|---|
| `cli_contracts` | Yes | Specification version (`0.1.0`) |
| `info` | Yes | Title, version, description, license, contact |
| `program` | No | What the generated program does beyond the commands declared ([Program settings](#program-settings)) |
| `artifact_slots` | No | Named artifact slots declaring what the tool reads/writes at an abstract level |
| `command_sets` | Yes | One or more CLI executables or command groups |
| `components` | No | Shared schemas, examples, and reusable definitions |

### Program settings

`program` is optional, and so is each of its fields. The program of every language follows it.

```yaml
program:
  repeated_options: reject
  builtin_extract: false
```

| Field | Without it | Description |
|---|---|---|
| `repeated_options` | The last value given is used | `reject`: an option that takes one value (one that is not `repeatable`) is given once at most. The program rejects an invocation that gives it again, the same value included, by whichever spelling and on whichever side of the command's name (`error: option '-s, --stack <name>' cannot be given more than once`, code `commander.repeatedOption`). An option without a value (`--force --force`) is not limited |
| `builtin_extract` | The program has the command, unless the contract declares a command `extract` | `false`: the program has no built-in `extract` command |

### Command set fields

| Field | Required | Description |
|---|:---:|---|
| `executable` | No | User-facing executable name. Defaults to the command set key |
| `summary` | No | Short description |
| `commands` | Yes | Map of commands keyed by stable command ID |
| `global_options` | No | Options accepted by all commands in this set. An option of a command uses none of their aliases and long flags (`validate` reports it as `global-option-overlap`) |
| `env` | No | Public environment variables (part of the interface) |
| `x-stdin` | No | Declares stdin policy for the command set (e.g. no command reads from stdin) |

### Command fields

| Field | Required | Description |
|---|:---:|---|
| `summary` | Yes | Short description |
| `description` | No | Long description |
| `path` | No | CLI subcommand path override. Defaults to ID with `.` replaced by spaces |
| `usage` | No | Human-readable usage examples |
| `arguments` | No | Positional arguments |
| `options` | No | Named options and flags |
| `effects` | No | Base execution effects (always active regardless of options) |
| `constraints` | No | Input constraints (`mutuallyExclusive`, `requiredOneOf`, `requiredTogether`) — see [Constraints](#constraints) |
| `streams` | No | stdin/stdout/stderr contracts during execution |
| `signals` | No | OS signals the command handles |
| `exits` | Yes | Exit-code keyed output contracts |
| `examples` | No | Usage examples |
| `x-agent` | No | AI agent supplementary metadata (non-derivable info only) |

### Path derivation

The CLI invocation path is derived from the command ID by replacing `.` with spaces:

```
command set key: my-tool
command ID:      users.import  →  my-tool users import
command ID:      init          →  my-tool init
```

An explicit `path` field can override this when the CLI syntax differs from the ID.

### Arguments

| Field | Required | Description |
|---|:---:|---|
| `name` | Yes | Argument name |
| `index` | No | Not used: the generated program and command wrappers take the arguments in the order of the `arguments` array, whatever their `index` |
| `required` | No | Whether the argument is required |
| `description` | No | Description |
| `schema` | No | JSON Schema for the value. The type `array` needs `variadic: true`, and the type is not `object` (`validate` reports it as `argument-value-type`; the schema that a `$ref` names is not read) |
| `file` | No | File contract if the value is a file path |
| `variadic` | No | Accepts multiple values |

### Options

| Field | Required | Description |
|---|:---:|---|
| `name` | Yes | Long option name without `--` |
| `aliases` | No | Short aliases without `-`. A generated program registers one alias of an option (see [Generators](#generators)) |
| `required` | No | Whether the option is required: a generated program rejects an invocation that leaves it out, unless it has a default (see [Generators](#generators)) |
| `value_name` | No | Display name for the value |
| `description` | No | Description |
| `schema` | No | JSON Schema for the value. The type `array` needs `repeatable: true`, and `items` of a type other than `array` and `object`; the type is not `object` (`validate` reports it as `option-value-type`; the schema that a `$ref` names is not read) |
| `file` | No | File contract if the value is a file path |
| `effects` | No | Execution effects triggered when the option is active |
| `repeatable` | No | Can be specified multiple times, each time with one value (`--tag a --tag b`); the program collects the values in the order given. The `schema` is that of each value, or an `array` whose `items` are; a command wrapper takes an array of the values (`number[]` for `items: { type: number }`). In the TypeScript program, an option of a command without positional arguments whose `value_name` ends with `...` (including a command that has subcommands and an action of its own) also takes the values that follow, up to the next option (`--tag a b`), and the handler receives an array, with `repeatable` or without it (a schema of the type `array` needs `repeatable`). Each occurrence takes one value in a command with a positional argument, for a global option read at a level that has subcommands (as in `prog --tag a sub`), and for a global option without `repeatable` |

### Exit codes

`exits` is a map keyed by exit code (0–255). Each exit defines what the command outputs.

```yaml
exits:
  '0':
    description: Success.
    stdout:
      format: json
      schema:
        $ref: '#/components/schemas/Result'
  '2':
    description: Invalid argument.
    stderr:
      format: json
      schema:
        $ref: '#/components/schemas/Error'
```

Each exit can specify `stdout`, `stderr`, and `files` (generated files). Output contracts have:

| Field | Required | Description |
|---|:---:|---|
| `format` | Yes | `json`, `yaml`, `text`, `ndjson`, `table`, etc. Can be a dynamic expression (e.g. `'{options.report-format}'`) |
| `required` | No | Whether this output is required (default: `true` when defined) |
| `schema` | No | JSON Schema or `$ref` for the output |
| `schemaNote` | No | Clarification about when the schema applies (e.g. conditional on an option) |
| `examples` | No | Named examples |

### File contracts

Arguments or options whose values point to files can declare file contracts:

```yaml
file:
  mode: read          # read, write, append, readWrite
  exists: true        # must exist before execution
  media_type: text/csv
  encoding: utf-8
  schema:
    $ref: ./schemas/input.schema.json
```

A program cli-contracts generates rejects, before a command's handler runs, a value the invocation gives to an argument or an option whose file contract declares `exists: true` when nothing exists at that path (relative to the working directory; a directory exists). A default the invocation does not give is not checked. The other fields are not checked by the program: reading the file and checking its contents remain the handler's.

### Constraints

`constraints` declares relationships between a command's options and arguments:

| Field | Description |
|---|---|
| `mutuallyExclusive` | Groups of names; at most one name per group may be supplied |
| `requiredOneOf` | One group of names (a list of names), or groups of names (a list of lists); at least one name of each group must be supplied |
| `requiredTogether` | Groups of names that must all be supplied together |

```yaml
constraints:
  mutuallyExclusive:
    - [json, yaml]
  requiredOneOf: [input, stdin]
  requiredTogether:
    - [cert, key]
```

A command that needs one name of each of several groups lists the groups:

```yaml
constraints:
  requiredOneOf:
    - [from, in]
    - [out, shared-types-out]
```

**Enforcement layer.** At **contract-validation time**, cli-contracts checks the references of `constraints`: every name listed in `mutuallyExclusive`, `requiredOneOf`, or `requiredTogether` must resolve to a real option name, option alias, or argument name declared on the same command (or a command-set global option). An unresolvable name is reported as a `constraint-unknown-reference` **error** (it is almost always a typo or a renamed field that would make the constraint meaningless).

At **run time**, the programs cli-contracts generates (in every language) enforce the constraints: before a command's handler runs, an invocation that gives more than one name of a `mutuallyExclusive` group, none of the names of a `requiredOneOf` group, or some but not all names of a `requiredTogether` group is rejected as an invalid argument (see [Generators](#generators)). A name is given when the invocation gives the option (its default does not count) or gives the argument a value. A CLI that does not run on a generated program enforces the constraints in its own argument parser.

### Streams

`streams` models stdin/stdout/stderr during execution (as opposed to `exits`, which models output at exit).

```yaml
streams:
  stdin:
    required: true
    format: ndjson
    framing:
      type: line-delimited
      delimiter: '\n'
    item_schema:
      $ref: '#/components/schemas/LogEvent'
  stdout:
    format: ndjson
    framing:
      type: line-delimited
    item_schema:
      $ref: '#/components/schemas/FilteredEvent'
    flush:
      policy: perItem
```

### Signals

```yaml
signals:
  SIGINT:
    description: Gracefully stops processing and flushes output.
  SIGTERM:
    description: Immediately terminates.
```

### Artifact Slots

`artifact_slots` declares what a tool reads and writes at an abstract level, without referencing any specific project artifact. Each slot has a name, optional description, and a direction (`read`, `write`, or `readwrite`).

```yaml
artifact_slots:
  spec-source:
    description: "Specification files to lint/verify"
    direction: read
  design-models:
    description: "Design model definitions"
    direction: read
  implementation-source:
    description: "Source code for annotation/traceability check"
    direction: read
  generated-output:
    description: "Files generated from models"
    direction: write
```

| Field | Required | Description |
|---|:---:|---|
| `description` | No | What this slot represents |
| `direction` | Yes | `read`, `write`, or `readwrite` |

Slots are domain-agnostic. The binding of slots to concrete project artifacts is handled by `artifact_bindings` in agent-contracts, not in cli-contracts.

When `artifact_slots` is declared, command effects can reference slot names instead of free-text targets:

```yaml
commands:
  lint:
    effects:
      reads: [spec-source, design-models]
      writes: []
  build:
    effects:
      reads: [spec-source, design-models]
      writes: [generated-output]
```

The validator checks that slot references in `effects.reads` / `effects.writes` exist in the document-level `artifact_slots`. Referencing an undefined slot produces a validation error.

### Effects

Commands and options can declare execution effects. Effects support two formats for `reads` and `writes`:

- **Slot references** (string array) — references to `artifact_slots` entries, used when slots are declared
- **Descriptive objects** (object array) — free-text targets with metadata, used when slots are not declared

Slot reference format:

```yaml
effects:
  reads: [spec-source, design-models]
  writes: [generated-output]
```

Descriptive object format:

```yaml
effects:
  risk_level: high
  requires_confirmation: true
  writes:
    - target: "user database"
      description: "Writes imported users to the database"
      idempotent: false
  network:
    description: "Calls external LLM API"
    domains: ["api.openai.com"]
    idempotent: true
    idempotency_key: "request hash"
```

### Extensions (`x-*`)

Properties prefixed with `x-` carry domain-specific metadata. The `x-agent` extension provides non-derivable agent-facing supplementary information:

```yaml
x-agent:
  expectedDurationMs: 60000
  retryableExitCodes: [1, 12]
  recommended_before_use:
    - Validate the CSV schema.
    - Run with --dry-run before actual import.
  rollback:
    strategy: "git checkout"
```

## Config File

`cli-contracts.config.yaml` defines how tooling validates, generates, and tests. The contract defines **what** the interface is; the config defines **how** to process it.

```yaml
version: 0.1.0

input:
  files:
    - cli-contract.yaml

generators:
  typescript:
    enabled: true
    output: ./src/generated
    templates: builtin:typescript
    options:
      emitTypes: true
      emitClient: true
      emitValidators: true
      emitProgram: true

  markdown:
    enabled: true
    output: ./docs/cli-reference.md
    templates: builtin:markdown
    options:
      includeSchemas: true
      includeExtensions: true

execution_profiles:
  local:
    default: true
    command_sets:
      my-tool:
        command: my-tool

contract_tests:
  enabled: true
  profile: local
  cases_dir: ./tests/cli-contracts
  timeout_ms: 30000
```

## CLI Commands

| Command | Description |
|---|---|
| `cli-contracts init` | Initialize a contract file or project layout |
| `cli-contracts validate` | Validate contract syntax, refs, and structure |
| `cli-contracts generate` | Run code generators from config |
| `cli-contracts docs` | Generate Markdown documentation |
| `cli-contracts test` | Run contract tests against a real CLI |
| `cli-contracts diff [old] [new]` | Detect breaking changes between versions |
| `cli-contracts extract` | Extract a subset of the contract for specific commands |
| `cli-contracts propose-agent-policy [contract]` | Detect missing or inconsistent `x-agent` policies via LLM |
| `cli-contracts audit [contract]` | Semantic audit of CLI contract design quality |
| `cli-contracts propose-tests [contract]` | Propose contract test cases via LLM analysis |
| `cli-contracts explain-diff [old] [new]` | Explain contract diff in human- and agent-readable form |
| `cli-contracts check-reference [contract]` | Check LLM command conformance against the reference specification |
| `cli-contracts suggest` | Generate a contract draft from existing CLI sources |

### Global options

| Option | Alias | Description |
|---|---|---|
| `--config <file>` | `-c` | Path to `cli-contracts.config.yaml` |
| `--verbose` | `-v` | Enable verbose output |
| `--format <format>` | `-F` | Output format for core commands (`yaml` or `json`). Does not apply to LLM commands which use `--report-format` |
| `--quiet` | `-q` | Suppress informational/verbose output only. Does not suppress primary structured stdout |
| `--introspect` | | Output derived execution policy as JSON without executing the command (generated when effects are declared) |
| `--version` | `-V` | Print version |
| `--help` | `-h` | Show help |

### init

| Option | Alias | Default | Description |
|---|---|---|---|
| `--name <name>` | `-n` | | Executable name for the initial command set |
| `--multi-command-set` | `-m` | `false` | Scaffold multiple command sets |
| `--output <dir>` | `-o` | `.` | Output directory |
| `--with-config` | | `false` | Also generate `cli-contracts.config.yaml` |

### validate

| Option | Alias | Default | Description |
|---|---|---|---|
| `--file <files...>` | `-f` | config input | Contract file(s) to validate |
| `--strict` | | `false` | Treat warnings as errors |
| `--resolve-refs`, `--no-resolve-refs` | | `true` | Resolve and validate external `$ref` targets |

### generate

| Argument | Description |
|---|---|
| `[generators...]` | Generator name(s) to run. If omitted, all enabled generators run. A name the config does not declare ends the command with exit code 2 |

| Option | Alias | Default | Description |
|---|---|---|---|
| `--file <files...>` | `-f` | config input | Contract file(s) |
| `--output <dir>` | `-o` | | Override output directory |
| `--dry-run` | `-n` | `false` | Show what would be generated |
| `--clean` | | `false` | Remove the output of the generators that run, once, before any of them writes |

### docs

| Option | Alias | Description |
|---|---|---|
| `--file <files...>` | `-f` | Contract file(s) |
| `--output <file>` | `-o` | Output file path |

### test

| Option | Alias | Default | Description |
|---|---|---|---|
| `--profile <name>` | `-p` | | Execution profile to use. A profile the config does not declare ends the command with exit code 2 |
| `--case <ids...>` | | | Run specific test case(s) by ID. An ID that no test case has ends the command with exit code 2 |
| `--cases-dir <dir>` | | | Test case directory |
| `--timeout <ms>` | `-t` | `contract_tests.timeout_ms` of the config, else `30000` | Timeout per test case |
| `--bail` | | `false` | Stop on first failure |

### diff

| Argument | Description |
|---|---|
| `<old>` | Path to the old contract file |
| `<new>` | Path to the new contract file |

| Option | Alias | Default | Description |
|---|---|---|---|
| `--breaking-only` | | `false` | Only report breaking changes |

### propose-agent-policy

| Argument | Description |
|---|---|
| `[contract]` | Contract file to analyze (mutually exclusive with `--file`) |

| Option | Default | Description |
|---|---|---|
| `--file <file>` | `-f` | Contract file to analyze (alternative to positional argument) |
| `--adapter <name>` | | LLM adapter (`mock`, `claude`, `openai`) |
| `--model <name>` | | Model name to pass to the adapter |
| `--show-prompt` | `false` | Output the constructed prompt without calling the LLM API |
| `--fail-on <level>` | `error` | Minimum severity that causes a non-zero exit (`warning`, `error`, `critical`) |
| `--output <file>` | | Write result to a file instead of stdout |
| `--report-format <fmt>` | `json` | Output format (`json`, `text`, or `yaml`) |

### audit

| Argument | Description |
|---|---|
| `[contract]` | Contract file to audit (mutually exclusive with `--file`) |

| Option | Default | Description |
|---|---|---|
| `--file <file>` | `-f` | Contract file to audit (alternative to positional argument) |
| `--checks <check>` | all | Audit dimension to run (`agent-policy`, `responsibility`, `exit-code`, `output-schema`, `breaking-risk`); repeat the option for several (`--checks agent-policy --checks exit-code`) |
| `--adapter <name>` | | LLM adapter (`mock`, `claude`, `openai`) |
| `--model <name>` | | Model name to pass to the adapter |
| `--show-prompt` | `false` | Output the constructed prompt without calling the LLM API |
| `--fail-on <level>` | `error` | Minimum severity that causes a non-zero exit |
| `--output <file>` | | Write result to a file instead of stdout |
| `--report-format <fmt>` | `json` | Output format (`json`, `text`, or `yaml`) |

### propose-tests

| Argument | Description |
|---|---|
| `[contract]` | Contract file to analyze (mutually exclusive with `--file`) |

| Option | Default | Description |
|---|---|---|
| `--file <file>` | `-f` | Contract file to analyze (alternative to positional argument) |
| `--adapter <name>` | | LLM adapter (`mock`, `claude`, `openai`) |
| `--model <name>` | | Model name to pass to the adapter |
| `--show-prompt` | `false` | Output the constructed prompt without calling the LLM API |
| `--fail-on <level>` | `error` | Minimum severity that causes a non-zero exit |
| `--output <file>` | | Write result to a file instead of stdout |
| `--report-format <fmt>` | `json` | Output format (`json`, `text`, or `yaml`) |

### explain-diff

| Argument | Description |
|---|---|
| `[old]` | Path to the old (base) contract file |
| `[new]` | Path to the new (head) contract file |

| Option | Default | Description |
|---|---|---|
| `--base <ref>` | | Git ref for the base version |
| `--head <ref>` | | Git ref for the head version |
| `--contract-path <path>` | `cli-contract.yaml` | Contract file path within the repository (used with `--base`/`--head`) |
| `--adapter <name>` | | LLM adapter (`mock`, `claude`, `openai`) |
| `--model <name>` | | Model name to pass to the adapter |
| `--show-prompt` | `false` | Output the constructed prompt without calling the LLM API |
| `--fail-on <level>` | `error` | Minimum severity that causes a non-zero exit |
| `--output <file>` | | Write result to a file instead of stdout |
| `--report-format <fmt>` | `json` | Output format (`json`, `text`, or `yaml`) |

### suggest

At least one `--from-*` option is required.

| Option | Default | Description |
|---|---|---|
| `--from-readme <file>` | | Path to a README file to extract CLI information from |
| `--from-help <file>` | | Path to a file containing `--help` output |
| `--from-source <file>` | | Path to CLI source code file |
| `--adapter <name>` | | LLM adapter (`mock`, `claude`, `openai`) |
| `--model <name>` | | Model name to pass to the adapter |
| `--show-prompt` | `false` | Output the constructed prompt without calling the LLM API |
| `--fail-on <level>` | `error` | Minimum severity that causes a non-zero exit (`warning`, `error`, `critical`) |
| `--output <file>` | | Write result to a file instead of stdout |
| `--report-format <fmt>` | `json` | Output format (`json`, `text`, or `yaml`) |

### check-reference

Verifies whether LLM-powered commands in a target `cli-contract.yaml` conform to the cli-contracts reference specification. Performs deterministic pre-analysis (option presence, exit code coverage, schema structure, x-agent metadata) and uses LLM for semantic evaluation of overall conformance quality.

| Argument | Description |
|---|---|
| `[contract]` | Contract file to check (mutually exclusive with `--file`) |

| Option | Default | Description |
|---|---|---|
| `--file <file>` / `-f` | | Contract file to check (alternative to positional argument) |
| `--adapter <name>` | | LLM adapter (`mock`, `claude`, `openai`) |
| `--model <name>` | | Model name to pass to the adapter |
| `--show-prompt` | `false` | Output the constructed prompt without calling the LLM API |
| `--fail-on <level>` | `error` | Minimum severity that causes a non-zero exit (`warning`, `error`, `critical`) |
| `--output <file>` | | Write result to a file instead of stdout |
| `--report-format <fmt>` | `json` | Output format (`json`, `text`, or `yaml`) |

Conformance checks include:

- Standard LLM option set (`--adapter`, `--model`, `--show-prompt`, `--fail-on`, `--output`, `--report-format`)
- Exit code coverage (0, 1, 10, 11, 12)
- `x-agent` metadata (`safe_dry_run_option`, `expectedDurationMs`, `retryableExitCodes`, and `sideEffectNote` for a command that declares no effects on the command or its options; `validate` reports it as deprecated for a command that does)
- Stdout schema conformance to the agent-contracts canonical `agent-audit-result` / `agent-finding` schema (via `$ref` or compatible inline definition)
- `agent-evidence` base property alignment (`kind`, `target`, `location`, `excerpt`)
- `agent-recommended-action` property alignment (`kind`, `title`, `command`, `target`, `rationale`)
- Deprecated inline handoff schema detection (`x-schema-source: handoff`)

For full details on every command, option, exit code, and output schema, see the [CLI Reference](docs/cli-reference.md).

## Generators

Generated code is intended to keep the CLI interface aligned with the contract. Business logic remains in your application code.

### TypeScript (`builtin:typescript`)

型、コマンドの wrapper、引数を解析するプログラム、ポリシーの導出処理を契約から生成する。生成物の import は `node:` と生成物どうしだけで、実行には Node.js 22 以上を使う。

```
src/generated/
  index.ts       # re-exports
  types.ts       # argument/option interfaces, exit code unions, result types
  commands.ts    # typed CLI execution wrappers
  schemas.ts     # JSON Schema constants and exit code arrays
  program.ts     # program definition (createProgram + CommandHandlers + ProgramOptions + --introspect)
  program-parser.ts   # 引数の解析と help の組み立て
  program-runtime.ts  # 解析結果を契約の検査に渡す
  bc/cli-parser.ts    # コマンド、option、位置引数の登録順と解析の呼び出し
  bc/cli-program.ts   # 既定値、契約検査、handler への引数
  policy.ts      # deterministic policy derivation engine (when effects are declared)
```

Example generated types:

```typescript
export type UsersImportExitCode = 0 | 2 | 10;

export type UsersImportExitResult =
  | { exitCode: 0; stdout: ImportResult }
  | { exitCode: 2; stderr: Error }
  | { exitCode: 10; stdout?: ImportResult; stderr: Error };
```

A command wrapper in `commands.ts` runs the CLI with the command's arguments and options and returns its exit code with what it wrote to stdout and stderr. Its last parameter (optional) sets how the CLI runs: `cwd`, the working directory of the CLI's process (this process's when absent), and `stdio`, `pipe` (the default) or `inherit`. With `inherit`, the CLI reads and writes this process's stdin, stdout and stderr, and the wrapper returns its exit code only (`{ exitCode }`). A CLI that cannot be started, or is ended by a signal, has the exit code 1, with either `stdio`. The command wrappers of the other languages take the same options (see [Go, Rust, Python and PHP](#go-rust-python-and-php-builtingo-builtinrust-builtinpython-builtinphp)).

The wrappers of every language run the CLI with the command's path, its arguments and its options (`--name value`, given once per value for a repeatable option). A value of two characters or more that begins with `-` is given so that the CLI reads it as a value: an option's value as `--name=value`, and when an argument is such a value, the options come before the arguments and the arguments after `--`. A call without such a value runs the CLI with the same arguments as before; a CLI that does not accept `--name=value` or `--` fails a call with such a value. The TypeScript wrapper keeps the whole of what the CLI writes, and with `pipe` closes the CLI's stdin.

```typescript
import { microContractsGenerate } from "./generated/commands.js";

const { exitCode } = await microContractsGenerate("micro-contracts", { config: "micro-contracts.config.yaml" }, { cwd: projectRoot, stdio: "inherit" });
```

The generated `program.ts` allows contract-driven CLI wiring:

```typescript
import { createProgram } from "./generated/program.js";

const program = createProgram({
  async usersImport(input, options, parentOpts) {
    // only implement handlers — interface comes from the contract
  },
}, "1.0.0");

await program.parse();
```

`createProgram` also takes a loader of the handlers (`CommandHandlersLoader`, a function that returns a promise of the `CommandHandlers`) in place of the handlers. The program calls it when it runs a command, once for the program, so an invocation that only writes the version, the help or an invalid-argument error does not load the modules of the handlers: `createProgram(async () => (await import("./handlers.js")).handlers, "1.0.0")`. The handlers the loader gives are typed by `CommandHandlers` as the handlers given directly are. A failure of the loader is the failure of the command that called it, and of every later command of the same program.

The program passes each option to the handler as given, with its default when the invocation does not give it. It rejects an invocation that leaves out a `required` option (of the command or of its command set's global options) before the handler runs, as a missing mandatory option (`error: required option '<flags>' not specified`, code `commander.missingMandatoryOptionValue`); a default gives the option its value. The handler's option type therefore marks a `required` option, and one with a default, as present, and any other option as possibly absent. Only the TypeScript handler's type marks this; the handlers of the other languages keep a `required` option optional in their type (`*string` in Go, `Option<String>` in Rust), and receive a value for it because the program rejects an invocation without it before the handler runs. The type of the options a handler receives is named `<Command>HandlerOptions` in every language (`DeployAppHandlerOptions` for the command `deploy-app`: a type alias exported by `program.ts` and `index.ts` in TypeScript, a struct in Go and Rust, a `TypedDict` in Python, a PHPStan type alias of `CommandHandlers` in PHP). Each option is a string as given, a boolean, or the strings of a repeatable option, whatever the type of its schema; the client's `<Command>Options` (types.ts) is another type, of the values a caller gives the command wrapper (a number for a `number` schema). The handler's second parameter (`parentOpts`) holds the option values of the command and its ancestors: the global options of the command set and the command's own options, typed by the same rule (`global_options: [{ name: root, schema: { type: string, default: "." } }]` gives `parentOpts.root` the type `string`). A command set without global options, and a command without options, give `Record<string, never>`.

Generating a program fails, with an error that names the option and how to change it, when the contract declares an option the program could not register as declared: an option of a command that uses `--version` or `-V` (the program prints its version with them), or an alias or a long flag of a global option the program registers (the global options of the first command set, and `--introspect` in a contract that declares effects); a global option of a command set after the first that the first command set does not declare the same way apart from its description (the program's global options are those of the first command set); or an option with more than one alias. `validate`, `diff` and the generations without a program (TypeScript with `emitProgram: false`, docs, custom templates) accept these contracts; the Go, Rust, Python and PHP generators always generate a program, so they fail.

Arguments the program rejects before any handler runs (an unknown option, an option without its value, a missing argument, a value outside the enum the contract declares for an option or an argument, a value that does not match the `pattern` of its schema, a value of an `integer` schema that is not an integer in decimal (`-?[0-9]+`) or of a `number` schema that is not a number as JSON writes one (`-?[0-9]+(\.[0-9]+)?([eE][+-]?[0-9]+)?`, as `80.5`, `1e2` and `5E-1`; the integer digits may begin with zeros, as an integer's; not a sign `+`, spaces, `0x`, `.5`, `5.`, `Infinity` or the empty text), or that is below its `minimum`, at or below its `exclusiveMinimum`, above its `maximum` or at or above its `exclusiveMaximum`, a `required` option left out, an invocation that breaks the command's [constraints](#constraints), the built-in `extract` command given neither a command ID nor `--all` (`error: argument 'commands' or option '-a, --all' is required`, code `commander.missingMandatoryOptionValue`, as a `requiredOneOf` of a command) or a command ID the contract does not declare (code `commander.invalidArgument`, with the IDs it takes), an option given again where `repeated_options` is `reject` ([Program settings](#program-settings)), a file that must exist and does not ([File contracts](#file-contracts)), no subcommand of a command that has subcommands) end with the program's message and exit 1, unless `createProgram` is given `onUsageError`. For an option that takes many values or a variadic argument, the `enum`, `pattern`, `type: integer`, `type: number`, `minimum`, `maximum`, `exclusiveMinimum` and `exclusiveMaximum` of the schema's `items` (else of the schema) apply to each value. An integer or a number is compared with its bounds exactly, whatever its number of digits and its exponent (a bound written with an exponent, `1e-7`, is the number it is); a `minimum` or `maximum` of an integer that is not an integer allows the integers on its side of it (`maximum: 2.5` allows 2). The message of an integer or a number names the bound and not the value (`error: option '-d, --depth <n>' argument is invalid. Expected at least 1.`, `Expected at most 5.`, `Expected more than 0.`, `Expected less than 1.5.`, `Expected an integer.`, `Expected a number.`; code `commander.invalidArgument`). A pattern is matched as ECMA-262 matches it with the `u` flag (`RegExp.prototype.test`: a part of the value matches unless the pattern is anchored with `^` and `$`), by the same automaton in every language; generating a program fails for a pattern that uses a back reference, a lookahead or lookbehind, `\b` or `\B`, or `\p{…}`. 未知のコマンドや option では打った語と値を診断に含めず、宣言されたコマンド・option の名前に近いものがある場合に、その名前だけを `(Did you mean lint?)` の形で添える（コマンドと option。近いかどうかは、TypeScript では生成物の `program-parser.ts`、ほかの言語では各ライブラリの基準）。値を取らない option に `--strict=true` と指定すると、TypeScript では `commander.unknownOption` になる。 The messages of a value outside an enum, of a value that does not match a pattern or is not an integer or a number in its range, and of a file that does not exist do not repeat the value, which may be a secret given in the wrong place. `onUsageError` receives the error (`code`, `exitCode`, `message`) and the command it arose in (`name()` and `exitCodes`, the exit codes the contract declares for the command), writes what the contract declares for invalid arguments, and returns the exit code; the program then writes nothing of its own. A command that has subcommands, invoked without one, is rejected with the code `commander.help` and its help as the message (without a handler, the program writes that help to stderr). Help and version asked for are not errors and keep their own exits. `program.parse()` returns a promise that settles once the handler has run.

```typescript
const program = createProgram(handlers, "1.0.0", {
  onUsageError(error) {
    process.stderr.write(JSON.stringify({ code: "INVALID_ARGS", message: error.message }) + "\n");
    return 2;
  },
});
```

#### 0.37.18 以前からの移行

1. TypeScript の生成物には外部の実行時依存が無い。以前に加えた `commander` は、生成し直した後にアプリの依存から外してよい。ほかの言語では生成器と対応する版の runtime に更新する。Rust は 1.85 以上を使用する。
2. 既存の設定で `cli-contracts generate` を実行し、プログラムと runtime の生成ファイルをまとめて更新する。TypeScript の `runtimeImport` は互換用に受け取り、生成には使わない。設定から削除できる。
3. TypeScript は `bc/cli-parser.ts` と `bc/cli-program.ts` を直接コンパイルする。以前の生成物だけを置いた `bc/bc-runtime/` が残っていれば削除できる。ビルド時にそのディレクトリをコピーする手順も不要になる。

#### 構文の互換性

各言語で共通に受理する呼び出しでは、同じコマンドの handler に渡す引数と option、契約の検査、終了値、出力先を揃える。明示した反復値には既定値を混ぜない。構文、help と version の体裁、構文エラーの診断文は、TypeScript では生成物の `program-parser.ts`、ほかの言語では各ライブラリに従う。公開 API で種類を区別できない構文エラーの code は `commander.usageError` になる。

- help は `prog cmd --help` で表示する。Python と PHP には `prog help cmd` の疑似コマンドがない。空の path のコマンドは名前を省略して呼ぶ。TypeScript だけが隠し名も受理する。ほかの言語で `fmt format a.go` と書くと `format` も位置引数になる。
- 子の option は `fmt version-info --width 48` のように子の後に置く。親子に同名の option があり `fmt --width 48 version-info` と書くと、Go は子の `width` に値を渡し、Rust はエラーになる。
- 親だけの option を子の前に置いた `fmt --check version-info` は、Go と Rust ではエラーになる。TypeScript、Python、PHP は親の `format` を実行し、`version-info` を位置引数として渡す。
- global option は子の前後で指定できる。組み込みの `extract` と名前または別名が重なる場合、その global option は `extract` の前に置く。例えば `prog --format text extract --format json` では、親に `text`、`extract` に `json` が渡る。
- 契約が `-h` を使うコマンドでは、help は `--help` で表示する。global option が `-h` を使う場合は全コマンドに適用する。
- Go では pflag が `--color=false` や `--verbose=1` を受理する。共通の構文では値を取らない flag に `=` を付けない。
- Python では可変長の位置引数を option で分けると、`review a --format q b` はエラーになる。`review --format q a b` のように位置引数をまとめて指定する。
- 負数を含む option は `--limit=-5`、負の指数表記は `--weight=-5E-1` のように渡す。PHP は空白で区切った負数を、Python は空白で区切った負の指数表記を拒否する場合がある。Rust で負数を許すのは数値型の宣言だけで、指数表記の受理は clap に従う。文字列の位置引数が `-` で始まるときは `users remove -- -1 x` のように `--` を置く。

### Go, Rust, Python and PHP (`builtin:go`, `builtin:rust`, `builtin:python`, `builtin:php`)

Generates, from the same contract, a program, types, command wrappers and JSON Schema constants in each language:

| File (Go / Rust / Python / PHP) | Contents |
|---|---|
| `program.go` / `program.rs` / `program.py` / `Program.php` + `CommandHandlers.php` | The command tree, the handler interface, and the function that creates the program |
| `types.go` / `types.rs` / `types.py` / `Types.php` + `<Cmd>Args.php`, `<Cmd>Options.php` | The component schemas' types, each command's arguments, options, exit codes and exit results |
| `commands.go` / `commands.rs` / `commands.py` / `Commands.php` | A wrapper per command that runs the CLI with typed arguments and options |
| `schemas.go` / `schemas.rs` / `schemas.py` / `Schemas.php` | The component schemas as JSON Schema, and each command's exit codes |
| `policy.go` / `policy.rs` / `policy.py` / `Policy.php` | The policy definitions and their derivation (when the contract declares effects) |
| `contract.go` / `contract.rs` / `contract.py` / `Contract.php` | The contract as YAML and JSON (when generated with `cli-contracts generate`) |

各 runtime が引数解析ライブラリを呼び出す。`--introspect`、`--show-prompt`、組み込みの `extract` の出力は共通の conformance 試験で比較する。

| Language | Runtime | Generator options |
|---|---|---|
| Go | module `github.com/foo-log-inc/cli-contracts/go` (import path `github.com/foo-log-inc/cli-contracts/go/cli_contracts_runtime`), Go 1.21 以上、Cobra v1.10.2 と pflag v1.0.9 | `package` (required): the package name of the generated files |
| Rust | crate [`cli_contracts_runtime`](https://crates.io/crates/cli_contracts_runtime), Rust 1.85 以上、clap 4.6.10 | — (the generated files form a module: `mod.rs` and its submodules) |
| Python | [`cli-contracts-runtime`](https://pypi.org/project/cli-contracts-runtime/) (import name `cli_contracts_runtime`), Python 3.10 以上、標準の argparse | — (the generated files form a package: `__init__.py` and its modules) |
| PHP | `cli-contracts/runtime` (namespace `CliContracts\Runtime`) in [`php/`](php/), PHP 8.1 以上、`ext-mbstring`、Symfony Console（`^6.4.51 \|\| ^7.4 \|\| ^8.2`）の ArgvInput と InputDefinition。Packagist 未公開 | `namespace` (required): the namespace of the generated classes |

```yaml
generators:
  go:
    enabled: true
    output: ./internal/cli
    templates: builtin:go
    options:
      package: cli
  php:
    enabled: true
    output: ./src/Cli
    templates: builtin:php
    options:
      namespace: App\Cli
```

A command wrapper runs the CLI as the TypeScript wrapper does, and takes the same options of how it runs (the working directory, and the standard streams `pipe` or `inherit`; with `inherit`, `stdout` and `stderr` of the result are empty):

| Language | How the options are given |
|---|---|
| Go | the variadic last parameter `execOptions ...rt.ExecOptions` (`rt.ExecOptions{Cwd: dir, Stdio: rt.StdioInherit}`); without it, the defaults |
| Rust | the function `<name>_with_exec(…, exec: &rt::ExecOptions)` (`rt::ExecOptions { cwd: Some(dir), stdio: rt::Stdio::Inherit }`); `<name>(…)` runs it with `rt::ExecOptions::default()` |
| Python | the keyword parameter `exec_options=rt.ExecOptions(cwd=dir, stdio="inherit")` |
| PHP | the last parameter `?Rt\ExecOptions $exec = null` (`exec: new Rt\ExecOptions(cwd: $dir, stdio: 'inherit')`) |

A handler receives the command's arguments, its own options, given or defaulted (keyed as the TypeScript program keys them, `dry-run` → `dryRun`) and the option values of the command and its ancestors, and returns the exit code. The handler of a command that takes `--adapter` returns the prompt it built too, which the program writes with `--show-prompt`. See each runtime's README for an example: [Go](go/README.md), [Rust](rust/cli_contracts_runtime/README.md), [Python](python/README.md), [PHP](php/README.md).

### Markdown (`builtin:markdown`)

Generates human-readable CLI reference documentation with command tables, option tables, exit code contracts, schema property tables, and collapsible JSON Schema details.

### Custom (Handlebars)

Custom generators use Handlebars templates with a manifest:

```
templates/go/
  generator.yaml
  types.go.hbs
  command.go.hbs
```

```yaml
name: go
description: Generate Go command wrappers.
entrypoints:
  - template: types.go.hbs
    output: '{{options.packageName}}/types.go'
  - template: command.go.hbs
    output: '{{options.packageName}}/{{commandSet.id}}_commands.go'
    each: command_sets
```

`each` names a list of the contract (`command_sets`, or `commandSets` in camelCase; any other value is an error), and the entry writes one file for each element, which the template reads as `commandSet`. The data of a template, the output paths and the helpers are in [docs/custom-templates.md](docs/custom-templates.md).

## Contract Tests

Contract tests verify that a real CLI implementation conforms to the contract by executing the actual command and checking its outputs.

Each test case:

- Invokes the real command via an execution profile, with its arguments and options given as the command wrappers give them, and the case's `stdin` (or an empty stdin)
- A case file has no other keys than `id`, `commandSet`, `command`, `profile`, `args`, `options`, `argv`, `stdin` and `expect` (`exitCode`, `stdout`, `stderr`; each stream `matchesSchema`, `contains`, `absent`): any other key is an error of the run, which names the file and the key
- A case that writes `argv` (a list of strings) in place of `args` and `options` gives the command exactly those arguments after the profile's command, the command's path included: an unknown option, an extra argument or a flag spelled by hand
- Asserts the exit code: a CLI that cannot be started, is ended by a signal, or does not end within the timeout fails the case
- Validates stdout/stderr against JSON Schema when a schema is declared
- Checks file outputs for existence, media type, and schema when file contracts are declared
- Supports `absent: true` to assert that a stream produces no output
- Respects configurable timeout and working directory per profile

Non-JSON output formats (text, table, ndjson) are validated at the format level; deep schema validation applies to JSON and YAML outputs.

Test cases are YAML files:

```yaml
id: users.import.success
commandSet: my-tool
command: users.import
args:
  input: ./fixtures/users.csv
options:
  dry-run: true
expect:
  exitCode: 0
  stdout:
    matchesSchema: '#/components/schemas/ImportResult'
  stderr:
    absent: true
```

```bash
cli-contracts test --profile local
```

## Breaking Change Detection

```bash
cli-contracts diff old.yaml new.yaml
```

Compares the two contracts as they are after their `$ref` are resolved, and reports these changes as breaking (exit code 7):

- Removed commands or command sets
- Changed command paths or executable names
- Removed or reordered arguments
- Added required arguments or options, and arguments or options that became required
- Variadic arguments that are no longer variadic
- Removed options (global options included), removed aliases, a removed `--no-<name>`, and repeatable options that are no longer repeatable
- `repeated_options: reject` and `builtin_extract: false` added to `program`
- Removed exit codes
- Removed `stdout` or `stderr` declarations of an exit, and changed formats
- Incompatible schema changes: the schema of an argument or an option no longer accepts a value it accepted, or the schema of an output allows a value it did not

A schema accepts every value another accepts when its `type` includes theirs (`number` includes `integer`), its `enum` or `const` includes theirs, it requires no property they do not, its `minimum` and `maximum` are no narrower, `additionalProperties: false` stays only when theirs is (`additionalProperties: true` is the same as none), and the schemas of the properties both declare and of `items` do the same. When `additionalProperties` is a schema, a property that only one of the two schemas declares is compared with the other's `additionalProperties` schema, and the two `additionalProperties` schemas are compared with each other in the same way. Another keyword that restricts values (`pattern`, `format`, `oneOf`, …) must be the same; `description`, `title`, `examples` and `default` are not compared. Added commands, command sets, exit codes and optional arguments or options are reported as non-breaking.

## Programmatic API

```typescript
import {
  parseContractFile,
  validateContract,
  resolveRefs,
  normalizeContract,
  generateMarkdown,
  generateTypeScript,
} from "cli-contracts";

const doc = await parseContractFile("cli-contract.yaml");
const validation = await validateContract(doc);

if (validation.valid) {
  const resolved = resolveRefs(doc);
  const ctx = await normalizeContract(resolved);

  const markdown = await generateMarkdown(ctx);
  const typescript = generateTypeScript(ctx);
}
```

The document types (`CliContractsDocument`, `Command`, `Option`, ...) are exported as TypeScript types. To validate a raw object, use `parseContractString` or `validateContract`, or validate against `schemas/cli-contract.schema.json`. `validateContract` reports a violation of the structure of the document (one that `parseContractString` reports as `Schema validation failed`) as an error of the rule `schema-error` at its JSON Pointer, and does not check the semantic rules of such a document.

## AI Agent Interoperability Reference

CLI Contracts provides a layered approach to AI agent interoperability: **effect declarations** for deterministic policy derivation, **runtime introspection** for pre-execution queries, and **`x-agent`** for non-derivable supplementary metadata.

### Effect Declarations

Effects declare what a command does to the outside world. They can be placed at command level (always active) or option level (active only when the option is specified):

```yaml
lint:
  options:
    - name: fix
      schema: { type: boolean }
      effects:
        risk_level: medium
        writes:
          - target: "source files matching lint rules"
            description: "auto-fix lint violations"
            overwrite: true
            idempotent: true
            idempotent_note: "same lint rules + same input = no additional changes on re-run"

build:
  effects:
    risk_level: low
    writes:
      - target: "docs/, specs/"
        description: "files generated from models"
        idempotent: true
```

| Field | Type | Description |
|---|---|---|
| `risk_level` | `low` \| `medium` \| `high` \| `critical` | Risk level contributed by this command/option |
| `writes` | `string[]` \| `EffectWrite[]` | Slot references or descriptive write side effects |
| `reads` | `string[]` \| `EffectRead[]` | Slot references or descriptive read side effects |
| `network` | `boolean` \| `NetworkEffect` | Network call side effects |
| `execution_mode` | `normal` \| `long-running` \| `watch` \| `interactive` \| `background` | Execution mode |
| `requires_confirmation` | `boolean` | Explicit override for confirmation requirement |

`EffectWrite` fields:

| Field | Type | Description |
|---|---|---|
| `target` | `string` | Description of what is written |
| `description` | `string` | Details about the write operation |
| `overwrite` | `boolean` | Whether existing files may be overwritten |
| `destructive` | `boolean` | Whether the write is destructive |
| `idempotent` | `boolean` | Whether this write is idempotent |
| `idempotency_key` | `string` | Key that determines idempotency |
| `idempotent_note` | `string` | Clarification about idempotency |

`NetworkEffect` fields:

| Field | Type | Description |
|---|---|---|
| `description` | `string` | Description of the network call |
| `domains` | `string[]` | Target domains |
| `requires_secrets` | `string[]` | Required secret environment variables |
| `idempotent` | `boolean` | Whether this network call is idempotent |
| `idempotency_key` | `string` | Key that determines idempotency |
| `idempotent_note` | `string` | Clarification about idempotency |

### Runtime Introspection (`--introspect`)

When a contract declares effects, the code generator adds a `--introspect` global option. It returns derived policy as JSON without executing the command:

```bash
$ tool lint --fix --introspect
{
  "command": "lint",
  "active_options": ["fix"],
  "policy": {
    "risk_level": "medium",
    "requires_confirmation": false,
    "side_effects": ["file_write"],
    "reads": [],
    "writes": [
      {
        "kind": "semantic",
        "target": "source files matching lint rules",
        "description": "auto-fix lint violations",
        "idempotent": true,
        "source": "option:fix"
      }
    ],
    "idempotent": true
  }
}
```

The program writes the policy before it checks the options the invocation must give (`required`) and the [constraints](#constraints) of the command, as it writes the help for `--help`: the policy of a command that has them is read without giving them, and is derived from the options given. An unknown option, a missing or extra argument, and a value outside what the contract allows are rejected with `--introspect` as without it.

Policy derivation rules:
- `risk_level` = `max(command.risk_level, ...active_options.risk_level)`
- `requires_confirmation` = `true` when the command or any active option asks for confirmation; each asks by its own `requires_confirmation`, or by its own `risk_level >= high` when it does not declare one (an explicit `false` lowers only its own part)
- `side_effects` = union of `file_write` (from writes/file.mode) and `network` (from network effects)
- `reads` and `writes` list the files of the options given and of the arguments given whose `file.mode` reads or writes (the `source` of an argument's is `argument:<name>`); `active_options` lists options only
- `idempotent` = `true` only if all semantic writes AND all network effects are explicitly `idempotent: true`; implicitly `true` for read-only commands

### `x-agent`: Supplementary Agent Metadata

The `x-agent` extension carries non-derivable, agent-facing metadata. Fields that overlap with `effects` are deprecated:

```yaml
x-agent:
  recommended_before_use:
    - Run without --fix first to review issues
  rollback:
    strategy: "git checkout"
  human_review:
    required: true
    reason: "destructive operation"
  expectedDurationMs: 120000
  retryableExitCodes: [1, 12]
```

| Field | Type | Description |
|---|---|---|
| `recommended_before_use` | `string[]` | Steps an agent should take before executing |
| `rollback` | `object` | Rollback instructions |
| `human_review` | `object` | Human review requirements |
| `expectedDurationMs` | `number` | Expected wall-clock time |
| `retryableExitCodes` | `number[]` | Exit codes safe to retry |
| `preferAlternative` | `string` | Suggested alternative command |

**Deprecated `x-agent` fields** (use `effects` instead):

| Deprecated Field | Replacement |
|---|---|
| `risk_level` | `effects.risk_level` + max aggregation |
| `side_effects` | `effects.writes` / `effects.network` + `file.mode` |
| `sideEffectNote` | `effects.writes[].description` |
| `requires_confirmation` | `effects.requires_confirmation` or derived from `risk_level >= high` |
| `requires_confirmation_when` | Option-level `effects.risk_level` |
| `dangerous_options` | Option-level `effects.risk_level` |
| `safe_dry_run_option` | Replaced by `--introspect` |
| `requires_network` | `effects.network` |
| `requires_secrets` | `env[].sensitive` |
| `reads` / `writes` | `effects.reads` / `effects.writes` + `file.mode` |
| `idempotent` | `effects.writes[].idempotent` / `effects.network.idempotent` |
| `idempotent_note` | `effects.writes[].idempotent_note` / `effects.network.idempotent_note` |

Validation produces warnings when deprecated fields are used alongside `effects` declarations.

Options can also carry `x-agent` metadata:

```yaml
options:
  - name: text
    x-agent:
      disablesStructuredOutput: true
```

### Handoff Schema Ownership

Handoff schemas for agent-facing diagnostic output are canonically owned by agent-contracts. The canonical schemas are `agent-audit-result`, `agent-finding`, `agent-recommended-action`, and `agent-evidence`, defined in agent-contracts `components.schemas`.

When a CLI command returns a payload intended to be consumed as an agent handoff, cli-contracts should reference the agent-contracts schema via `$ref` instead of redefining the schema in `components.schemas`. cli-contracts remains responsible for the CLI interface contract, including command arguments, options, exit codes, stdout/stderr formats, and any CLI-specific envelope schema.

For backward compatibility, `AgentAuditResult`, `AgentFinding`, `AgentRecommendedAction`, and `AgentEvidence` are still available in `cli-contract.yaml` `components/schemas` and exported via the `cli-contracts/agent` subpath, but they are marked as deprecated (`x-deprecated: true`). New projects should reference agent-contracts schemas directly.

```typescript
import type { AgentAuditResult, AgentFinding } from "cli-contracts/agent";
import { validateXAgent } from "cli-contracts/agent";
```

`AgentAuditResult` (canonical: `agent-contracts:components.schemas.agent-audit-result`) is the standard output format for LLM-backed audit commands across the toolchain:

```typescript
interface AgentAuditResult {
  summary: string;
  risk_level: "low" | "medium" | "high" | "critical";
  findings: AgentFinding[];
  recommendedActions?: AgentRecommendedAction[];
  metadata?: { tool?: string; command?: string; version?: string; ... };
}
```

`AgentFinding` (canonical: `agent-contracts:components.schemas.agent-finding`):

```typescript
interface AgentFinding {
  severity: "info" | "warning" | "error" | "critical";
  category: string;
  message: string;
  id?: string;
  target?: string;
  location?: string;
  recommendation?: string;
  confidence?: number;  // 0–1
  evidence?: AgentEvidence[];
}
```

`AgentEvidence` (canonical: `agent-contracts:components.schemas.agent-evidence`):

```typescript
interface AgentEvidence {
  kind: "file" | "command" | "schema" | "diff" | "stdout" | "stderr" | "text";
  target?: string;    // source identifier (file path, command ID, schema name)
  location?: string;  // location within the target (line number, JSON pointer)
  excerpt?: string;   // relevant content excerpt
}
```

`AgentRecommendedAction` (canonical: `agent-contracts:components.schemas.agent-recommended-action`):

```typescript
interface AgentRecommendedAction {
  kind: "run_command" | "edit_file" | "review" | "confirm" | "block" | "ignore";
  title: string;
  command?: string;
  target?: string;
  rationale?: string;
}
```

### LLM-Backed Commands

Six commands use LLM integration via `agent-contracts-runtime` (optional peer dependency) to perform semantic analysis:

| Command | Purpose |
|---|---|
| `propose-agent-policy` | Detect missing or inconsistent `x-agent` policies |
| `audit` | Semantic audit of contract design quality |
| `propose-tests` | Generate test case proposals from contract definitions |
| `explain-diff` | Generate human-readable explanations of contract diffs |
| `check-reference` | Verify LLM command conformance against the reference specification |
| `suggest` | Draft a contract from existing CLI sources (README, --help, source code) |

```bash
# Propose x-agent policies for commands missing them
cli-contracts propose-agent-policy cli-contract.yaml --adapter openai

# Audit contract design quality
cli-contracts audit cli-contract.yaml --checks agent-policy --adapter claude

# Propose test cases
cli-contracts propose-tests cli-contract.yaml --adapter openai --report-format yaml

# Explain a diff between contract versions
cli-contracts explain-diff old.yaml new.yaml --adapter openai

# Check LLM command conformance against the reference specification
cli-contracts check-reference path/to/cli-contract.yaml --adapter openai

# Generate a contract draft from an existing README
cli-contracts suggest --from-readme README.md --adapter claude

# Inspect the prompt without making an LLM call
cli-contracts propose-agent-policy cli-contract.yaml --show-prompt
```

These commands share a common option interface:

| Option | Description |
|---|---|
| `--adapter <name>` | LLM adapter: `mock`, `claude`, `openai` |
| `--model <name>` | Model name to pass to the adapter |
| `--show-prompt` | Output the constructed prompt without calling the LLM API |
| `--fail-on <level>` | Minimum severity that causes a non-zero exit (`warning`, `error`, `critical`) |
| `--output <file>` | Write result to a file instead of stdout |
| `--report-format <fmt>` | Output format: `json`, `text`, or `yaml` |
| `--log-file <path>` | `-l` | Write structured progress logs to a file for debugging and monitoring |

All LLM commands support `--log-file <path>` (`-l`) to write structured progress logs to a file for debugging and monitoring.

All LLM commands declare `effects.network` for their API calls, with `expectedDurationMs: 120000` and `retryableExitCodes: [1, 12]` in `x-agent`.

Install the optional runtime dependency to enable LLM calls:

```bash
npm install agent-contracts-runtime
```

Without it, use `--show-prompt` to inspect the prompt context that would be sent to the LLM.

Required environment variables depend on the chosen adapter:

| Adapter | Environment Variable |
|---|---|
| `openai` | `OPENAI_API_KEY` |
| `claude` | `ANTHROPIC_API_KEY` |

## Why not OpenCLI?

OpenCLI is an important effort toward a standard, language-agnostic description format for command line interfaces.

CLI Contracts started with a similar problem space, and OpenCLI was considered as a possible foundation. However, CLI Contracts intentionally uses its own contract format because it focuses on a broader contract-first workflow:

- per-exit stdout/stderr/file contracts
- JSON Schema-based output validation
- streaming input/output contracts
- contract tests against real CLI implementations
- breaking-change detection
- TypeScript, Go, Rust, Python and PHP program, type and wrapper generation
- AI-agent execution policies such as side effects, risk level, idempotency, and confirmation requirements
- LLM-backed semantic audit, test case generation, and contract drafting

OpenCLI primarily describes how a CLI is invoked. CLI Contracts describes how a CLI behaves as an interface.

OpenCLI is closest to a description format. CLI Contracts is closer to a contract lifecycle toolchain.

The goal is not to compete with OpenCLI as a standard, but to provide a practical toolchain for teams that need stronger guarantees around CLI compatibility, automation, and AI-agent execution policies.

## CLI Contracts vs OpenCLI

OpenCLI is a description format. CLI Contracts is a contract lifecycle toolchain.

OpenCLI focuses on describing CLI shape. CLI Contracts focuses on defining, generating, testing, and evolving CLI behavior.

| Area | OpenCLI | CLI Contracts |
|---|---|---|
| Primary goal | Standard CLI description format | Contract-first CLI toolchain |
| Invocation model | Commands, arguments, options | Commands, arguments, options |
| Exit codes | Basic description | First-class output contracts per exit code |
| stdout/stderr | Limited | Format and schema per exit |
| File I/O | Limited or implementation-dependent | First-class file contracts |
| Streams | Not the main focus | First-class stdin/stdout/stderr stream contracts |
| Validation | Specification validation | Contract validation and `$ref` resolution |
| Code generation | Possible ecosystem use case | Built-in TypeScript, Go, Rust, Python and PHP generation |
| Contract testing | Not the core focus | Built-in contract tests against real CLIs |
| Breaking changes | Possible use case | Built-in diff command |
| AI agents | Possible use case | Explicit `x-agent` policy extension |
| LLM-backed audit | Not applicable | Built-in semantic audit, test proposal, and contract generation via LLM |
| Design stance | Standard-first | Toolchain-first |

## CLI Contracts is not a CLI framework

CLI Contracts does not replace Commander, oclif, Click, Typer, Cobra, or other CLI frameworks.

You can build your CLI with any framework. CLI Contracts defines the external contract of the CLI and provides validation, generation, testing, and compatibility tooling around it.

In other words:

- CLI frameworks implement command behavior
- CLI Contracts defines and verifies the interface contract

| Tool | Focus | Relationship to CLI Contracts |
|---|---|---|
| Commander | Node.js command parser | Can be described by CLI Contracts |
| oclif | Node.js CLI framework | Can be used as the implementation layer |
| Click / Typer | Python CLI frameworks | Can be described by CLI Contracts |
| Cobra | Go CLI framework | Can be described by CLI Contracts |
| OpenCLI | CLI description specification | Different scope; CLI Contracts focuses on the full contract lifecycle |
| OpenAPI | HTTP API contracts | Conceptual inspiration for contract-first workflows |

## OpenCLI compatibility

CLI Contracts is not currently based on OpenCLI.

Import/export support may be considered in the future if there is enough demand and if the mapping can preserve CLI Contracts features such as exit-specific output contracts, stream contracts, contract tests, and agent policies.

## Design Principles

1. **Contract first** — `cli-contract.yaml` is the canonical source of truth
2. **Commands are a map** — stable IDs for diffing, codegen, and references
3. **Exit codes are first-class** — per-exit stdout/stderr/files contracts
4. **Files are first-class** — input/output files with media types and schemas
5. **Streams are first-class** — stdin/stdout/stderr during execution with framing
6. **JSON Schema compatible** — data schemas use JSON Schema
7. **Template-based generation** — Handlebars templates for any language
8. **Extensible via `x-*`** — domain metadata without polluting the core schema
9. **Runtime is config, not contract** — binary paths, Docker invocation, and env vars belong in config

## JSON Schema

CLI Contracts uses JSON Schema for data contracts embedded in arguments, options, exit outputs, streams, and file definitions.

Currently supports a practical subset of JSON Schema. Full dialect compatibility (targeting draft 2020-12) will be finalized before 1.0. The contract format itself is validated against JSON Schema, which is the source of truth for the document types. The machine-readable files for the contract and config formats are published in the `schemas/` directory:

- `schemas/cli-contract.schema.json` — schema for `cli-contract.yaml`
- `schemas/cli-contracts.config.schema.json` — schema for `cli-contracts.config.yaml`

These can be used for IDE autocompletion:

```yaml
# yaml-language-server: $schema=./node_modules/cli-contracts/schemas/cli-contract.schema.json
cli_contracts: 0.1.0
```

## Recommended Project Layout

```
repo/
  cli-contract.yaml               # contract (source of truth)
  cli-contracts.config.yaml       # tooling config
  schemas/                        # external JSON Schemas
  templates/                      # custom generator templates
  src/generated/                  # generated TypeScript
  docs/
    cli-reference.md              # generated documentation
  tests/
    cli-contracts/                # contract test cases
      users.import.success.yaml
```

## Comparing the CPU time with the previous release

Before a release, compare the CPU time (user + sys) of this CLI with the version published on npm. `npm run cpu:compare` builds the bundle and runs `cli-cpu-compare/compare.sh` of the shared tools repository (foo-log-inc/tools), whose path is given in `CLI_CPU_COMPARE`, on this CLI with this repository's `cli-contract.yaml`. It runs `--version`, `validate`, `generate typescript -n` and `docs -n` alternately on the published version and on the working tree, 11 times each, and reports the median of each command and the ratio of the medians. A ratio above 1.1 is marked ✗ with its values; the comparison never stops a release (its exit code is 0).

```bash
CLI_CPU_COMPARE=<path of foo-log-inc/tools>/cli-cpu-compare/compare.sh npm run cpu:compare
```

The published version is installed from the npm registry, so the command needs access to it. It is not part of CI.

## Status

CLI Contracts is currently pre-1.0. The current contract format version is `0.1.0`.

Until 1.0:

- The contract format may change based on feedback.
- Breaking format changes will be documented in release notes.
- Migration guidance will be provided when possible.
- The `diff` command is intended to help detect compatibility impact between contract versions, but does not guarantee automatic migration.

## License

MIT
