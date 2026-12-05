/**
 * 診断の一致の試験が使う入口。試験は、この 1 か所を通して実装を呼ぶ。
 * 実装の入口が変わる場合（非同期化・統合）は、この対応だけを書き換える。
 */
import {
  parseContractFile,
  parseContractString,
  resolveContractFile,
  resolveContractString,
  validateContract,
  resolveRefs,
} from "../../src/index.js";
import { parseConfigFile, parseConfigString } from "../../src/parser.js";
import type { Entry } from "./run.js";

export const entry: Entry = {
  parseContractFile,
  parseContractString,
  resolveContractFile,
  resolveContractString,
  parseConfigFile,
  parseConfigString,
  validateContract,
  resolveRefs,
};
