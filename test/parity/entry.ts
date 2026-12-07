/**
 * 診断の一致の試験が使う入口。試験は、この 1 か所を通して実装を呼ぶ。
 * 実装の入口が変わる場合（非同期化・統合）は、この対応だけを書き換える。
 *
 * 文字列の合成（旧版の resolveContractString）は、parseContractString に統合した（設計 5.2 節の D-14）。
 * 基準の resolveContractString の項目は、parseContractString の結果の文書で観測する。
 */
import {
  parseContractFile,
  parseContractString,
  resolveContractFile,
  validateContract,
  resolveRefs,
} from "../../src/index.js";
import { parseConfigFile, parseConfigString } from "../../src/contract-source.js";
import type { Entry } from "./run.js";

export const entry: Entry = {
  parseContractFile,
  parseContractString,
  resolveContractFile,
  resolveContractString: async (content, filePath) => ({ document: await parseContractString(content, filePath) }),
  parseConfigFile,
  parseConfigString,
  validateContract,
  resolveRefs,
};
