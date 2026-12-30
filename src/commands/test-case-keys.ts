const CASE_KEYS = ["id", "commandSet", "command", "profile", "args", "options", "argv", "stdin", "expect"];
const EXPECT_KEYS = ["exitCode", "stdout", "stderr"];
const STREAM_KEYS = ["matchesSchema", "contains", "absent"];

/** A key that the case format does not declare is an error, so that a misspelled expectation is not skipped. */
export function assertDeclaredKeys(testCase: unknown, file: string): void {
  const check = (value: unknown, keys: string[], at: string): void => {
    if (typeof value !== "object" || value === null || Array.isArray(value)) return;
    const unknown = Object.keys(value).find((key) => !keys.includes(key));
    if (unknown !== undefined) throw new Error(`Test case file ${file}: unknown key ${JSON.stringify(at + unknown)}`);
  };
  check(testCase, CASE_KEYS, "");
  const expected = (testCase as { expect?: Record<string, unknown> } | null)?.expect;
  check(expected, EXPECT_KEYS, "expect.");
  check(expected?.["stdout"], STREAM_KEYS, "expect.stdout.");
  check(expected?.["stderr"], STREAM_KEYS, "expect.stderr.");
}
