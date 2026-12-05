import { describe, it, expect, vi, afterEach } from "vitest";

// The agents command writes the resolved DSL; a failure to write it must end with the
// exit the contract declares (exit 1) and an Error JSON on stderr, like every other command.
vi.mock("yaml", async (importOriginal) => ({
  ...(await importOriginal<typeof import("yaml")>()),
  stringify: () => {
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

  it("ends with exit 1 and an Error JSON on stderr", async () => {
    let stderr = "";
    vi.spyOn(process.stderr, "write").mockImplementation((chunk: string | Uint8Array) => {
      stderr += String(chunk);
      return true;
    });
    process.argv = ["node", "cli-contracts", "agents"];

    await import("../../src/cli.js");
    await vi.waitFor(() => expect(process.exitCode).toBe(1));

    expect(JSON.parse(stderr)).toEqual({ code: "UNEXPECTED", message: "cannot stringify the DSL" });
  });
});
