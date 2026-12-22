import { transform } from "esbuild";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [
    {
      // The Leaf module of ssot.config.yaml (src/type-expr.ts) declares its Leaf with the standard decorator `@leaf`, which the
      // transform of vite (oxc) does not lower; tsc, tsx and the bundle (esbuild) lower it. The module is lowered as esbuild does.
      name: "standard-decorators",
      enforce: "pre",
      async transform(code, id) {
        if (!id.endsWith(".ts") || !/^\s*@leaf\b/m.test(code)) return undefined;
        const result = await transform(code, { loader: "ts", target: "es2022", format: "esm", sourcemap: true, sourcefile: id });
        return { code: result.code, map: result.map };
      },
    },
  ],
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
