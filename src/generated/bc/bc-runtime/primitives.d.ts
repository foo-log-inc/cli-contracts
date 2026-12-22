/**
 * primitives.ts — codegen が直呼びできる安定 primitive 公開面（bc#36 / typed-codegen.md §3.4）。
 *
 * これは **A0 = 公開面の確定**（emitter 生成ロジックは A1/#37）。生成コードが
 * 「細粒度 primitive を呼ぶ」ための callable surface。
 *
 * 最重要規律: **演算子意味論は再実装しない**、かつ **codegen は IR を出力しない**（bc no-ir
 * invariant）。各 native primitive は被演算子を**評価済み Value**（短絡系は遅延 thunk）で受け、
 * 意味論 SSoT の value-core（expr-eval.ts の arithCore/compareCore/makeObjCore/… — `evaluate` の
 * 各アームと同一実装）へ委譲する。よって意味論（INT_OVERFLOW / PRECISION_LOSS / MOD_ZERO /
 * NULL_REF / TYPE_MISMATCH / FORBIDDEN_KEY / 短絡 / code-point 順 等）は `evaluate` と完全一致
 * （実装が一本なので発散不能）。生 IR の実行が要る経路（ir exec surface）は `evaluate` を直接使う。
 *
 * これに加えて runPlan / bounded 並行 / skip・unproduced / hydration helper を再エクスポート
 * または薄く公開する（いずれも既存実装を SSoT として共有）。
 */
import { type Value, type Scope } from "./expr-eval.js";
import { type RelationKind } from "./plan.js";
/** Expression IR ノード型（`ir` exec surface / evaluate が解釈する。native primitive は使わない）。 */
export type Expr = unknown;
/** 遅延評価される被演算子（短絡 and/or/cond/coalesce 用）。 */
export type Thunk = () => Value;
export declare function slBind(scope: Scope, head: string): Value;
export declare function slField(op: "ref" | "refOpt", cur: Value, seg: string): Value;
export declare function slCat(...parts: Value[]): string;
/** 参照（native scope walk。中間 null は NULL_REF）。path は静的 string[]。 */
export declare function ref(path: string[], scope: Scope): Value;
/** null 安全参照（中間 null は null 伝播）。 */
export declare function refOpt(path: string[], scope: Scope): Value;
/** `{int:"..."}` リテラル。 */
export declare function intLit(literal: string): Value;
/** `{float:n}` リテラル。 */
export declare function floatLit(n: number): Value;
/** bare number リテラル（§2.3 分類）。 */
export declare function numberLit(n: number): Value;
/** object 構築（キー順・__proto__ は値評価前に FORBIDDEN_KEY）。値は遅延 thunk。 */
export declare function obj(entries: Array<[string, Thunk]>): Value;
/** array 構築（要素は評価済み Value、左→右順）。 */
export declare function arr(elems: Value[]): Value;
/** 加算/減算/乗算（int×int checked / float×float finite / 混在 TYPE_MISMATCH）。 */
export declare function add(a: Value, b: Value): Value;
export declare function sub(a: Value, b: Value): Value;
export declare function mul(a: Value, b: Value): Value;
/** 単項マイナス。 */
export declare function neg(a: Value): Value;
/** 除算（常に float）。 */
export declare function div(a: Value, b: Value): Value;
/** 剰余。 */
export declare function mod(a: Value, b: Value): Value;
/** 文字列連結（string のみ。要素は評価済み Value）。 */
export declare function concat(parts: Value[]): Value;
/** 等価/非等価。 */
export declare function eq(a: Value, b: Value): Value;
export declare function ne(a: Value, b: Value): Value;
/** 比較（同一型 int/float/string、string は code-point 順）。 */
export declare function lt(a: Value, b: Value): Value;
export declare function le(a: Value, b: Value): Value;
export declare function gt(a: Value, b: Value): Value;
export declare function ge(a: Value, b: Value): Value;
/** 論理積（短絡: 左辺 false なら右辺 thunk は呼ばない）。 */
export declare function and(a: Thunk, b: Thunk): Value;
/** 論理和（短絡: 左辺 true なら右辺 thunk は呼ばない）。 */
export declare function or(a: Thunk, b: Thunk): Value;
/** 論理否定（strict bool）。被演算子は評価済み。 */
export declare function not(a: Value): Value;
/** null 合体（左が null のときだけ右 thunk を評価）。 */
export declare function coalesce(a: Thunk, b: Thunk): Value;
/** 条件（strict bool。採用側 thunk のみ評価）。 */
export declare function cond(c: Thunk, then: Thunk, els: Thunk): Value;
/** 宣言した失敗（条件が真なら DECLARED_FAILURE〔メッセージは理由〕。偽なら rest thunk の値。理由は生成物の文字列リテラル）。 */
export declare function failIf(c: Thunk, reason: string, rest: Thunk): Value;
/** 配列長（配列のみ）。 */
export declare function len(a: Value): Value;
/** 文字列・配列・Record の value operator（code point 単位。意味論は expr-eval.ts の value-core）。 */
export declare function strLen(a: Value): Value;
export declare function codePoint(a: Value): Value;
/** 整数の 10 進の文字列（expression-ir.md §3.2）。 */
export declare function intToStr(a: Value): Value;
export declare function floor(a: Value): Value;
export declare function round(a: Value): Value;
/** 不透明な値の型の判定・絞り込み（expression-ir.md §3.2）。 */
export declare function wireType(a: Value): Value;
export declare function wireStr(a: Value): Value;
export declare function wireBool(a: Value): Value;
export declare function wireInt(a: Value): Value;
export declare function wireFloat(a: Value): Value;
export declare function wireArr(a: Value): Value;
export declare function wireOf(a: Value): Value;
export declare function chars(a: Value): Value;
export declare function startsWith(a: Value, b: Value): Value;
export declare function indexOf(a: Value, b: Value): Value;
export declare function strSlice(s: Value, start: Value, end: Value): Value;
/** reTest — `pattern` は IR の正準形の文字列リテラル（生成コードは静的な文字列を渡す）。 */
export declare function reTest(s: Value, pattern: string): Value;
/** 検査済みの pattern（{@link reTestPrepare}）。検査に失敗した pattern は、その Failure を呼び出しの時に投げるために持つ。 */
export interface PreparedPattern {
    readonly pattern: string | null;
    readonly failure: unknown;
}
/**
 * reTestPrepare — 生成コードの module の読み込みの時に、pattern の正準形の検査（{@link reTestPattern}）を 1 回だけ行う。検査の失敗は
 * 読み込みの時に投げず、{@link reTestPrepared} の呼び出しの時に同じ Failure を投げる（expression-ir.md §3.3: the error is reported at the call）。
 */
export declare function reTestPrepare(pattern: string): PreparedPattern;
/** reTestPrepared — {@link reTestPrepare} で検査した pattern の reTest（値と Failure は {@link reTest} と同じ）。 */
export declare function reTestPrepared(s: Value, prepared: PreparedPattern): Value;
export declare function arrConcat(parts: Value[]): Value;
export declare function flat(a: Value): Value;
export declare function includes(a: Value, v: Value): Value;
export declare function join(a: Value, sep: Value): Value;
export declare function keys(m: Value): Value;
/** fromEntries — key の配列と値の配列から Record（expression-ir.md §3.2）。 */
export declare function fromEntries(ks: Value, vs: Value): Value;
export declare function sortStr(a: Value): Value;
export declare function at(c: Value, k: Value): Value;
/** get / getOpt — 計算式の欄の参照。`key` は欄の名前の文字列リテラル。 */
export declare function get(e: Value, key: string): Value;
export declare function getOpt(e: Value, key: string): Value;
export { foldItems } from "./expr-eval.js";
/** fold — init・over は評価済みの値（評価の順は init → over）。step は (累積値, 要素) から次の累積値を返す（生成コードは束縛を足した scope で式を評価する）。 */
export declare function fold(init: Value, over: Value, step: (acc: Value, e: Value) => Value): Value;
/** foldAppend — step が累積値の配列に後ろから足す fold（foldStepAppendKind が "append"）。step は {@link arrAppend} で累積値に足す。 */
export declare function foldAppend(init: Value, over: Value, step: (acc: Value, e: Value) => void): Value;
/** arrAppend — `arrConcat:[acc, ...parts]` を、fold が持つ累積値の配列 `acc` に後ろから足して作る。 */
export declare function arrAppend(acc: Value, parts: Value[]): void;
/**
 * mapWithConcurrency — 入力順を保存し、in-flight を `concurrency` で上限する bounded 並行 map。
 * execution-plan.md §4 の determinism 規律（output[i]=worker(items[i]) / 完了順非依存 /
 * FIFO dispatch）を単体 primitive として公開する。runPlanAsync 内の同名機構と同一規律。
 *
 * @param items       入力（順序保存の基準）。
 * @param concurrency 同時 in-flight 上限（<=1 で逐次）。
 * @param worker      各要素の非同期処理（`worker(item, index)`）。
 * @returns           `items` と同じ長さ・順序の結果配列。
 */
export declare function mapWithConcurrency<T, R>(items: readonly T[], concurrency: number, worker: (item: T, index: number) => R | Promise<R>): Promise<R[]>;
/**
 * 未生成 Port（Skip）の表現値を返す。single→null / connection→空 connection。
 * 判定 SSoT は plan.ts の {@link unproducedValueSSoT}（§2 末尾）。ここはそれを生成コード向けに
 * 再公開する公開面であり、literal を写さない（"connection → 空 connection、それ以外 → null" の決定は
 * plan.ts に 1 箇所）。
 */
export declare function unproducedValue(kind: RelationKind | undefined): Value;
/** connection relation の未生成 = {items:[],cursor:null}（unproducedValue("connection") の明示版）。 */
export declare function skipConnection(): Value;
export { conformScalar, conformShapeFail, conformMissingProp, conformForbiddenKey, intOfJson } from "./behavior.js";
//# sourceMappingURL=primitives.d.ts.map