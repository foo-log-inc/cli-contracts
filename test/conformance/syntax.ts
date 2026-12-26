import { isDeepStrictEqual } from "node:util";
import { HANDLER_PREFIX, PROGRAM_VERSION, USAGE_PREFIX, type Vector } from "./shared.js";

const contractCodes = new Set(["commander.invalidArgument", "commander.missingMandatoryOptionValue", "commander.conflictingOption"]);
const usage = /^usage:/im;

// 一つの argv を plain と onUsageError で対にする。ライブラリの表示だけを正規化し、
// 契約検査、handler、policy、extract はメッセージや出力先を含めて比較する。
function outcome(plain: Vector, custom: Vector) {
  const fail = (why: string): never => {
    throw new Error(plain.contract + " " + JSON.stringify(plain.argv) + " " + why);
  };
  if (custom.stderr.startsWith(USAGE_PREFIX)) {
    const { code, exitCode, message, command } = JSON.parse(custom.stderr.slice(USAGE_PREFIX.length));
    if (custom.exitCode !== 2 || exitCode !== 1 || plain.exitCode !== 1 || plain.stdout || custom.stdout ||
        typeof code !== "string" || typeof message !== "string" || !message.trim() || plain.stderr !== message + "\n") {
      fail("診断の終了値・出力先・本文が不一致");
    }
    if (/SECRETVALUE|AKIAIOSFODNN7EXAMPLE|NOT-A-VALID-ID|BEGIN PRIVATE KEY/.test(custom.stderr)) fail("診断に入力値が混入");
    if (code === "commander.help" && !usage.test(message)) fail("help に使用法がない");
    // 解析ライブラリごとに違う文のうち、宣言された名前の候補は言語をまたいで照らす。
    const suggestion = /\(Did you mean [^\n]*\?\)$/.exec(message)?.[0];
    if (contractCodes.has(code)) return { code, command, message };
    return suggestion ? { code, suggestion } : { code };
  }
  const { stdout, stderr, exitCode } = plain;
  if (custom.exitCode !== exitCode || custom.stdout !== stdout || custom.stderr !== stderr || stderr) fail("出力または終了値が不一致");
  if (stdout.startsWith(HANDLER_PREFIX)) return { exitCode, handler: stdout.slice(HANDLER_PREFIX.length) };
  if (exitCode === 0 && usage.test(stdout)) {
    const longHelp = plain.contract === "hosted.yaml" || (plain.contract === "overlap.yaml" && plain.argv[0] === "send");
    if (longHelp && (!stdout.includes("--help") || /-h,?\s+--help/.test(stdout))) fail("契約の -h と help の別名が衝突");
    return { help: true };
  }
  if (exitCode === 0 && stdout.trim().split(/\s+/).at(-1) === PROGRAM_VERSION) return { version: true };
  return { exitCode, stdout };
}

function pairs(vectors: Vector[]) {
  const plain = vectors.filter(v => v.variant === "plain");
  const custom = vectors.filter(v => v.variant === "usage");
  return plain.map((v, i) => {
    const u = custom[i]!;
    if (v.contract !== u.contract || !isDeepStrictEqual(v.argv, u.argv)) throw new Error("argv の対応が不一致");
    return { contract: v.contract, argv: v.argv, result: outcome(v, u) };
  });
}

export function syntaxDifferences(lang: string, reference: Vector[], actual: Vector[]) {
  const expected = pairs(reference);
  const observed = pairs(actual);
  if (observed.length !== expected.length) throw new Error(lang + " の実行件数が不一致");
  return observed.filter(({ contract, argv, result }, i) => {
    const e = expected[i]!;
    const key = contract + " " + JSON.stringify(argv);
    if (contract !== e.contract || !isDeepStrictEqual(argv, e.argv)) throw new Error(key + " の入力が不一致");
    // pflag の bool 指定。extract の出力は --all と同一であること。
    if (lang === "go" && isDeepStrictEqual(argv, ["extract", "--all=true"])) {
      const all = expected.find(v => v.contract === contract && isDeepStrictEqual(v.argv, ["extract", "--all"]));
      if (!isDeepStrictEqual(result, all?.result)) throw new Error(key + " の extract が不一致");
      return false;
    }
    if (isDeepStrictEqual(result, e.result)) return false;
    // Cobra は子の前の同名 flag も子に束縛する。
    const child = lang === "go" && contract === "fmt.yaml" && isDeepStrictEqual(argv, ["--width", "48", "version-info"]);
    if (!child && result.handler && e.result.handler) throw new Error(key + " の handler 引数または終了値が不一致");
    if (result.message && e.result.message) throw new Error(key + " の契約検査が不一致");
    if (result.stdout !== undefined || e.result.stdout !== undefined) {
      throw new Error(key + " の出力が不一致");
    }
    return true;
  });
}
