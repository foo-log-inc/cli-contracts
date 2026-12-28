import { describe, it, expect } from "vitest";
import { resolve } from "node:path";
import { parseContractFile, parseContractString, validateContract } from "../../src/contract-source.js";
import { normalizeContract } from "../../src/normalizer.js";

const FIXTURES = resolve(import.meta.dirname, "../fixtures");

describe("validateContract", () => {
  it("validates a correct contract without errors", async () => {
    const doc = await parseContractFile(
      resolve(FIXTURES, "valid-contract.yaml"),
    );
    const result = await validateContract(doc);
    expect(result.valid).toBe(true);
    expect(result.error_count).toBe(0);
  });

  it("validates a minimal contract without errors", async () => {
    const doc = await parseContractFile(
      resolve(FIXTURES, "minimal-contract.yaml"),
    );
    const result = await validateContract(doc);
    expect(result.valid).toBe(true);
    expect(result.error_count).toBe(0);
  });

  // ── Structural checks (caught by the Schema at parse time) ─────

  it("rejects missing info.title at parse time", async () => {
    await expect(
      parseContractString(`
cli_contracts: 0.1.0
info:
  title: ""
  version: 1.0.0
command_sets:
  x:
    commands:
      hello:
        summary: Hello.
        exits:
          '0':
            description: OK.
`),
    ).rejects.toThrow(/\/info\/title: /);
  });

  it("rejects missing command summary at parse time", async () => {
    await expect(
      parseContractString(`
cli_contracts: 0.1.0
info:
  title: Test
  version: 1.0.0
command_sets:
  x:
    commands:
      broken:
        exits:
          '0':
            description: OK.
`),
    ).rejects.toThrow(/summary/);
  });

  it("rejects empty commandSets at parse time", async () => {
    await expect(
      parseContractString(`
cli_contracts: 0.1.0
info:
  title: Test
  version: 1.0.0
command_sets: {}
`),
    ).rejects.toThrow(/\/command_sets: .*at least 1 properties/);
  });

  // ── Semantic checks (validator) ─────────────────────────────

  it("detects duplicate command paths", async () => {
    const doc = await parseContractFile(
      resolve(FIXTURES, "invalid-contract.yaml"),
    );
    const result = await validateContract(doc);
    const dupPath = result.errors.filter((e) => e.rule === "duplicate-command-path");
    expect(dupPath.length).toBeGreaterThan(0);
  });

  it("detects invalid exit codes (>255)", async () => {
    const doc = await parseContractFile(
      resolve(FIXTURES, "invalid-contract.yaml"),
    );
    const result = await validateContract(doc);
    const invalidExit = result.errors.filter(
      (e) => e.rule === "invalid-exit-code",
    );
    expect(invalidExit.length).toBeGreaterThan(0);
  });

  it("detects duplicate option names", async () => {
    const doc = await parseContractFile(
      resolve(FIXTURES, "invalid-contract.yaml"),
    );
    const result = await validateContract(doc);
    const dupOpt = result.errors.filter(
      (e) => e.rule === "duplicate-option-name",
    );
    expect(dupOpt.length).toBeGreaterThan(0);
  });

  it("rejects an option whose flag another option of the same command already uses", async () => {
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
          - name: cache
            schema:
              type: boolean
              default: true
          - name: no-cache
            schema:
              type: boolean
          - name: no-color
            schema:
              type: boolean
        exits:
          '0':
            description: OK.
`);
    const result = await validateContract(doc);

    expect(result.errors.filter((e) => e.rule === "conflicting-option-flag")).toEqual([
      expect.objectContaining({
        path: "/command_sets/tool/commands/build/options/1",
        message: 'Option "no-cache" uses --no-cache, which option "cache" already uses',
      }),
    ]);
  });

  it("rejects a boolean option's default that is not a boolean, and a value option's default that is", async () => {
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
          - name: watch
            schema:
              type: boolean
              default: "yes"
          - name: target
            schema:
              type: string
              default: true
          - name: jobs
            schema:
              type: integer
              default: 4
          - name: color
            schema:
              type: boolean
              default: false
        exits:
          '0':
            description: OK.
`);
    const result = await validateContract(doc);

    expect(result.errors.filter((e) => e.rule === "option-default-type")).toEqual([
      expect.objectContaining({
        path: "/command_sets/tool/commands/build/options/0/schema/default",
        message: 'The default of boolean option "watch" must be true or false',
      }),
      expect.objectContaining({
        path: "/command_sets/tool/commands/build/options/1/schema/default",
        message: 'Option "target" takes a value; its default must not be true or false',
      }),
    ]);
  });

  it("detects an array without repeatable or variadic, and values that are arrays or objects", async () => {
    const doc = await parseContractString(`
cli_contracts: 0.1.0
info:
  title: T
  version: 0.1.0
command_sets:
  tool:
    global_options:
      - { name: tags, schema: { type: array, items: { type: string } } }
      - { name: ok-tags, repeatable: true, schema: { type: array, items: { type: string } } }
    commands:
      run:
        summary: Run.
        arguments:
          - { name: files, schema: { type: array } }
          - { name: record, schema: { type: object } }
          - { name: ok-rest, variadic: true, schema: { type: array, items: { type: string } } }
        options:
          - { name: stills, value_name: time..., schema: { type: array } }
          - { name: nullable, schema: { type: [array, 'null'] } }
          - { name: record, schema: { type: object } }
          - { name: grid, repeatable: true, schema: { type: array, items: { type: array } } }
          - { name: records, repeatable: true, schema: { type: array, items: { type: [object, 'null'] } } }
          - { name: metas, repeatable: true, schema: { type: [object, 'null'] } }
          - { name: ok-ref, schema: { $ref: '#/components/schemas/Record' } }
          - { name: ok-times, value_name: time..., schema: { type: string } }
          - { name: ok-counts, repeatable: true, schema: { type: array, items: { type: integer } } }
          - { name: ok-any }
        exits:
          '0':
            description: OK.
components:
  schemas:
    Record: { type: object }
`);
    const { valid, errors } = await validateContract(doc);
    const [option, argument] = ["option-value-type", "argument-value-type"].map((rule) =>
      errors.filter((e) => e.rule === rule).map((e) => [e.path, e.message]));
    const repeatable = (name: string) => `Option "${name}" takes one value, but the type of its schema is array: set repeatable: true to take more than one`;
    const scalar = (name: string) => `Each value of option "${name}" must be a string, a number or a boolean, not an array or an object`;

    expect(valid).toBe(false);
    expect(option).toEqual([
      ["/command_sets/tool/global_options/0/schema/type", repeatable("tags")],
      ["/command_sets/tool/commands/run/options/0/schema/type", repeatable("stills")],
      ["/command_sets/tool/commands/run/options/1/schema/type", repeatable("nullable")],
      ["/command_sets/tool/commands/run/options/2/schema/type", scalar("record")],
      ["/command_sets/tool/commands/run/options/3/schema/items/type", scalar("grid")],
      ["/command_sets/tool/commands/run/options/4/schema/items/type", scalar("records")],
      ["/command_sets/tool/commands/run/options/5/schema/type", scalar("metas")],
    ]);
    expect(argument).toEqual([
      ["/command_sets/tool/commands/run/arguments/0/schema/type", 'Argument "files" takes one value, but the type of its schema is array: set variadic: true to take more than one'],
      ["/command_sets/tool/commands/run/arguments/1/schema/type", 'Each value of argument "record" must be a string, a number or a boolean, not an object'],
    ]);
  });

  it("detects duplicate option aliases", async () => {
    const doc = await parseContractFile(
      resolve(FIXTURES, "invalid-contract.yaml"),
    );
    const result = await validateContract(doc);
    const dupAlias = result.errors.filter(
      (e) => e.rule === "duplicate-option-alias",
    );
    expect(dupAlias.length).toBeGreaterThan(0);
  });

  it("detects variadic argument not last", async () => {
    const doc = await parseContractFile(
      resolve(FIXTURES, "invalid-contract.yaml"),
    );
    const result = await validateContract(doc);
    const variadicErr = result.errors.filter(
      (e) => e.rule === "variadic-not-last",
    );
    expect(variadicErr.length).toBeGreaterThan(0);
  });

  it("detects unresolved $ref", async () => {
    const doc = await parseContractFile(
      resolve(FIXTURES, "invalid-contract.yaml"),
    );
    const result = await validateContract(doc);
    const unresolved = result.errors.filter(
      (e) => e.rule === "unresolved-ref",
    );
    expect(unresolved.length).toBeGreaterThan(0);
  });

  it("warns on stream schema conflict", async () => {
    const doc = await parseContractString(`
cli_contracts: 0.1.0
info:
  title: Stream Test
  version: 0.1.0
command_sets:
  x:
    commands:
      filter:
        summary: Filter.
        streams:
          stdin:
            required: true
            format: ndjson
            framing:
              type: line-delimited
            schema:
              type: object
        exits:
          '0':
            description: OK.
`);
    const result = await validateContract(doc);
    const streamWarn = result.warnings.filter(
      (w) => w.rule === "stream-schema-conflict",
    );
    expect(streamWarn.length).toBeGreaterThan(0);
  });

  it("accepts a groups entry that matches a real command prefix", async () => {
    const doc = await parseContractString(`
cli_contracts: 0.1.0
info:
  title: T
  version: 1.0.0
command_sets:
  tool:
    commands:
      components.build:
        summary: Build components.
        exits:
          '0':
            description: OK.
    groups:
      components:
        description: Manage components.
`);
    const result = await validateContract(doc);
    expect(
      result.warnings.filter((w) => w.rule === "orphan-group"),
    ).toHaveLength(0);
  });

  it("warns on a typo'd (unknown non-x-) key on a command, naming key and path", async () => {
    const doc = await parseContractString(`
cli_contracts: 0.1.0
info:
  title: T
  version: 1.0.0
command_sets:
  tool:
    commands:
      build:
        summary: Build.
        descriptio: Typo of description.
        exits:
          '0':
            description: OK.
`);
    const result = await validateContract(doc);
    const unknown = result.warnings.filter((w) => w.rule === "unknown-key");
    expect(unknown).toHaveLength(1);
    expect(unknown[0].severity).toBe("warning");
    expect(unknown[0].message).toContain("descriptio");
    // Near-miss hint via Levenshtein.
    expect(unknown[0].message).toContain("description");
    expect(unknown[0].path).toBe("/command_sets/tool/commands/build/descriptio");
  });

  it("warns on an unknown key on a command set", async () => {
    const doc = await parseContractString(`
cli_contracts: 0.1.0
info:
  title: T
  version: 1.0.0
command_sets:
  tool:
    executabl: tool
    commands:
      build:
        summary: Build.
        exits:
          '0':
            description: OK.
`);
    const result = await validateContract(doc);
    const unknown = result.warnings.filter((w) => w.rule === "unknown-key");
    expect(unknown).toHaveLength(1);
    expect(unknown[0].message).toContain("executabl");
    expect(unknown[0].path).toBe("/command_sets/tool/executabl");
  });

  it("does not flag x--prefixed extension keys", async () => {
    const doc = await parseContractString(`
cli_contracts: 0.1.0
info:
  title: T
  version: 1.0.0
command_sets:
  tool:
    x-set-ext: allowed
    commands:
      build:
        summary: Build.
        x-agent:
          risk_level: low
        x-custom:
          anything: goes
        exits:
          '0':
            description: OK.
`);
    const result = await validateContract(doc);
    expect(result.warnings.filter((w) => w.rule === "unknown-key")).toHaveLength(0);
  });

  it("does not flag any known field on a fully-populated command / command set", async () => {
    const doc = await parseContractString(`
cli_contracts: 0.1.0
info:
  title: T
  version: 1.0.0
command_sets:
  tool:
    executable: tool
    summary: A tool.
    description: A full tool.
    global_options:
      - name: verbose
    env:
      TOKEN:
        description: A token.
    groups:
      grp:
        description: A group.
    commands:
      grp.build:
        path: [grp, build]
        summary: Build.
        description: Builds things.
        usage: ["tool grp build"]
        arguments:
          - name: target
        options:
          - name: force
        effects:
          risk_level: low
        constraints:
          mutuallyExclusive: [[force, target]]
          requiredOneOf: [force, target]
        streams:
          stdout:
            format: text
        signals:
          SIGINT:
            description: Interrupt.
        examples:
          - command: tool grp build
        deprecated:
          since: "1.0.0"
          message: none
        exits:
          '0':
            description: OK.
`);
    const result = await validateContract(doc);
    expect(result.warnings.filter((w) => w.rule === "unknown-key")).toHaveLength(0);
  });

  it("treats a valid constraints block as a known field and round-trips it", async () => {
    const doc = await parseContractString(`
cli_contracts: 0.1.0
info:
  title: T
  version: 1.0.0
command_sets:
  tool:
    commands:
      build:
        summary: Build.
        constraints:
          mutuallyExclusive: [[contract, file]]
          requiredOneOf: [from-readme, from-help]
        exits:
          '0':
            description: OK.
`);
    const result = await validateContract(doc);
    // constraints is now a first-class field, not an unknown key.
    expect(result.warnings.filter((w) => w.rule === "unknown-key")).toHaveLength(0);

    // It is carried through normalization as a real field (not via extensions).
    const ctx = await normalizeContract(doc);
    const cmd = ctx.command_sets[0].commands[0];
    expect(cmd.constraints).toEqual({
      mutuallyExclusive: [["contract", "file"]],
      requiredOneOf: ["from-readme", "from-help"],
    });
    expect(cmd.extensions).toEqual({});
  });

  it("emits no unknown-key warnings for the repository's own contract", async () => {
    const doc = await parseContractFile(
      resolve(import.meta.dirname, "../../cli-contract.yaml"),
    );
    const result = await validateContract(doc);
    expect(result.warnings.filter((w) => w.rule === "unknown-key")).toHaveLength(0);
  });

  // ── Unknown-key on arguments / options / exits (#83) ────────

  it("warns on a typo'd (unknown non-x-) key on an argument, naming key and path", async () => {
    const doc = await parseContractString(`
cli_contracts: 0.1.0
info:
  title: T
  version: 1.0.0
command_sets:
  tool:
    commands:
      build:
        summary: Build.
        arguments:
          - name: target
            descriptn: Typo of description.
        exits:
          '0':
            description: OK.
`);
    const result = await validateContract(doc);
    const unknown = result.warnings.filter((w) => w.rule === "unknown-key");
    expect(unknown).toHaveLength(1);
    expect(unknown[0].severity).toBe("warning");
    expect(unknown[0].message).toContain("descriptn");
    // Near-miss hint via Levenshtein.
    expect(unknown[0].message).toContain("description");
    expect(unknown[0].path).toBe(
      "/command_sets/tool/commands/build/arguments/0/descriptn",
    );
  });

  it("warns on a typo'd (unknown non-x-) key on an option, naming key and path", async () => {
    const doc = await parseContractString(`
cli_contracts: 0.1.0
info:
  title: T
  version: 1.0.0
command_sets:
  tool:
    commands:
      build:
        summary: Build.
        options:
          - name: force
            descriptn: Typo of description.
        exits:
          '0':
            description: OK.
`);
    const result = await validateContract(doc);
    const unknown = result.warnings.filter((w) => w.rule === "unknown-key");
    expect(unknown).toHaveLength(1);
    expect(unknown[0].severity).toBe("warning");
    expect(unknown[0].message).toContain("descriptn");
    expect(unknown[0].message).toContain("description");
    expect(unknown[0].path).toBe(
      "/command_sets/tool/commands/build/options/0/descriptn",
    );
  });

  it("warns on a typo'd (unknown non-x-) key on a command-set global option, naming key and path", async () => {
    const doc = await parseContractString(`
cli_contracts: 0.1.0
info:
  title: T
  version: 1.0.0
command_sets:
  tool:
    global_options:
      - name: verbose
        descriptn: Typo of description.
    commands:
      build:
        summary: Build.
        exits:
          '0':
            description: OK.
`);
    const result = await validateContract(doc);
    const unknown = result.warnings.filter((w) => w.rule === "unknown-key");
    expect(unknown).toHaveLength(1);
    expect(unknown[0].path).toBe(
      "/command_sets/tool/global_options/0/descriptn",
    );
  });

  it("warns on a typo'd (unknown non-x-) key on an exit, naming key and path", async () => {
    const doc = await parseContractString(`
cli_contracts: 0.1.0
info:
  title: T
  version: 1.0.0
command_sets:
  tool:
    commands:
      build:
        summary: Build.
        exits:
          '0':
            description: OK.
            descriptn: Typo of description.
`);
    const result = await validateContract(doc);
    const unknown = result.warnings.filter((w) => w.rule === "unknown-key");
    expect(unknown).toHaveLength(1);
    expect(unknown[0].severity).toBe("warning");
    expect(unknown[0].message).toContain("descriptn");
    expect(unknown[0].message).toContain("description");
    expect(unknown[0].path).toBe(
      "/command_sets/tool/commands/build/exits/0/descriptn",
    );
  });

  it("does not flag x--prefixed extension keys on arguments / options / exits", async () => {
    const doc = await parseContractString(`
cli_contracts: 0.1.0
info:
  title: T
  version: 1.0.0
command_sets:
  tool:
    commands:
      build:
        summary: Build.
        arguments:
          - name: target
            x-arg-ext: allowed
        options:
          - name: force
            x-opt-ext: allowed
        exits:
          '0':
            description: OK.
            x-exit-ext: allowed
`);
    const result = await validateContract(doc);
    expect(result.warnings.filter((w) => w.rule === "unknown-key")).toHaveLength(0);
  });

  it("does not flag known fields on fully-populated arguments / options / exits", async () => {
    const doc = await parseContractString(`
cli_contracts: 0.1.0
info:
  title: T
  version: 1.0.0
command_sets:
  tool:
    commands:
      build:
        summary: Build.
        arguments:
          - name: target
            index: 0
            required: true
            description: The build target.
            variadic: false
        options:
          - name: force
            aliases: [f]
            required: false
            value_name: FORCE
            description: Force the build.
            repeatable: false
        exits:
          '0':
            description: OK.
            stdout:
              format: text
`);
    const result = await validateContract(doc);
    expect(result.warnings.filter((w) => w.rule === "unknown-key")).toHaveLength(0);
  });

  it("does not leak unknown / x- keys from arguments or options into normalized output", async () => {
    const doc = await parseContractString(`
cli_contracts: 0.1.0
info:
  title: T
  version: 1.0.0
command_sets:
  tool:
    global_options:
      - name: verbose
        x-glob: kept-in-yaml-only
    commands:
      build:
        summary: Build.
        arguments:
          - name: target
            descriptn: typo
            x-arg-ext: ext
        options:
          - name: force
            descriptn: typo
            x-opt-ext: ext
        exits:
          '0':
            description: OK.
`);
    const ctx = await normalizeContract(doc);
    const cmd = ctx.command_sets[0].commands[0];
    expect(cmd.arguments[0]).toEqual({ name: "target" });
    expect(cmd.options[0]).toEqual({ name: "force", spellings: ["--force"] });
    expect(cmd.all_options).toEqual([
      { name: "verbose", spellings: ["--verbose"] },
      { name: "force", spellings: ["--force"] },
    ]);
    expect(ctx.command_sets[0].global_options[0]).toEqual({ name: "verbose", spellings: ["--verbose"] });
  });

  // ── Constraints reference-integrity (#81) ───────────────────

  it("accepts a constraints block whose names all reference real options/arguments", async () => {
    const doc = await parseContractString(`
cli_contracts: 0.1.0
info:
  title: T
  version: 1.0.0
command_sets:
  tool:
    commands:
      build:
        summary: Build.
        arguments:
          - name: target
        options:
          - name: json
          - name: yaml
        constraints:
          mutuallyExclusive: [[json, yaml]]
          requiredOneOf: [json, yaml, target]
          requiredTogether: [[json, target]]
        exits:
          '0':
            description: OK.
`);
    const result = await validateContract(doc);
    expect(
      result.errors.filter((e) => e.rule === "constraint-unknown-reference"),
    ).toHaveLength(0);
  });

  it("errors when mutuallyExclusive references an unknown name", async () => {
    const doc = await parseContractString(`
cli_contracts: 0.1.0
info:
  title: T
  version: 1.0.0
command_sets:
  tool:
    commands:
      build:
        summary: Build.
        options:
          - name: json
        constraints:
          mutuallyExclusive: [[json, yaml]]
        exits:
          '0':
            description: OK.
`);
    const result = await validateContract(doc);
    const errs = result.errors.filter(
      (e) => e.rule === "constraint-unknown-reference",
    );
    expect(errs).toHaveLength(1);
    expect(errs[0].severity).toBe("error");
    expect(errs[0].message).toContain("yaml");
    expect(errs[0].path).toBe(
      "/command_sets/tool/commands/build/constraints/mutuallyExclusive/0/1",
    );
  });

  it("errors when requiredOneOf references an unknown name", async () => {
    const doc = await parseContractString(`
cli_contracts: 0.1.0
info:
  title: T
  version: 1.0.0
command_sets:
  tool:
    commands:
      build:
        summary: Build.
        options:
          - name: json
        constraints:
          requiredOneOf: [json, nope]
        exits:
          '0':
            description: OK.
`);
    const result = await validateContract(doc);
    const errs = result.errors.filter(
      (e) => e.rule === "constraint-unknown-reference",
    );
    expect(errs).toHaveLength(1);
    expect(errs[0].message).toContain("nope");
    expect(errs[0].path).toBe(
      "/command_sets/tool/commands/build/constraints/requiredOneOf/1",
    );
  });

  it("accepts requiredOneOf as a list of groups, and reports an unknown name inside a group at its place", async () => {
    const contract = (secondGroup: string) => `
cli_contracts: 0.1.0
info:
  title: T
  version: 1.0.0
command_sets:
  tool:
    commands:
      check:
        summary: Check.
        options:
          - name: from
          - name: in
          - name: out
          - name: shared-types-out
        constraints:
          requiredOneOf:
            - [from, in]
            - ${secondGroup}
        exits:
          '0':
            description: OK.
`;
    const valid = await validateContract(await parseContractString(contract("[out, shared-types-out]")));
    expect(valid.errors).toEqual([]);

    const result = await validateContract(await parseContractString(contract("[out, shared-out]")));
    const errs = result.errors.filter((e) => e.rule === "constraint-unknown-reference");
    expect(result.errors).toHaveLength(1);
    expect(errs).toHaveLength(1);
    expect(errs[0].message).toContain('"shared-out"');
    expect(errs[0].path).toBe("/command_sets/tool/commands/check/constraints/requiredOneOf/1/1");
  });

  it("errors when requiredTogether references an unknown name", async () => {
    const doc = await parseContractString(`
cli_contracts: 0.1.0
info:
  title: T
  version: 1.0.0
command_sets:
  tool:
    commands:
      build:
        summary: Build.
        options:
          - name: cert
        constraints:
          requiredTogether: [[cert, key]]
        exits:
          '0':
            description: OK.
`);
    const result = await validateContract(doc);
    const errs = result.errors.filter(
      (e) => e.rule === "constraint-unknown-reference",
    );
    expect(errs).toHaveLength(1);
    expect(errs[0].message).toContain("key");
    expect(errs[0].path).toBe(
      "/command_sets/tool/commands/build/constraints/requiredTogether/0/1",
    );
  });

  it("errors when a constraint references an unknown argument name", async () => {
    const doc = await parseContractString(`
cli_contracts: 0.1.0
info:
  title: T
  version: 1.0.0
command_sets:
  tool:
    commands:
      build:
        summary: Build.
        arguments:
          - name: target
        constraints:
          requiredOneOf: [target, ghost]
        exits:
          '0':
            description: OK.
`);
    const result = await validateContract(doc);
    const errs = result.errors.filter(
      (e) => e.rule === "constraint-unknown-reference",
    );
    expect(errs).toHaveLength(1);
    expect(errs[0].message).toContain("ghost");
  });

  it("resolves constraint references against option aliases and global options", async () => {
    const doc = await parseContractString(`
cli_contracts: 0.1.0
info:
  title: T
  version: 1.0.0
command_sets:
  tool:
    global_options:
      - name: verbose
    commands:
      build:
        summary: Build.
        options:
          - name: json
            aliases: [j]
        constraints:
          mutuallyExclusive: [[j, verbose]]
        exits:
          '0':
            description: OK.
`);
    const result = await validateContract(doc);
    expect(
      result.errors.filter((e) => e.rule === "constraint-unknown-reference"),
    ).toHaveLength(0);
  });

  it("warns when a groups entry references a path with no commands under it", async () => {
    const doc = await parseContractString(`
cli_contracts: 0.1.0
info:
  title: T
  version: 1.0.0
command_sets:
  tool:
    commands:
      components.build:
        summary: Build components.
        exits:
          '0':
            description: OK.
    groups:
      nonexistent:
        description: Nothing here.
`);
    const result = await validateContract(doc);
    const orphan = result.warnings.filter((w) => w.rule === "orphan-group");
    expect(orphan).toHaveLength(1);
    expect(orphan[0].message).toContain("nonexistent");
  });

  it("reports a value that violates the Schema of the document (a command without summary) as invalid, with the violation at its place", async () => {
    const value = {
      cli_contracts: "0.1.0",
      info: { title: "T", version: "1.0.0" },
      command_sets: {
        x: { commands: { c: { arguments: [{ name: "f" }, { name: "f" }], exits: { "0": { description: "OK." } } } } },
      },
    };
    const result = await validateContract(value as unknown as Parameters<typeof validateContract>[0]);
    // The invariants (duplicate-argument-name) are not run on a value that violates the Schema.
    expect(result).toEqual({
      valid: false,
      error_count: 1,
      warning_count: 0,
      errors: [{ path: "/command_sets/x/commands/c", message: 'Instance does not have required property "summary".', rule: "schema-error", severity: "error" }],
      warnings: [],
    });
  });

  it("writes the names of command sets, groups and commands that hold / and ~ as tokens of the JSON Pointers (RFC 6901)", async () => {
    const doc = await parseContractString(`
cli_contracts: 0.1.0
info:
  title: T
  version: 1.0.0
command_sets:
  "s/~t":
    global_options:
      - name: v
      - name: v
    groups:
      "g/h~":
        description: Nothing here.
    commands:
      "a/b~c":
        summary: A.
        arguments:
          - name: f
          - name: f
        options:
          - name: x
          - name: x
        exits:
          '0':
            description: OK.
          '300':
            description: Out of range.
  plain:
    commands:
      p:
        summary: P.
        arguments:
          - name: f
          - name: f
        exits:
          '0':
            description: OK.
`);
    const result = await validateContract(doc);
    const places = [...result.errors, ...result.warnings].map((d) => `${d.rule} ${d.path}`).sort();
    expect(places).toEqual([
      "duplicate-argument-name /command_sets/plain/commands/p/arguments/1",
      "duplicate-argument-name /command_sets/s~1~0t/commands/a~1b~0c/arguments/1",
      "duplicate-option-name /command_sets/s~1~0t/commands/a~1b~0c/options/1",
      "duplicate-option-name /command_sets/s~1~0t/global_options/1",
      "invalid-exit-code /command_sets/s~1~0t/commands/a~1b~0c/exits/300",
      "orphan-group /command_sets/s~1~0t/groups/g~1h~0",
    ]);
  });
});
