import { describe, it, expect } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { resolve, join } from "node:path";
import { parseContractFile, resolveRefs } from "../../src/contract-source.js";
import { normalizeContract } from "../../src/normalizer.js";
import { contractViolations } from "../../src/contract-source.js";

const FIXTURES = resolve(import.meta.dirname, "../fixtures");
const RENDER_BASELINE = resolve(import.meta.dirname, "../parity/render/baseline");

/** The documents the renderers are given: the fixtures, and the documents the render baseline records. */
async function documents(): Promise<{ name: string; doc: unknown }[]> {
  const out: { name: string; doc: unknown }[] = [];
  for (const file of ["valid-contract.yaml", "valid-contract-with-xagent.yaml", "valid-contract-with-effects.yaml", "templates/basic/contract.yaml"]) {
    out.push({ name: file, doc: resolveRefs(await parseContractFile(join(FIXTURES, file))) });
  }
  for (const file of readdirSync(RENDER_BASELINE).filter((f) => f.endsWith(".json"))) {
    const item = JSON.parse(readFileSync(join(RENDER_BASELINE, file), "utf-8"));
    if (item.kind === "markdown") out.push({ name: `render baseline ${item.id}`, doc: item.doc });
  }
  return out;
}

describe("Contract foo.log.contracts.cli.reference-view", () => {
  it("every normalized context of the fixtures and of the render baseline satisfies the Schema", async () => {
    const docs = await documents();
    expect(docs.length).toBeGreaterThan(20);
    for (const { name, doc } of docs) {
      const ctx = await normalizeContract(doc as never);
      // The normalizer leaves the keys of the values a document does not give as `undefined`; a Contract checks a JSON value.
      expect(await contractViolations("foo.log.contracts.cli.reference-view", JSON.parse(JSON.stringify(ctx))), name).toEqual([]);
    }
  });

  it("reports an option without its spellings, a command without its id and an exit code that is not an integer", async () => {
    const ctx = JSON.parse(JSON.stringify(await normalizeContract(resolveRefs(await parseContractFile(join(FIXTURES, "valid-contract.yaml"))) as never)));
    delete ctx.command_sets[0].global_options[0].spellings;
    delete ctx.command_sets[0].commands[0].id;
    ctx.command_sets[0].commands[0].exits[0].exit_code = "0";
    const paths = [...new Set((await contractViolations("foo.log.contracts.cli.reference-view", ctx)).map((v) => v.path))].sort();
    expect(paths).toEqual([
      "/command_sets/0/commands/0",
      "/command_sets/0/commands/0/exits/0/exit_code",
      "/command_sets/0/global_options/0",
    ]);
  });
});
