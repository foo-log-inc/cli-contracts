/**
 * expr-eval.ts — expression-ir.md の参照評価器（規範実装）。
 *
 * 値モデル（../expression-ir.md §5）:
 *   int = bigint（i64 checked） / float = number（IEEE754, NaN/Inf は Failure）
 *   / string / bool / null / arr / obj
 *
 * 規範ポイント（§6/§8 の罠に対応）:
 *   - int 演算は checked i64（オーバーフロー = Failure）。TS では BigInt で実装
 *   - 評価結果が NaN / ±Infinity になった時点で Failure
 *   - mod は truncated division（符号は被除数。Python の % と異なる）
 *   - 文字列比較は code point 順（TS ネイティブ `<` の UTF-16 順ではない）
 *   - and / or / coalesce / cond は短絡評価（短絡側の Failure は発生しない）
 *   - 未知オペレータは fail-closed
 */
import type { ErrorDetail } from "./plan.js";
export type Value = bigint | number | string | boolean | null | Value[] | {
    [k: string]: Value;
};
export type Scope = Record<string, Value>;
export type FailureCode = "INT_OVERFLOW" | "NAN_OR_INF" | "MOD_ZERO" | "PRECISION_LOSS" | "TYPE_MISMATCH" | "NULL_REF" | "MISSING_PROP" | "UNKNOWN_BINDING" | "UNKNOWN_OP" | "INVALID_NODE" | "INVALID_LITERAL" | "FORBIDDEN_KEY" | "DECLARED_FAILURE";
export declare class ExprFailure extends Error {
    code: FailureCode;
    /**
     * 構造化された回復可能ペイロード（scp-error.md「The Error Value」）。宣言型と実際の値の**両方**を
     * 持つ地点（handler 結果の outType 適合検査）で載る。該当が無ければ undefined。
     */
    detail?: ErrorDetail;
    constructor(code: FailureCode, message: string, detail?: ErrorDetail);
}
export declare const I64_MIN: bigint;
export declare const I64_MAX: bigint;
export declare function cmpCodePoints(a: string, b: string): -1 | 0 | 1;
/**
 * 禁止キー（expression-ir.md §2.3/§8）。IR/JSON 由来の任意文字列キーからオブジェクトを
 * 構築するすべての経路で own key `"__proto__"` を fail-closed で拒否する。JS では
 * `out["__proto__"] = v` が prototype セッタを叩きキーが値として保持されない（TS では消える）
 * 一方、Python/Rust/Go は素直に保持するため、同一 IR が言語間で発散する（prototype
 * pollution の温床でもある）。全言語で `FORBIDDEN_KEY` に倒して一致させる。
 */
export declare const FORBIDDEN_OBJECT_KEY = "__proto__";
/** add/sub/mul（int×int checked, float×float finite, 混在 TYPE_MISMATCH）。 */
export declare function arithCore(op: "add" | "sub" | "mul", a: Value, b: Value): Value;
/** 単項マイナス。 */
export declare function negCore(a: Value): Value;
/** div（常に float。0除算は NaN/Inf 規則で Failure）。 */
export declare function divCore(a: Value, b: Value): Value;
/** mod（truncated、符号は被除数。int mod 0 は MOD_ZERO）。 */
export declare function modCore(a: Value, b: Value): Value;
/** concat（n-ary。string のみ。arity 検査は呼び側）。 */
export declare function concatCore(parts: Value[]): Value;
/** eq/ne。 */
export declare function eqNeCore(op: "eq" | "ne", a: Value, b: Value): Value;
/**
 * lt/le/gt/ge（同一型 int/float/string、string は code-point 順）。
 *
 * float は IEEE-754 の**半順序**: NaN が絡む対は「順序付け不能」（`null`）で、lt/le/gt/ge は
 * すべて false。int/string は全順序なので `null` にならない。半順序を 3 値に畳むと NaN が
 * 「等しい」に落ちて `le` と `ge` が同時に true になる（順序として非整合）うえ、生成物
 * （go/rust typed-native は IEEE 演算子を直に出す）と結果が食い違う。
 */
export declare function compareCore(op: "lt" | "le" | "gt" | "ge", a: Value, b: Value): Value;
/** len（配列のみ）。 */
export declare function lenCore(a: Value): Value;
/** 文字列の先頭の Unicode code point。 */
export declare function codePointCore(s: Value): Value;
/** strLen — code point の数。 */
export declare function strLenCore(s: Value): Value;
/** intToStr — 整数の 10 進の文字列（負は `-` のみ。float は対象外で TYPE_MISMATCH。expression-ir.md §3.2）。 */
export declare function intToStrCore(n: Value): Value;
/** floor — 以下で最大の整数（int）。 */
export declare function floorCore(f: Value): Value;
/** round — 最も近い整数（int）。中間は正の無限大の方向。 */
export declare function roundCore(f: Value): Value;
/** wireType — 値の JSON の型の名前（`"null"`・`"boolean"`・`"number"`・`"string"`・`"array"`・`"object"`。int と float は区別せず `"number"`。expression-ir.md §3.2）。 */
export declare function wireTypeCore(v: Value): Value;
/** wireOf — 値から不透明な値を作る（値はそのまま。不透明な値は値の表現を変えない）。 */
export declare function wireOfCore(v: Value): Value;
/** wireStr — 文字列ならその値、他は null。 */
export declare function wireStrCore(v: Value): Value;
/** wireBool — 真偽値ならその値、他は null。 */
export declare function wireBoolCore(v: Value): Value;
/** wireInt — int ならその値、小数部の無い float で i64 の範囲ならその整数、他は null。 */
export declare function wireIntCore(v: Value): Value;
/** wireFloat — float ならその値、int なら float へ広げた値、他は null。 */
export declare function wireFloatCore(v: Value): Value;
/** wireArr — 配列ならその値（要素は不透明な値のまま）、他は null。 */
export declare function wireArrCore(v: Value): Value;
/** chars — code point ごとに 1 要素の文字列の配列（空の文字列は空の配列）。 */
export declare function charsCore(s: Value): Value;
/** startsWith — code point 列の前方一致（空の接頭辞は true）。 */
export declare function startsWithCore(s: Value, p: Value): Value;
/** indexOf — 最初に一致する code point の位置（無ければ -1。空の部分文字列は 0）。 */
export declare function indexOfCore(s: Value, sub: Value): Value;
/** strSlice — code point 列に JS の `String.prototype.slice` と同じ規則（end が null なら末尾まで）。 */
export declare function strSliceCore(s: Value, start: Value, end: Value): Value;
/** reTest の第 2 引数（正準形の pattern の文字列リテラル）の検査。guard を通らない pattern は不正 IR（INVALID_NODE）。 */
export declare function reTestPattern(pattern: unknown): string;
/** reTest — 正準形の pattern（{@link reTestPattern} 済み）に一致する部分があるか。 */
export declare function reTestCore(s: Value, pattern: string): Value;
/** arrConcat — 左から右に連結。 */
export declare function arrConcatCore(parts: Value[]): Value;
/** flat — 1 段の平坦化（各要素が配列）。 */
export declare function flatCore(a: Value): Value;
/** includes — 前から `eq` の意味で比較し、一致した時点で true（float の NaN はどれとも等しくない）。 */
export declare function includesCore(a: Value, v: Value): Value;
/** join — 区切りで連結（空の配列は ""）。 */
export declare function joinCore(a: Value, sep: Value): Value;
/** keys — キーを code point 昇順（UTF-8 のバイト順）で並べる。 */
export declare function keysCore(m: Value): Value;
/**
 * fromEntries — key の配列と値の配列から Record（map）を作る（expression-ir.md §3.2）。i 番目の key に i 番目の値を置く。
 * 検査の順は位置の順: key の配列・値の配列（配列でなければ TYPE_MISMATCH）、長さの一致（不一致は TYPE_MISMATCH）、各 key（前から。
 * 文字列でなければ TYPE_MISMATCH、`__proto__` と NUL（U+0000）で始まる key は FORBIDDEN_KEY。後者は PHP の object が持てない member の名前）。
 * 同じ key の 2 度目以降は値を置き換え、member の位置は最初の位置のまま（JSON の object の重複した member・`Object.fromEntries` と同じ）。
 */
export declare function fromEntriesCore(ks: Value, vs: Value): Value;
/** sortStr — 文字列の配列を UTF-16 の code unit の昇順（JavaScript の既定の `sort` と同じ）に並べた新しい配列。 */
export declare function sortStrCore(a: Value): Value;
/** at — map はキーの値（無ければ null）、配列は 0 始まりの添字の要素（負・長さ以上は null）。 */
export declare function atCore(c: Value, k: Value): Value;
/**
 * get / getOpt — 計算式の欄の参照（struct の欄・map のキー。設計書 §2.7）。e が null なら get は `NULL_REF`（ref の中間の null と同じ）、
 * getOpt は null。e が object でなければ `TYPE_MISMATCH`。欄・キーが無ければ null（map は opt<V>。struct は型検査が欄の存在を保証する）。
 */
export declare function getCore(e: Value, key: string, optional: boolean): Value;
/** fold の入力の規則を interpreter と生成したループで共有する。 */
export declare function foldItems(over: Value): Value[];
/**
 * fold — init を初期の累積値とし、over の要素ごとに step で累積値を更新する（束縛は step の中だけ。意味論は expression-ir.md §3.3）。
 * over が null なら空の反復、配列でなければ TYPE_MISMATCH。評価の順は init → over → 各要素の step（呼び側が init・over を
 * 評価済みの値で渡す）。step の Failure はそのまま伝播する。
 */
export declare function foldCore(init: Value, over: Value, step: (acc: Value, e: Value) => Value): Value;
/** `node` が累積値そのものの参照 `{ref:[acc]}` か（{@link foldStepAppendKind} の "id"）。 */
export declare function isFoldAccRef(node: unknown, acc: string): boolean;
/**
 * foldStepAppendKind — fold の step が累積値の配列をどう更新するかの分類（interpreter・生成物・native の lowering の 1 つの判定）。
 *   - "id": 累積値をそのまま返す（`{ref:[acc]}`）。
 *   - "append": どの経路も、累積値をそのまま返すか、累積値を読まない被演算子を後ろに連結する（第 1 被演算子が累積値の `arrConcat`。`cond` の枝の中も可）。
 *   - null: それ以外（acc と as が同じ名前の場合を含む）。
 * "append" の step は、毎回の連結で累積値を複写する代わりに、自分だけが持つ配列へ後ろから足して同じ結果を得られる（`xs.map`・`xs.filter`・
 * `[...acc, x]` の reduce を要素数に比例する時間で実行する）。参照の判定は保守的（同じ名前の内側の束縛も累積値の参照と見なす）。
 */
export declare function foldStepAppendKind(step: unknown, acc: string, as: string): "id" | "append" | null;
/**
 * foldAppendCore — step が "append"（{@link foldStepAppendKind}）の fold。累積値は init の複写（自分だけが持つ配列）で、step は
 * {@link arrAppendCore} でそれに後ろから足す。結果・Failure（over の検査・連結の被演算子の検査）は {@link foldCore} と
 * `arrConcat` の step の組み合わせと同じ。init が配列でなければそのまま持ち、最初の連結が arrConcat と同じ TYPE_MISMATCH になる。
 */
export declare function foldAppendCore(init: Value, over: Value, step: (acc: Value, e: Value) => void): Value;
/**
 * arrAppendCore — `arrConcat:[acc, ...parts]` の結果を、累積値の配列 `acc` に後ろから足して作る（`acc` は fold が持つ配列）。
 * 被演算子の検査の順は {@link arrConcatCore} と同じ（acc、parts の順に配列であること）で、検査が全て通ってから足す。
 */
export declare function arrAppendCore(acc: Value, parts: Value[]): void;
/** bool ゲート（短絡系の native 制御フローが使う）。 */
export declare function requireBoolCore(v: Value, ctx: string): boolean;
/**
 * failIf（宣言した失敗。expression-ir.md §3）: 条件 `c`（strict な bool）が真なら DECLARED_FAILURE（メッセージは理由 `reason` そのまま）で
 * 失敗し、偽なら rest の値（rest は偽の時だけ評価する）。
 */
export declare function failIfCore(c: Value, reason: string, rest: () => Value): Value;
/** obj 構築（キー順・__proto__ は値評価前に FORBIDDEN_KEY）。entries は [key, 遅延評価 thunk]。 */
export declare function makeObjCore(entries: Array<[string, () => Value]>): Value;
/** {int:"…"} リテラル。 */
export declare function intLitCore(s: string): Value;
/** {float:n} リテラル。 */
export declare function floatLitCore(n: number): Value;
/** bare number リテラル（§2.3 分類）。 */
export declare function numberLitCore(n: number): Value;
/** ref/refOpt の native scope walk（optional=true は中間 null を null 伝播）。path は静的 string[]。 */
export declare function refCore(path: string[], scope: Scope, optional: boolean): Value;
export declare function evaluate(node: unknown, scope?: Scope): Value;
export declare function encodeValue(v: Value): unknown;
//# sourceMappingURL=expr-eval.d.ts.map