import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: [
      "test/unit/**/*.test.ts",
      "test/integration/**/*.test.ts",
      "test/parity/**/*.test.ts",
    ],
    globals: false,
    passWithNoTests: true,
  },
});
