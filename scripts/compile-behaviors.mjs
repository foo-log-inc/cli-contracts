import { readFileSync, writeFileSync } from "node:fs";
import { compileBehaviors, directorySource, parseYaml } from "ssot-contracts";
import { tsImport } from "tsx/esm/api";

const { withGeneratedMark } = await tsImport("../src/generation-mark.ts", import.meta.url);
const check = process.argv.includes("--check");
const out = "src/generated/behaviors";
const read = (file) => parseYaml(readFileSync(file, "utf8"), file)[0];
const config = read("ssot.config.yaml");
// 入力ファイルは CLI が選ぶ。生成時だけ分割規則に空の paths を与える。
config.instances = read("contracts/bindings.yaml").instances.map(binding => ({ ...binding, paths: [] }));
const { files } = await compileBehaviors(directorySource(process.cwd(), { config }), {
  out, check, validators: true, embed: ["renderers/*.yaml", "contracts/bindings.yaml"],
});
const definitions = JSON.parse(readFileSync("schemas/cli-contract.schema.json", "utf8")).$defs;
const keys = Object.fromEntries(Object.entries(definitions)
  .filter(([, schema]) => schema.properties)
  .map(([name, schema]) => [name, Object.keys(schema.properties)]));
const path = "src/generated/known-keys.ts";
const text = withGeneratedMark(path, "// npm run behaviors:generate で生成\nexport const propertyNames: Record<string, string[]> = " + JSON.stringify(keys, null, 2) + ";\n");
if (check) {
  const drift = files.filter(file => file.status === "drift").map(file => file.path);
  if (readFileSync(path, "utf8") !== text) drift.push(path);
  if (drift.length) throw new Error("生成物に差分があります " + drift.join(", "));
  console.log(`${files.length + 1} ファイル一致`);
} else {
  writeFileSync(path, text);
}
