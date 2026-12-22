import { describe, it, expect } from "vitest";
import { parseContractString } from "../../../src/contract-source.js";
import { normalizeContract } from "../../../src/normalizer.js";
import { generateTypeScript } from "../../../src/generators/typescript.js";
import { generateGo } from "../../../src/generators/go.js";
import { generateRust } from "../../../src/generators/rust.js";
import { generatePython } from "../../../src/generators/python.js";
import { generatePhp } from "../../../src/generators/php.js";

// A repeatable option is given once for each of its values; its schema is that
// of each value, or an array whose items are (both are written in contracts).
const CONTRACT = `
cli_contracts: 0.1.0
info:
  title: T
  version: 0.1.0
command_sets:
  tool:
    executable: tool
    commands:
      run:
        summary: Run.
        options:
          - name: weight
            value_name: w
            repeatable: true
            schema:
              type: array
              items:
                type: number
          - name: port
            value_name: n
            repeatable: true
            schema:
              type: array
              items:
                type: integer
          - name: tag
            value_name: t
            repeatable: true
            schema:
              type: string
        exits:
          '0':
            description: OK.
`;

describe("the client's type of a repeatable option whose schema is an array (#189)", () => {
  it("is an array of the schema's items, as that of a repeatable option whose schema is of each value, in every language", async () => {
    const ctx = await normalizeContract(await parseContractString(CONTRACT));
    const ts = (await generateTypeScript(ctx))["types.ts"]!;
    const go = generateGo(ctx, { package: "gen" })["types.go"]!;
    const rust = generateRust(ctx)["types.rs"]!;
    const python = generatePython(ctx)["types.py"]!;
    const php = generatePhp(ctx, { namespace: "App\\Cli" })["RunOptions.php"]!;

    expect(ts).toContain("export interface RunOptions {\n  weight?: number[];\n  port?: number[];\n  tag?: string[];\n}");
    expect(go).toMatch(/\tWeight \[\]float64\n\tPort {3}\[\]int64\n\tTag {4}\[\]string\n/);
    expect(rust).toContain("    pub weight: Option<Vec<f64>>,\n    pub port: Option<Vec<i64>>,\n    pub tag: Option<Vec<String>>,\n");
    expect(python).toContain('"weight": NotRequired[List[float]], "port": NotRequired[List[int]], "tag": NotRequired[List[str]]');
    expect(php).toContain(" * @param list<float>|null $weight\n * @param list<int>|null $port\n * @param list<string>|null $tag\n");
  });
});
