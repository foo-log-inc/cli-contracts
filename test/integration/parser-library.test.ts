import { describe, expect, it, vi } from "vitest";
import { resolve } from "node:path";
import { parseContractFile } from "../../src/contract-source.js";
import { normalizeContract } from "../../src/normalizer.js";
import { buildRuntimeSpec } from "../../src/generators/runtime-spec.js";
import { createProgramRuntime } from "../../src/program-runtime.js";

async function program() {
  const file = resolve(import.meta.dirname, "../conformance/contracts/fmt.yaml");
  const ctx = await normalizeContract(await parseContractFile(file));
  const { nodes, global, registrations } = buildRuntimeSpec(ctx);
  const command = vi.fn(async (..._args: unknown[]) => undefined);
  const positional = registrations.options.some(o => o.shadowedAt >= 0);
  const runtime = createProgramRuntime({ ...registrations, nodes, global, positional }, "1.0.0", { command, exitCodes: {} });
  return { command, run: (...args: string[]) => runtime.parse(["node", "fmt", ...args]) };
}

describe("生成した program の runtime", () => {
  it("複数の program と再実行で handler と反復値を共有しない", async () => {
    const a = await program();
    const b = await program();
    await Promise.all([a.run("--lang", "rust"), b.run("--lang", "ts")]);
    await a.run();
    expect(a.command.mock.calls.map(call => call[2])).toEqual([{width: "100", lang: ["rust"]}, {width: "100", lang: ["go"]}]);
    expect(b.command.mock.calls.map(call => call[2])).toEqual([{width: "100", lang: ["ts"]}]);
  });

  it("既定コマンドの隠し名でも起動できる", async () => {
    const p = await program();
    await p.run("format", "a.go");
    expect(p.command.mock.calls[0]?.slice(0, 2)).toEqual(["format", [["a.go"]]]);
  });
});
