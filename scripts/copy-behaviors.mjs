import { cpSync } from "node:fs";

// tsc の対象外である契約の生成済み JavaScript と型宣言を配布する。
cpSync(new URL("../src/generated/behaviors/", import.meta.url), new URL("../dist/generated/behaviors/", import.meta.url), { recursive: true });
