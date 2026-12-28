import { describe, it, expect, vi, afterEach } from "vitest";

// The agents command writes the resolved DSL; the contract declares its exit 1 with stderr
// in text format, so a failure to write it must end with exit 1 and a plain text line on stderr.
vi.mock("ssot-contracts/yaml", async (importOriginal) => ({
  ...(await importOriginal<typeof import("ssot-contracts/yaml")>()),
  stringifyYaml: () => {
    throw new Error("cannot stringify the DSL");
  },
}));

describe("agents command failure", () => {
  const argv = process.argv;

  afterEach(() => {
    process.argv = argv;
    process.exitCode = undefined;
    vi.restoreAllMocks();
    vi.resetModules();
  });

  it("ends with exit 1 and a plain text line on stderr, as the contract declares", async () => {
    let stderr = "";
    vi.spyOn(process.stderr, "write").mockImplementation((chunk: string | Uint8Array) => {
      stderr += String(chunk);
      return true;
    });
    process.argv = ["node", "cli-contracts", "agents"];

    await import("../../src/cli.js");
    await vi.waitFor(() => expect(process.exitCode).toBe(1), { timeout: 10_000 });

    expect(stderr).toBe("Failed to output DSL: cannot stringify the DSL\n");
  }, 15_000);
});
