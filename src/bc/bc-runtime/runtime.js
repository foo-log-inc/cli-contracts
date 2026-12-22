var __defProp = Object.defineProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};

// node_modules/behavior-contracts/dist/spec-versions.js
var SPEC_VERSIONS = {
  expression: 2,
  // v2: obj の __proto__ own key を FORBIDDEN_KEY に（fail-closed）
  template: 1,
  plan: 1,
  canonical: 2,
  // v2: obj 値の __proto__ own key を FORBIDDEN_KEY に（fail-closed）
  behavior: 6,
  // v6: de-box は宣言型に対して total — wire に在っても宣言 outType が名指さないキーはノード結果から落ちる（従来は interpreter だけが保持し typed-native は保持できず、同じ IR・同じデータで言語族ごとに返るキー集合が割れていた）。v5 は二つの変更を運んだ: (a) map ノードの Element Error Policy Kind（error|skip）+ Failure が運ぶ構造化 detail（scp-error.md）; (b) DECLARED optional なポートの OMITTED キーは null に束縛される。
  guard: 5,
  // v5: 型記法の obj が残りの member の型 `rest` を持てる（宣言済みの各 member は rest に代入できること — 5 言語の guard が検査）。v4: 不透明ワイヤ契約の 5 言語一致（#205）: 型記法が `value`（bc#156）と `{map:T}` を全言語で受理し、node の `wirePassthrough` と `outType` は同値（flag ⇔ `value`/`{arr:"value"}`）、component の `outputType` は `value` を含めない（§D4b）。v3 = map elementPolicy 閉集合（error|skip）+ batched map での skip 宣言 reject、v2 = assertCompiled + UNTYPED_NODE + operator 型シグネチャ SSoT の accept/reject
  c2: 1,
  // 初版（bc#28: c2-catalog-swap — catalog-swap 実行 + IR 構造一致の 5 言語 pin）
  provenance: 1
  // 初版（#128/A6）: シリアライズ境界の canonical fingerprint 照合（改竄/stale の 5 言語 loud reject）+ 非空虚性（CONFORMANCE_MUTATE）
};
var ENVELOPE_SPEC_VERSION = "1.1";

// node_modules/behavior-contracts/dist/regex-dialect.js
var REGEX_MAX_REPEAT = 1e3;
var REGEX_MAX_DEPTH = 200;
var RegexDialectError = class extends Error {
  constructor(message) {
    super(message);
    this.name = "RegexDialectError";
  }
};
function dialectFail(message) {
  throw new RegexDialectError(message);
}
var META = /* @__PURE__ */ new Set(["\\", "^", "$", ".", "|", "?", "*", "+", "(", ")", "[", "]", "{", "}"]);
var CLASS_META = /* @__PURE__ */ new Set(["\\", "]", "[", "^", "-", "|"]);
function cpOf(ch) {
  return ch.codePointAt(0);
}
function isSurrogate(cp) {
  return cp >= 55296 && cp <= 57343;
}
function assertUsableChar(ch, where) {
  const cp = cpOf(ch);
  if (cp === 0)
    dialectFail(`${where}: U+0000 cannot appear in a pattern`);
  if (isSurrogate(cp))
    dialectFail(`${where}: a lone surrogate (U+${cp.toString(16).toUpperCase()}) cannot appear in a pattern`);
}
function assertCanonicalRegex(p) {
  const cps = Array.from(p);
  let i = 0;
  const peek = () => cps[i];
  const bad = (msg) => dialectFail(`${msg} at code point ${i} of ${JSON.stringify(p)}`);
  const parseNumber = () => {
    const start = i;
    while (i < cps.length && cps[i] >= "0" && cps[i] <= "9")
      i++;
    const digits = cps.slice(start, i).join("");
    if (digits === "")
      return bad("expected a repeat count");
    if (digits.length > 1 && digits[0] === "0")
      return bad("a repeat count has no leading zero");
    const n = Number(digits);
    if (!Number.isSafeInteger(n) || n > REGEX_MAX_REPEAT)
      return bad(`a repeat count exceeds ${REGEX_MAX_REPEAT}`);
    return n;
  };
  const parseQuant = () => {
    const c = peek();
    if (c === "*" || c === "+" || c === "?") {
      i++;
      return 1;
    }
    if (c !== "{")
      return 1;
    i++;
    const lo = parseNumber();
    if (peek() === "}") {
      i++;
      return Math.max(lo, 1);
    }
    if (peek() !== ",")
      return bad("malformed repeat count");
    i++;
    if (peek() === "}") {
      i++;
      return Math.max(lo, 1);
    }
    const hi = parseNumber();
    if (peek() !== "}")
      return bad("malformed repeat count");
    i++;
    if (lo > hi)
      bad("a repeat range must have n <= m");
    return Math.max(hi, 1);
  };
  let lastRaw = "";
  const parseClassChar = () => {
    const c = peek();
    if (c === void 0)
      return bad("unterminated character class");
    if (c === "\\") {
      i++;
      const e = peek();
      if (e === void 0 || !CLASS_META.has(e))
        return bad("only \\ ] [ ^ - | can be escaped inside a character class");
      i++;
      lastRaw = "";
      return cpOf(e);
    }
    if (CLASS_META.has(c))
      return bad(`'${c}' must be escaped inside a character class`);
    if ((c === "&" || c === "~") && lastRaw === c)
      bad(`an unescaped '${c}${c}' inside a character class is a set operator in some engines`);
    assertUsableChar(c, `at code point ${i}`);
    i++;
    lastRaw = c;
    return cpOf(c);
  };
  const parseClass = () => {
    i++;
    lastRaw = "";
    if (peek() === "^")
      i++;
    let items = 0;
    while (peek() !== "]") {
      const lo = parseClassChar();
      if (peek() === "-") {
        i++;
        lastRaw = "";
        const hi = parseClassChar();
        if (lo > hi)
          bad("a character-class range must have lo <= hi");
      }
      items++;
    }
    if (items === 0)
      bad("an empty character class");
    i++;
  };
  const parseAlt = (depth) => {
    if (depth > REGEX_MAX_DEPTH)
      bad(`groups are nested more than ${REGEX_MAX_DEPTH} deep`);
    let maxProduct = 1;
    for (; ; ) {
      for (; ; ) {
        const c = peek();
        if (c === void 0 || c === "|")
          break;
        if (c === ")") {
          if (depth === 0)
            bad("unbalanced ')'");
          break;
        }
        if (c === "$") {
          if (depth !== 0 || i !== cps.length - 1)
            bad("'$' may only be the last code point of the pattern");
          break;
        }
        if (c === "^")
          bad("'^' may only be the first code point of the pattern");
        if (c === "*" || c === "+" || c === "?" || c === "{" || c === "}" || c === "]" || c === ".") {
          bad(`'${c}' must be escaped (or is not allowed here)`);
        }
        let inner = 1;
        if (c === "\\") {
          i++;
          const e = peek();
          if (e === void 0 || !META.has(e))
            bad("only a meta character can be escaped outside a character class");
          i++;
        } else if (c === "[") {
          parseClass();
        } else if (c === "(") {
          if (cps[i + 1] !== "?" || cps[i + 2] !== ":")
            bad("only the non-capturing group '(?:' is allowed");
          i += 3;
          inner = parseAlt(depth + 1);
          if (peek() !== ")")
            bad("unterminated group");
          i++;
        } else {
          assertUsableChar(c, `at code point ${i}`);
          i++;
        }
        const product = inner * parseQuant();
        if (product > REGEX_MAX_REPEAT)
          bad(`the product of nested repeat counts exceeds ${REGEX_MAX_REPEAT}`);
        if (product > maxProduct)
          maxProduct = product;
        const q = peek();
        if (q === "*" || q === "+" || q === "?" || q === "{")
          bad("a quantifier cannot follow a quantifier (lazy / stacked quantifiers are not allowed)");
      }
      if (peek() === "|") {
        i++;
        continue;
      }
      return maxProduct;
    }
  };
  if (peek() === "^")
    i++;
  parseAlt(0);
  if (peek() === "$")
    i++;
  if (i !== cps.length)
    bad("trailing input");
}
var COMPILED = /* @__PURE__ */ new Map();
function compiledCanonicalRegex(p) {
  let re = COMPILED.get(p);
  if (re === void 0) {
    re = new RegExp(p, "u");
    COMPILED.set(p, re);
  }
  return re;
}

// node_modules/behavior-contracts/dist/expr-eval.js
var ExprFailure = class extends Error {
  code;
  /**
   * 構造化された回復可能ペイロード（scp-error.md「The Error Value」）。宣言型と実際の値の**両方**を
   * 持つ地点（handler 結果の outType 適合検査）で載る。該当が無ければ undefined。
   */
  detail;
  constructor(code, message, detail) {
    super(message);
    this.code = code;
    if (detail !== void 0)
      this.detail = detail;
    this.name = "ExprFailure";
  }
};
function fail(code, message) {
  throw new ExprFailure(code, message);
}
var I64_MIN = -(2n ** 63n);
var I64_MAX = 2n ** 63n - 1n;
var WIDEN_EXACT = 2n ** 53n;
function checkI64(v) {
  if (v < I64_MIN || v > I64_MAX)
    fail("INT_OVERFLOW", `i64 overflow: ${v}`);
  return v;
}
function checkFinite(v) {
  if (!Number.isFinite(v))
    fail("NAN_OR_INF", `non-finite float: ${v}`);
  return v;
}
function widenToFloat(v) {
  if (typeof v === "number")
    return v;
  if (typeof v === "bigint") {
    if (v > WIDEN_EXACT || v < -WIDEN_EXACT)
      fail("PRECISION_LOSS", `int ${v} exceeds exact float range (\xB12^53)`);
    return Number(v);
  }
  fail("TYPE_MISMATCH", `numeric operand expected, got ${typeName(v)}`);
}
function cmpCodePoints(a, b) {
  const ia = a[Symbol.iterator]();
  const ib = b[Symbol.iterator]();
  for (; ; ) {
    const ra = ia.next();
    const rb = ib.next();
    if (ra.done && rb.done)
      return 0;
    if (ra.done)
      return -1;
    if (rb.done)
      return 1;
    const ca = ra.value.codePointAt(0);
    const cb = rb.value.codePointAt(0);
    if (ca !== cb)
      return ca < cb ? -1 : 1;
  }
}
function typeName(v) {
  if (v === null)
    return "null";
  if (typeof v === "bigint")
    return "int";
  if (typeof v === "number")
    return "float";
  if (Array.isArray(v))
    return "arr";
  return typeof v;
}
function requireBool(v, ctx) {
  if (typeof v !== "boolean")
    fail("TYPE_MISMATCH", `${ctx}: bool expected, got ${typeName(v)}\uFF08truthiness \u306F\u5B58\u5728\u3057\u306A\u3044\uFF09`);
  return v;
}
function isPlainObject(v) {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}
var FORBIDDEN_OBJECT_KEY = "__proto__";
function arithCore(op, a, b) {
  if (typeof a === "bigint" && typeof b === "bigint") {
    const r = op === "add" ? a + b : op === "sub" ? a - b : a * b;
    return checkI64(r);
  }
  if (typeof a === "number" && typeof b === "number") {
    const r = op === "add" ? a + b : op === "sub" ? a - b : a * b;
    return checkFinite(r);
  }
  fail("TYPE_MISMATCH", `${op}: int\xD7int \u304B float\xD7float\uFF08got ${typeName(a)}\xD7${typeName(b)}\uFF09`);
}
function negCore(a) {
  if (typeof a === "bigint")
    return checkI64(-a);
  if (typeof a === "number")
    return checkFinite(-a);
  fail("TYPE_MISMATCH", `neg: numeric expected, got ${typeName(a)}`);
}
function divCore(a, b) {
  return checkFinite(widenToFloat(a) / widenToFloat(b));
}
function modCore(a, b) {
  if (typeof a === "bigint" && typeof b === "bigint") {
    if (b === 0n)
      fail("MOD_ZERO", "int mod by zero");
    return checkI64(a % b);
  }
  if (typeof a === "number" && typeof b === "number")
    return checkFinite(a % b);
  fail("TYPE_MISMATCH", `mod: int\xD7int \u304B float\xD7float\uFF08got ${typeName(a)}\xD7${typeName(b)}\uFF09`);
}
function concatCore(parts) {
  for (const p of parts)
    if (typeof p !== "string")
      fail("TYPE_MISMATCH", `concat: string \u306E\u307F\uFF08got ${typeName(p)}\uFF09`);
  return parts.join("");
}
function eqNeCore(op, a, b) {
  const equal = valueEquals(a, b);
  return op === "eq" ? equal : !equal;
}
function compareCore(op, a, b) {
  let c;
  if (typeof a === "bigint" && typeof b === "bigint")
    c = a < b ? -1 : a > b ? 1 : 0;
  else if (typeof a === "number" && typeof b === "number")
    c = a < b ? -1 : a > b ? 1 : a === b ? 0 : null;
  else if (typeof a === "string" && typeof b === "string")
    c = cmpCodePoints(a, b);
  else
    fail("TYPE_MISMATCH", `${op}: \u540C\u4E00\u578B\u306E int/float/string \u306E\u307F\uFF08got ${typeName(a)}\xD7${typeName(b)}\uFF09`);
  if (c === null)
    return false;
  switch (op) {
    case "lt":
      return c < 0;
    case "le":
      return c <= 0;
    case "gt":
      return c > 0;
    default:
      return c >= 0;
  }
}
function lenCore(a) {
  if (!Array.isArray(a))
    fail("TYPE_MISMATCH", `len: \u914D\u5217\u306E\u307F\uFF08got ${typeName(a)}\uFF09`);
  return BigInt(a.length);
}
function requireString(v, ctx) {
  if (typeof v !== "string")
    fail("TYPE_MISMATCH", `${ctx}: string expected, got ${typeName(v)}`);
  return v;
}
function requireArray(v, ctx) {
  if (!Array.isArray(v))
    fail("TYPE_MISMATCH", `${ctx}: array expected, got ${typeName(v)}`);
  return v;
}
function requireObject(v, ctx) {
  if (v === null || typeof v !== "object" || Array.isArray(v))
    fail("TYPE_MISMATCH", `${ctx}: object (map) expected, got ${typeName(v)}`);
  return v;
}
function codePointCore(s) {
  const cp = requireString(s, "codePoint").codePointAt(0);
  if (cp === void 0)
    fail("TYPE_MISMATCH", "codePoint: non-empty string expected");
  return BigInt(cp);
}
function strLenCore(s) {
  let n = 0n;
  for (const _ of requireString(s, "strLen"))
    n++;
  return n;
}
function intToStrCore(n) {
  if (typeof n !== "bigint")
    fail("TYPE_MISMATCH", `intToStr: int expected, got ${typeName(n)}`);
  return n.toString();
}
function floatToIntCore(op, f) {
  if (typeof f !== "number")
    fail("TYPE_MISMATCH", `${op}: float expected, got ${typeName(f)}`);
  checkFinite(f);
  const lo = Math.floor(f);
  const r = op === "round" && f - lo >= 0.5 ? lo + 1 : lo;
  if (r < -(2 ** 63) || r >= 2 ** 63)
    fail("INT_OVERFLOW", `${op}: ${f} is outside the i64 range`);
  return BigInt(r);
}
function floorCore(f) {
  return floatToIntCore("floor", f);
}
function roundCore(f) {
  return floatToIntCore("round", f);
}
function wireTypeCore(v) {
  if (v === null)
    return "null";
  if (typeof v === "boolean")
    return "boolean";
  if (typeof v === "bigint" || typeof v === "number")
    return "number";
  if (typeof v === "string")
    return "string";
  return Array.isArray(v) ? "array" : "object";
}
function wireOfCore(v) {
  return v;
}
function wireStrCore(v) {
  return typeof v === "string" ? v : null;
}
function wireBoolCore(v) {
  return typeof v === "boolean" ? v : null;
}
function wireIntCore(v) {
  if (typeof v === "bigint")
    return v;
  if (typeof v === "number" && Number.isInteger(v) && v >= -(2 ** 63) && v < 2 ** 63)
    return BigInt(v);
  return null;
}
function wireFloatCore(v) {
  if (typeof v === "number")
    return v;
  if (typeof v === "bigint")
    return Number(v);
  return null;
}
function wireArrCore(v) {
  return Array.isArray(v) ? v : null;
}
function charsCore(s) {
  return Array.from(requireString(s, "chars"));
}
function startsWithCore(s, p) {
  const a = Array.from(requireString(s, "startsWith"));
  const b = Array.from(requireString(p, "startsWith"));
  return b.length <= a.length && b.every((c, i) => a[i] === c);
}
function indexOfCore(s, sub2) {
  const a = Array.from(requireString(s, "indexOf"));
  const b = Array.from(requireString(sub2, "indexOf"));
  for (let i = 0; i + b.length <= a.length; i++)
    if (b.every((c, j) => a[i + j] === c))
      return BigInt(i);
  return -1n;
}
function strSliceCore(s, start, end) {
  const cps = Array.from(requireString(s, "strSlice"));
  if (typeof start !== "bigint")
    fail("TYPE_MISMATCH", `strSlice: int start expected, got ${typeName(start)}`);
  if (end !== null && typeof end !== "bigint")
    fail("TYPE_MISMATCH", `strSlice: int or null end expected, got ${typeName(end)}`);
  const len2 = BigInt(cps.length);
  const rel = (x) => x < 0n ? len2 + x < 0n ? 0n : len2 + x : x > len2 ? len2 : x;
  const from = rel(start);
  const to = end === null ? len2 : rel(end);
  return from >= to ? "" : cps.slice(Number(from), Number(to)).join("");
}
function reTestPattern(pattern) {
  if (typeof pattern !== "string")
    fail("INVALID_NODE", "reTest expects a string-literal pattern as its second arg");
  try {
    assertCanonicalRegex(pattern);
  } catch (e) {
    if (e instanceof RegexDialectError)
      fail("INVALID_NODE", `reTest: ${e.message}`);
    throw e;
  }
  return pattern;
}
function reTestCore(s, pattern) {
  return compiledCanonicalRegex(pattern).test(requireString(s, "reTest"));
}
function arrConcatCore(parts) {
  return parts.flatMap((p) => requireArray(p, "arrConcat"));
}
function flatCore(a) {
  return requireArray(a, "flat").flatMap((e) => requireArray(e, "flat element"));
}
function includesCore(a, v) {
  for (const e of requireArray(a, "includes"))
    if (valueEquals(e, v))
      return true;
  return false;
}
function joinCore(a, sep) {
  const items = requireArray(a, "join");
  const sp = requireString(sep, "join");
  return items.map((e) => requireString(e, "join element")).join(sp);
}
function keysCore(m) {
  return Object.keys(requireObject(m, "keys")).sort(cmpCodePoints);
}
function fromEntriesCore(ks, vs) {
  const keys2 = requireArray(ks, "fromEntries keys");
  const values = requireArray(vs, "fromEntries values");
  if (keys2.length !== values.length)
    fail("TYPE_MISMATCH", `fromEntries: ${keys2.length} key(s) for ${values.length} value(s) (the two arrays must have the same length)`);
  const out = {};
  for (let i = 0; i < keys2.length; i++) {
    const k = requireString(keys2[i], "fromEntries key");
    if (k === FORBIDDEN_OBJECT_KEY || k.startsWith("\0"))
      fail("FORBIDDEN_KEY", `fromEntries key ${JSON.stringify(k)} is forbidden (fail-closed)`);
    out[k] = values[i];
  }
  return out;
}
function sortStrCore(a) {
  return requireArray(a, "sortStr").map((e) => requireString(e, "sortStr element")).sort();
}
function atCore(c, k) {
  if (Array.isArray(c)) {
    if (typeof k !== "bigint")
      fail("TYPE_MISMATCH", `at: int index expected for an array, got ${typeName(k)}`);
    return k >= 0n && k < BigInt(c.length) ? c[Number(k)] : null;
  }
  const m = requireObject(c, "at");
  if (typeof k !== "string")
    fail("TYPE_MISMATCH", `at: string key expected for a map, got ${typeName(k)}`);
  return Object.hasOwn(m, k) ? m[k] : null;
}
function getCore(e, key, optional) {
  if (e === null) {
    if (optional)
      return null;
    fail("NULL_REF", `null intermediate at .${key}\uFF08?. \u3092\u4F7F\u3046\uFF09`);
  }
  if (!isPlainObject(e))
    fail("TYPE_MISMATCH", `cannot access .${key} on ${typeName(e)}`);
  return Object.hasOwn(e, key) ? e[key] : null;
}
function foldItems(over) {
  return over === null ? [] : requireArray(over, "fold over");
}
function foldCore(init, over, step) {
  const xs = foldItems(over);
  let acc = init;
  for (const e of xs)
    acc = step(acc, e);
  return acc;
}
function single(node) {
  if (!isPlainObject(node))
    return null;
  const keys2 = Object.keys(node);
  return keys2.length === 1 ? [keys2[0], node[keys2[0]]] : null;
}
function isFoldAccRef(node, acc) {
  const o = single(node);
  return o !== null && o[0] === "ref" && Array.isArray(o[1]) && o[1].length === 1 && o[1][0] === acc;
}
function foldStepAppendKind(step, acc, as) {
  if (acc === as)
    return null;
  const isAcc = (node) => isFoldAccRef(node, acc);
  const mentions = (node) => {
    if (node === null || typeof node !== "object")
      return false;
    if (Array.isArray(node))
      return node.some(mentions);
    const o = single(node);
    if (o !== null && (o[0] === "ref" || o[0] === "refOpt"))
      return Array.isArray(o[1]) && o[1][0] === acc;
    return Object.values(node).some(mentions);
  };
  const kind = (node) => {
    if (isAcc(node))
      return "id";
    const o = single(node);
    if (o === null)
      return null;
    const [op, arg] = o;
    if (op === "cond" && Array.isArray(arg) && arg.length === 3) {
      const t = kind(arg[1]);
      const e = kind(arg[2]);
      if (t === null || e === null)
        return null;
      return t === "append" || e === "append" ? "append" : "id";
    }
    if (op === "arrConcat" && Array.isArray(arg) && arg.length >= 2 && isAcc(arg[0]) && !arg.slice(1).some(mentions))
      return "append";
    return null;
  };
  return kind(step);
}
function foldAppendCore(init, over, step) {
  const xs = foldItems(over);
  const acc = Array.isArray(init) ? [...init] : init;
  for (const e of xs)
    step(acc, e);
  return acc;
}
function arrAppendCore(acc, parts) {
  const a = requireArray(acc, "arrConcat");
  const ps = parts.map((p) => requireArray(p, "arrConcat"));
  for (const p of ps)
    for (const x of p)
      a.push(x);
}
function requireBoolCore(v, ctx) {
  return requireBool(v, ctx);
}
function failIfCore(c, reason, rest) {
  if (requireBool(c, "failIf"))
    fail("DECLARED_FAILURE", reason);
  return rest();
}
function makeObjCore(entries) {
  const out = {};
  for (const [k, thunk] of entries) {
    if (k === FORBIDDEN_OBJECT_KEY)
      fail("FORBIDDEN_KEY", `obj key "${FORBIDDEN_OBJECT_KEY}" is forbidden (fail-closed)`);
    out[k] = thunk();
  }
  return out;
}
function intLitCore(s) {
  let v;
  try {
    v = BigInt(s);
  } catch {
    fail("INVALID_LITERAL", `invalid int literal: ${s}`);
  }
  return checkI64(v);
}
function floatLitCore(n) {
  return checkFinite(n);
}
function numberLitCore(n) {
  if (Number.isInteger(n)) {
    if (!Number.isSafeInteger(n))
      fail("INVALID_LITERAL", `integral number literal ${n} exceeds safe range; use {int:"..."}`);
    return BigInt(n);
  }
  return checkFinite(n);
}
function refCore(path, scope, optional) {
  if (path.length === 0)
    fail("INVALID_NODE", `${optional ? "refOpt" : "ref"} expects a non-empty string path`);
  const [head, ...rest] = path;
  if (!Object.prototype.hasOwnProperty.call(scope, head))
    fail("UNKNOWN_BINDING", `unknown binding: ${head}`);
  let cur = scope[head];
  for (const seg of rest) {
    if (cur === null) {
      if (optional)
        return null;
      fail("NULL_REF", `null intermediate at .${seg}\uFF08?. \u3092\u4F7F\u3046\uFF09`);
    }
    if (!isPlainObject(cur))
      fail("TYPE_MISMATCH", `cannot access .${seg} on ${typeName(cur)}`);
    if (!Object.prototype.hasOwnProperty.call(cur, seg))
      fail("MISSING_PROP", `missing property .${seg}`);
    cur = cur[seg];
  }
  return cur;
}
function evaluate(node, scope = {}) {
  if (node === null)
    return null;
  if (typeof node === "boolean" || typeof node === "string")
    return node;
  if (typeof node === "number") {
    if (Number.isInteger(node)) {
      if (!Number.isSafeInteger(node))
        fail("INVALID_LITERAL", `integral number literal ${node} exceeds safe range; use {int:"..."}`);
      return BigInt(node);
    }
    return checkFinite(node);
  }
  if (Array.isArray(node))
    fail("INVALID_NODE", "bare array is not an expression (use {arr:[...]})");
  if (!isPlainObject(node))
    fail("INVALID_NODE", `invalid node: ${String(node)}`);
  const keys2 = Object.keys(node);
  if (keys2.length !== 1)
    fail("INVALID_NODE", `operator node must have exactly one key, got [${keys2.join(", ")}]`);
  const op = keys2[0];
  const arg = node[op];
  switch (op) {
    // ── リテラルラッパ ──
    case "int": {
      if (typeof arg !== "string")
        fail("INVALID_NODE", "{int: ...} expects a string");
      return intLitCore(arg);
    }
    case "float": {
      if (typeof arg !== "number")
        fail("INVALID_NODE", "{float: ...} expects a number");
      return floatLitCore(arg);
    }
    // ── 参照 ──
    case "ref":
    case "refOpt": {
      const path = argArray(op, arg);
      if (path.length === 0 || !path.every((p) => typeof p === "string"))
        fail("INVALID_NODE", `${op} expects a non-empty string path`);
      return refCore(path, scope, op === "refOpt");
    }
    // ── 構築 ──
    case "obj": {
      if (!isPlainObject(arg))
        fail("INVALID_NODE", "{obj: ...} expects an object");
      const a = arg;
      return makeObjCore(Object.keys(a).map((k) => [k, () => evaluate(a[k], scope)]));
    }
    case "arr":
      return argArray(op, arg).map((e) => evaluate(e, scope));
    // ── 数値（モノモーフィック・checked）──
    case "add":
    case "sub":
    case "mul": {
      const [a, b] = evalBinary(op, arg, scope);
      return arithCore(op, a, b);
    }
    case "neg":
      return negCore(evaluate(argUnary(op, arg), scope));
    case "div": {
      const [a, b] = evalBinary(op, arg, scope);
      return divCore(a, b);
    }
    case "mod": {
      const [a, b] = evalBinary(op, arg, scope);
      return modCore(a, b);
    }
    // ── 文字列 ──
    case "concat": {
      const rawParts = argArray(op, arg);
      if (rawParts.length < 2)
        fail("INVALID_NODE", `concat expects >= 2 args, got ${rawParts.length}`);
      const parts = rawParts.map((e) => evaluate(e, scope));
      return concatCore(parts);
    }
    // ── 比較 ──
    case "eq":
    case "ne": {
      const [a, b] = evalBinary(op, arg, scope);
      return eqNeCore(op, a, b);
    }
    case "lt":
    case "le":
    case "gt":
    case "ge": {
      const [a, b] = evalBinary(op, arg, scope);
      return compareCore(op, a, b);
    }
    // ── bool / null（短絡評価）──
    case "and":
    case "or": {
      const [ea, eb] = rawBinary(op, arg);
      const a = requireBool(evaluate(ea, scope), op);
      if (op === "and" && !a)
        return false;
      if (op === "or" && a)
        return true;
      return requireBool(evaluate(eb, scope), op);
    }
    case "not":
      return !requireBool(evaluate(argUnary(op, arg), scope), "not");
    case "coalesce": {
      const [ea, eb] = rawBinary(op, arg);
      const a = evaluate(ea, scope);
      return a === null ? evaluate(eb, scope) : a;
    }
    case "cond": {
      if (!Array.isArray(arg) || arg.length !== 3)
        fail("INVALID_NODE", "cond expects [c, t, e]");
      const c = requireBool(evaluate(arg[0], scope), "cond");
      return evaluate(c ? arg[1] : arg[2], scope);
    }
    case "failIf": {
      if (!Array.isArray(arg) || arg.length !== 3 || typeof arg[1] !== "string")
        fail("INVALID_NODE", "failIf expects [c, <string-literal reason>, rest]");
      return failIfCore(evaluate(arg[0], scope), arg[1], () => evaluate(arg[2], scope));
    }
    // ── その他 ──
    case "len":
      return lenCore(evaluate(argUnary(op, arg), scope));
    // ── 文字列・配列・Record（expression-ir.md §3.2。被演算子は左から右に評価し、構造の検査は評価に先立つ）──
    case "codePoint":
      return codePointCore(evaluate(argUnary(op, arg), scope));
    case "strLen":
      return strLenCore(evaluate(argUnary(op, arg), scope));
    case "intToStr":
      return intToStrCore(evaluate(argUnary(op, arg), scope));
    case "floor":
      return floorCore(evaluate(argUnary(op, arg), scope));
    case "round":
      return roundCore(evaluate(argUnary(op, arg), scope));
    case "chars":
      return charsCore(evaluate(argUnary(op, arg), scope));
    case "wireType":
      return wireTypeCore(evaluate(argUnary(op, arg), scope));
    case "wireStr":
      return wireStrCore(evaluate(argUnary(op, arg), scope));
    case "wireBool":
      return wireBoolCore(evaluate(argUnary(op, arg), scope));
    case "wireInt":
      return wireIntCore(evaluate(argUnary(op, arg), scope));
    case "wireFloat":
      return wireFloatCore(evaluate(argUnary(op, arg), scope));
    case "wireArr":
      return wireArrCore(evaluate(argUnary(op, arg), scope));
    case "wireOf":
      return wireOfCore(evaluate(argUnary(op, arg), scope));
    case "startsWith": {
      const [a, b] = evalBinary(op, arg, scope);
      return startsWithCore(a, b);
    }
    case "indexOf": {
      const [a, b] = evalBinary(op, arg, scope);
      return indexOfCore(a, b);
    }
    case "strSlice": {
      const a = argArray(op, arg);
      if (a.length !== 3)
        fail("INVALID_NODE", "strSlice expects 3 args");
      return strSliceCore(evaluate(a[0], scope), evaluate(a[1], scope), evaluate(a[2], scope));
    }
    case "reTest": {
      const [es, pattern] = rawBinary(op, arg);
      const p = reTestPattern(pattern);
      return reTestCore(evaluate(es, scope), p);
    }
    case "arrConcat": {
      const raw = argArray(op, arg);
      if (raw.length < 2)
        fail("INVALID_NODE", `arrConcat expects >= 2 args, got ${raw.length}`);
      return arrConcatCore(raw.map((e) => evaluate(e, scope)));
    }
    case "flat":
      return flatCore(evaluate(argUnary(op, arg), scope));
    case "includes": {
      const [a, b] = evalBinary(op, arg, scope);
      return includesCore(a, b);
    }
    case "join": {
      const [a, b] = evalBinary(op, arg, scope);
      return joinCore(a, b);
    }
    case "keys":
      return keysCore(evaluate(argUnary(op, arg), scope));
    case "fromEntries": {
      const [a, b] = evalBinary(op, arg, scope);
      return fromEntriesCore(a, b);
    }
    case "sortStr":
      return sortStrCore(evaluate(argUnary(op, arg), scope));
    case "at": {
      const [a, b] = evalBinary(op, arg, scope);
      return atCore(a, b);
    }
    case "get":
    case "getOpt": {
      const [ee, key] = rawBinary(op, arg);
      if (typeof key !== "string")
        fail("INVALID_NODE", `${op} expects a string-literal field name as its second arg`);
      return getCore(evaluate(ee, scope), key, op === "getOpt");
    }
    case "fold": {
      const f = foldArgs(arg);
      const init = evaluate(f.init, scope);
      const over = evaluate(f.over, scope);
      if (foldStepAppendKind(f.step, f.acc, f.as) === "append")
        return foldAppendCore(init, over, (acc, e) => evalAppendStep(f.step, f.acc, { ...scope, [f.acc]: acc, [f.as]: e }));
      return foldCore(init, over, (acc, e) => evaluate(f.step, { ...scope, [f.acc]: acc, [f.as]: e }));
    }
    case "let": {
      const l = letArgs(arg);
      const v = evaluate(l.value, scope);
      return evaluate(l.in, { ...scope, [l.as]: v });
    }
    default:
      fail("UNKNOWN_OP", `unknown operator: ${op}\uFF08fail-closed\uFF09`);
  }
}
function evalAppendStep(node, acc, scope) {
  const [op, arg] = Object.entries(node)[0];
  if (op === "ref")
    return;
  if (op === "cond") {
    const [c, t, e] = arg;
    evalAppendStep(requireBool(evaluate(c, scope), "cond") ? t : e, acc, scope);
    return;
  }
  arrAppendCore(scope[acc], arg.slice(1).map((x) => evaluate(x, scope)));
}
var FOLD_KEYS = ["over", "init", "acc", "as", "step", "type"];
function foldArgs(arg) {
  if (!isPlainObject(arg))
    fail("INVALID_NODE", "{fold: ...} expects an object");
  const keys2 = Object.keys(arg);
  if (keys2.length !== FOLD_KEYS.length || !FOLD_KEYS.every((k) => Object.hasOwn(arg, k)))
    fail("INVALID_NODE", `fold expects exactly the keys [${FOLD_KEYS.join(", ")}], got [${keys2.join(", ")}]`);
  if (typeof arg.acc !== "string" || typeof arg.as !== "string")
    fail("INVALID_NODE", "fold: acc and as must be binding-name strings");
  return { over: arg.over, init: arg.init, acc: arg.acc, as: arg.as, step: arg.step };
}
var LET_KEYS = ["as", "value", "type", "in"];
function letArgs(arg) {
  if (!isPlainObject(arg))
    fail("INVALID_NODE", "{let: ...} expects an object");
  const keys2 = Object.keys(arg);
  if (keys2.length !== LET_KEYS.length || !LET_KEYS.every((k) => Object.hasOwn(arg, k)))
    fail("INVALID_NODE", `let expects exactly the keys [${LET_KEYS.join(", ")}], got [${keys2.join(", ")}]`);
  if (typeof arg.as !== "string")
    fail("INVALID_NODE", "let: as must be a binding-name string");
  return { as: arg.as, value: arg.value, in: arg.in };
}
function argArray(op, arg) {
  if (!Array.isArray(arg))
    fail("INVALID_NODE", `${op} expects an args array`);
  return arg;
}
function argUnary(op, arg) {
  const a = argArray(op, arg);
  if (a.length !== 1)
    fail("INVALID_NODE", `${op} expects 1 arg`);
  return a[0];
}
function rawBinary(op, arg) {
  const a = argArray(op, arg);
  if (a.length !== 2)
    fail("INVALID_NODE", `${op} expects 2 args`);
  return [a[0], a[1]];
}
function evalBinary(op, arg, scope) {
  const [ea, eb] = rawBinary(op, arg);
  return [evaluate(ea, scope), evaluate(eb, scope)];
}
function valueEquals(a, b) {
  if (a === null || b === null)
    return a === null && b === null;
  const ta = typeName(a);
  const tb = typeName(b);
  if (ta !== tb)
    fail("TYPE_MISMATCH", `eq/ne: \u540C\u4E00\u578B\u306E\u307F\uFF08got ${ta}\xD7${tb}\uFF09`);
  if (ta === "arr" || ta === "object")
    fail("TYPE_MISMATCH", "eq/ne: obj/arr \u306E\u7B49\u4FA1\u306F v1 \u3067\u672A\u5B9A\u7FA9");
  return a === b;
}
function encodeValue(v) {
  if (v === null || typeof v === "boolean" || typeof v === "string")
    return v;
  if (typeof v === "bigint")
    return v >= BigInt(Number.MIN_SAFE_INTEGER) && v <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(v) : { int: v.toString() };
  if (typeof v === "number")
    return Number.isInteger(v) ? { float: v } : v;
  if (Array.isArray(v))
    return v.map(encodeValue);
  return Object.fromEntries(
    // キーソートは code-point 順が規範（canonical-serialization.md §2/§6）。JS 既定の
    // .sort()（UTF-16 code unit 順）は astral-plane キーで食い違うため cmpCodePoints を使う。
    Object.keys(v).sort(cmpCodePoints).map((k) => [k, encodeValue(v[k])])
  );
}

// node_modules/behavior-contracts/dist/canonical.js
var CanonicalFailure = class extends Error {
  code;
  constructor(code, message) {
    super(message);
    this.code = code;
    this.name = "CanonicalFailure";
  }
};
function fail2(code, message) {
  throw new CanonicalFailure(code, message);
}
function pyFloatRepr(n) {
  if (Number.isNaN(n) || !Number.isFinite(n))
    fail2("NAN_OR_INF", `non-finite float cannot be serialized: ${n}`);
  if (n === 0)
    return Object.is(n, -0) ? "-0.0" : "0.0";
  const neg2 = n < 0;
  const abs = Math.abs(n);
  const { digits, decpt } = shortestDigits(abs);
  const body = decpt <= -4 || decpt > 16 ? formatScientific(digits, decpt) : formatFixed(digits, decpt);
  return neg2 ? "-" + body : body;
}
function shortestDigits(abs) {
  const s = abs.toString();
  let mantissa;
  let exp;
  const eIdx = s.indexOf("e");
  if (eIdx >= 0) {
    mantissa = s.slice(0, eIdx);
    exp = parseInt(s.slice(eIdx + 1), 10);
  } else {
    mantissa = s;
    exp = 0;
  }
  const dot = mantissa.indexOf(".");
  let intPart;
  let fracPart;
  if (dot >= 0) {
    intPart = mantissa.slice(0, dot);
    fracPart = mantissa.slice(dot + 1);
  } else {
    intPart = mantissa;
    fracPart = "";
  }
  let allDigits = intPart + fracPart;
  let decpt = intPart.length + exp;
  let lead = 0;
  while (lead < allDigits.length - 1 && allDigits[lead] === "0")
    lead++;
  if (lead > 0) {
    allDigits = allDigits.slice(lead);
    decpt -= lead;
  }
  allDigits = allDigits.replace(/0+$/, "");
  if (allDigits === "") {
    return { digits: "0", decpt: 1 };
  }
  return { digits: allDigits, decpt };
}
function formatFixed(digits, decpt) {
  if (decpt <= 0) {
    return "0." + "0".repeat(-decpt) + digits;
  }
  if (decpt >= digits.length) {
    return digits + "0".repeat(decpt - digits.length) + ".0";
  }
  return digits.slice(0, decpt) + "." + digits.slice(decpt);
}
function formatScientific(digits, decpt) {
  const first = digits[0];
  const rest = digits.slice(1);
  const mant = rest.length > 0 ? `${first}.${rest}` : first;
  const e = decpt - 1;
  const sign = e < 0 ? "-" : "+";
  const mag = Math.abs(e).toString().padStart(2, "0");
  return `${mant}e${sign}${mag}`;
}
function canonicalValue(v) {
  if (isPlainObject2(v)) {
    guardKeys(Object.keys(v));
    const keys2 = Object.keys(v).sort(cmpCodePoints);
    const parts = keys2.map((k) => `${jsonString(k)}:${encodeNested(v[k])}`);
    return `{${parts.join(",")}}`;
  }
  return encodeNested(v);
}
function canonicalJson(v) {
  if (isPlainObject2(v)) {
    guardKeys(Object.keys(v));
    const keys2 = Object.keys(v).sort(cmpCodePoints);
    const parts = keys2.map((k) => `${jsonString(k)}:${canonicalJson(v[k])}`);
    return `{${parts.join(",")}}`;
  }
  if (Array.isArray(v))
    return `[${v.map(canonicalJson).join(",")}]`;
  return scalarJson(v);
}
function encodeNested(v) {
  if (isPlainObject2(v)) {
    guardKeys(Object.keys(v));
    const parts = Object.keys(v).map((k) => `${jsonString(k)}:${encodeNested(v[k])}`);
    return `{${parts.join(",")}}`;
  }
  if (Array.isArray(v))
    return `[${v.map(encodeNested).join(",")}]`;
  return scalarJson(v);
}
function scalarJson(v) {
  if (v === null)
    return "null";
  if (typeof v === "boolean")
    return v ? "true" : "false";
  if (typeof v === "string")
    return jsonString(v);
  if (typeof v === "bigint")
    return v.toString();
  if (typeof v === "number")
    return pyFloatRepr(v);
  fail2("INVALID_VALUE", `cannot serialize value of unknown type`);
}
function jsonString(s) {
  return JSON.stringify(s);
}
function isPlainObject2(v) {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}
function guardKeys(keys2) {
  const k = keys2.find((key) => key === FORBIDDEN_OBJECT_KEY || key.startsWith("\0"));
  if (k !== void 0)
    fail2("FORBIDDEN_KEY", `object key ${JSON.stringify(k)} is forbidden (fail-closed)`);
}

// node_modules/behavior-contracts/dist/template.js
var TemplateFailure = class extends Error {
  code;
  constructor(code, message) {
    super(message);
    this.code = code;
    this.name = "TemplateFailure";
  }
};
function fail3(code, message) {
  throw new TemplateFailure(code, message);
}
var PLACEHOLDER = /\{([^{}]+)\}/g;
function renderTemplate(template, params) {
  return template.replace(PLACEHOLDER, (_match, name) => {
    if (name.startsWith("result.") || name.startsWith("item.")) {
      fail3("RESULT_SCOPE_IN_CORE", `template references '{${name}}' which is resolved by a different layer (runPlan/Map), not core renderTemplate`);
    }
    if (!Object.prototype.hasOwnProperty.call(params, name) || params[name] === null) {
      fail3("UNBOUND_PARAM", `template '${template}' references unbound parameter '${name}'`);
    }
    return stringify(params[name]);
  });
}
function stringify(v) {
  if (typeof v === "string")
    return v;
  if (typeof v === "boolean")
    return v ? "True" : "False";
  if (typeof v === "bigint")
    return v.toString();
  if (typeof v === "number")
    return pyFloatRepr(v);
  fail3("INVALID_STRINGIFY", `cannot stringify ${v === null ? "null" : Array.isArray(v) ? "arr" : "obj"} into a template`);
}
function resolvePartial(template, params) {
  return template.replace(PLACEHOLDER, (match, name) => {
    if (name.startsWith("result.") || name.startsWith("item."))
      return match;
    if (!Object.prototype.hasOwnProperty.call(params, name) || params[name] === null)
      return match;
    return stringify(params[name]);
  });
}

// node_modules/behavior-contracts/dist/plan.js
var POLICY_KINDS = ["fail", "retry", "continue"];
var ELEMENT_POLICY_KINDS = ["error", "skip"];
var ERROR_KINDS = ["typeMismatch", "missingField", "overflow"];
var RELATION_KINDS = ["connection"];
var PlanFailure = class extends Error {
  code;
  /** leaf 由来の構造化ペイロード（scp-error.md「The Error Value」）。運搬のみ・合成しない。 */
  detail;
  constructor(code, message, detail) {
    super(message);
    this.code = code;
    if (detail !== void 0)
      this.detail = detail;
    this.name = "PlanFailure";
  }
};
function fail4(code, message, detail) {
  throw new PlanFailure(code, message, detail);
}
function unproducedValue(kind) {
  return kind === "connection" ? { items: [], cursor: null } : null;
}
function runPlan(plan, ops, exec, onSkip) {
  const states = new Array(ops.length);
  const executedIdx = [];
  const skippedIdx = [];
  const skip = makeSkip(ops, skippedIdx, onSkip);
  const stages = plan ? plan.groups : ops.map((_, i) => [i]);
  const concurrency = plan ? plan.concurrency : 1;
  validateCoverage(stages, ops.length);
  for (const stage of stages) {
    const ordered = [...stage].sort((a, b) => a - b);
    void concurrency;
    for (const i of ordered) {
      states[i] = runOp(i, ops[i], states, exec, executedIdx, skip);
    }
  }
  return {
    states,
    executed: executedIdx.sort((a, b) => a - b).map((i) => ops[i].id),
    skipped: skippedIdx.sort((a, b) => a - b).map((i) => ops[i].id)
  };
}
async function runPlanAsync(plan, ops, exec, onSkip) {
  const states = new Array(ops.length);
  const executedIdx = [];
  const skippedIdx = [];
  const skip = makeSkip(ops, skippedIdx, onSkip);
  const stages = plan ? plan.groups : ops.map((_, i) => [i]);
  const concurrency = plan ? plan.concurrency : 1;
  validateCoverage(stages, ops.length);
  for (const stage of stages) {
    const ordered = [...stage].sort((a, b) => a - b);
    const inStage = new Set(ordered);
    const hasIntraDeps = ordered.some((i) => ops[i].parent !== null && inStage.has(ops[i].parent));
    if (concurrency <= 1 || ordered.length <= 1 || hasIntraDeps) {
      for (const i of ordered) {
        const pre2 = preflightOp(i, ops[i], states);
        if (pre2.kind === "invalid-policy")
          fail4("UNKNOWN_POLICY", pre2.message);
        if (pre2.kind === "skip") {
          states[i] = skip(i);
          continue;
        }
        const outcome = await exec(ops[i], pre2.bound);
        states[i] = interpretOutcome(i, ops[i], pre2.policy, outcome, executedIdx, skip);
      }
      continue;
    }
    const pre = ordered.map((i) => preflightOp(i, ops[i], states));
    const sem = makeSemaphore(Math.max(1, concurrency));
    const inflight = new Array(ordered.length);
    for (let k = 0; k < ordered.length; k++) {
      const p = pre[k];
      if (p.kind !== "exec")
        continue;
      const i = ordered[k];
      inflight[k] = (async () => {
        await sem.acquire();
        try {
          return { outcome: await exec(ops[i], p.bound) };
        } catch (e) {
          return { thrown: e };
        } finally {
          sem.release();
        }
      })();
    }
    for (let k = 0; k < ordered.length; k++) {
      const i = ordered[k];
      const p = pre[k];
      if (p.kind === "invalid-policy")
        fail4("UNKNOWN_POLICY", p.message);
      if (p.kind === "skip") {
        states[i] = skip(i);
        continue;
      }
      const settled = await inflight[k];
      if ("thrown" in settled)
        throw settled.thrown;
      states[i] = interpretOutcome(i, ops[i], p.policy, settled.outcome, executedIdx, skip);
    }
  }
  return {
    states,
    executed: executedIdx.sort((a, b) => a - b).map((i) => ops[i].id),
    skipped: skippedIdx.sort((a, b) => a - b).map((i) => ops[i].id)
  };
}
function makeSemaphore(limit) {
  let available = limit;
  const waiters = [];
  return {
    acquire: () => new Promise((resolve) => {
      if (available > 0) {
        available--;
        resolve();
      } else {
        waiters.push(() => resolve());
      }
    }),
    release: () => {
      const next = waiters.shift();
      if (next)
        next();
      else
        available++;
    }
  };
}
function preflightOp(i, op, states) {
  const policy = op.policy ?? "fail";
  if (policy !== "fail" && policy !== "retry" && policy !== "continue")
    return { kind: "invalid-policy", message: `unknown policy kind: ${policy}` };
  let boundValue = void 0;
  if (op.parent !== null) {
    const parent = states[op.parent];
    if (!parent || parent.status !== "ok")
      return { kind: "skip" };
    if (op.bindField !== void 0) {
      const pv = parent.value;
      const bound = pv !== null && typeof pv === "object" && !Array.isArray(pv) ? pv[op.bindField] : void 0;
      if (bound === void 0 || bound === null)
        return { kind: "skip" };
      boundValue = bound;
    }
  }
  return { kind: "exec", policy, bound: boundValue };
}
function interpretOutcome(i, op, policy, outcome, executedIdx, skip) {
  executedIdx.push(i);
  if ("ok" in outcome)
    return { status: "ok", value: outcome.ok };
  if (policy === "fail") {
    fail4("OP_FAILED", `operation '${op.id}' failed under 'fail' policy: ${outcome.error}`, outcome.detail);
  }
  if (policy === "retry") {
    fail4("OP_FAILED", `operation '${op.id}' failed under 'retry' policy (exhausted): ${outcome.error}`, outcome.detail);
  }
  executedIdx.pop();
  return skip(i);
}
function makeSkip(ops, skippedIdx, onSkip) {
  return (i) => {
    skippedIdx.push(i);
    onSkip?.(ops[i]);
    return { status: "skipped" };
  };
}
function runOp(i, op, states, exec, executedIdx, skip) {
  const pre = preflightOp(i, op, states);
  if (pre.kind === "invalid-policy")
    fail4("UNKNOWN_POLICY", pre.message);
  if (pre.kind === "skip")
    return skip(i);
  const outcome = exec(op, pre.bound);
  return interpretOutcome(i, op, pre.policy, outcome, executedIdx, skip);
}
function validateCoverage(stages, n) {
  const seen = /* @__PURE__ */ new Set();
  for (const stage of stages) {
    for (const i of stage) {
      if (i < 0 || i >= n)
        fail4("INVALID_PLAN", `stage index ${i} out of range [0,${n})`);
      if (seen.has(i))
        fail4("INVALID_PLAN", `operation ${i} appears in more than one stage`);
      seen.add(i);
    }
  }
  if (seen.size !== n)
    fail4("INVALID_PLAN", `plan does not cover all ${n} operations (covered ${seen.size})`);
}
function finalTree(states, ops) {
  const tree = {};
  states.forEach((s, i) => {
    if (s.status === "ok")
      tree[ops[i].id] = s.value;
    else if (s.status === "skipped")
      tree[ops[i].id] = unproducedValue(ops[i].relationKind);
  });
  return tree;
}

// node_modules/behavior-contracts/dist/envelope.js
var EnvelopeFailure = class extends Error {
  code;
  constructor(code, message) {
    super(message);
    this.code = code;
    this.name = "EnvelopeFailure";
  }
};
function fail5(code, message) {
  throw new EnvelopeFailure(code, message);
}
function parseVersion(version, label) {
  const parts = version.split(".");
  if (parts.length !== 2)
    fail5("MALFORMED_VERSION", `${label}: version '${version}' must be '<major>.<minor>'`);
  const [majS, minS] = parts;
  if (!/^\d+$/.test(majS) || !/^\d+$/.test(minS))
    fail5("MALFORMED_VERSION", `${label}: version '${version}' must be two integers '<major>.<minor>'`);
  return { major: Number(majS), minor: Number(minS) };
}
function validateEnvelope(envelope, supported, opts = {}) {
  const field = opts.field ?? "specVersion";
  const label = opts.label ?? "envelope";
  if (typeof envelope !== "object" || envelope === null)
    fail5("MISSING_VERSION", `${label}: not an object`);
  const raw = envelope[field];
  if (typeof raw !== "string")
    fail5("MISSING_VERSION", `${label}: missing string '${field}'`);
  const got = parseVersion(raw, label);
  const want = parseVersion(supported, "supported");
  if (got.major !== want.major)
    fail5("UNSUPPORTED_MAJOR", `${label}: version ${raw} has major ${got.major} but runtime supports major ${want.major}`);
  if (got.minor > want.minor)
    fail5("UNSUPPORTED_MINOR", `${label}: version ${raw} has minor ${got.minor} > supported minor ${want.minor}`);
}

// node_modules/behavior-contracts/dist/generator/fingerprint.js
var FingerprintFailure = class extends Error {
  code;
  constructor(code, message) {
    super(message);
    this.code = code;
    this.name = "FingerprintFailure";
  }
};
function toValueDomain(doc, path) {
  if (doc === null || typeof doc === "boolean" || typeof doc === "string")
    return doc;
  if (typeof doc === "number") {
    if (Number.isInteger(doc) && !Object.is(doc, -0)) {
      if (Math.abs(doc) >= 2 ** 53)
        throw new FingerprintFailure("UNSAFE_NUMBER", `integral number ${doc} at ${path} exceeds float64-exact range; portable IR must use {int:"..."} (fail-closed)`);
      return BigInt(doc);
    }
    return doc;
  }
  if (Array.isArray(doc))
    return doc.map((v, i) => toValueDomain(v, `${path}[${i}]`));
  if (typeof doc === "object") {
    const out = {};
    for (const [k, v] of Object.entries(doc))
      out[k] = toValueDomain(v, `${path}.${k}`);
    return out;
  }
  throw new FingerprintFailure("INVALID_VALUE", `value of type ${typeof doc} at ${path} cannot appear in a portable IR document (fail-closed)`);
}
function utf8Bytes(s) {
  const out = [];
  for (const ch of s) {
    const cp = ch.codePointAt(0);
    if (cp <= 127)
      out.push(cp);
    else if (cp <= 2047)
      out.push(192 | cp >> 6, 128 | cp & 63);
    else if (cp <= 65535)
      out.push(224 | cp >> 12, 128 | cp >> 6 & 63, 128 | cp & 63);
    else
      out.push(240 | cp >> 18, 128 | cp >> 12 & 63, 128 | cp >> 6 & 63, 128 | cp & 63);
  }
  return out;
}
function fnv1a64(bytes) {
  let h = 0xcbf29ce484222325n;
  const prime = 0x100000001b3n;
  const mask = 0xffffffffffffffffn;
  for (const b of bytes) {
    h ^= BigInt(b);
    h = h * prime & mask;
  }
  return h.toString(16).padStart(16, "0");
}
function fingerprintComponentGraph(doc) {
  const s = canonicalJson(toValueDomain(doc, "$"));
  return "fnv1a64:" + fnv1a64(utf8Bytes(s));
}

// node_modules/behavior-contracts/dist/provenance.js
var COMPILED2 = /* @__PURE__ */ Symbol("behavior-contracts/COMPILED");
var DECLARATION = /* @__PURE__ */ Symbol("behavior-contracts/DECLARATION");
var ProvenanceError = class extends Error {
  code;
  constructor(message) {
    super(message);
    this.code = "NON_COMPILED_IR";
    this.name = "ProvenanceError";
  }
};
function mintCompiled(ir, declaration) {
  if (ir[COMPILED2] !== COMPILED2)
    Object.defineProperty(ir, COMPILED2, {
      value: COMPILED2,
      enumerable: false,
      writable: false,
      configurable: false
    });
  if (declaration !== void 0)
    Object.defineProperty(ir, DECLARATION, {
      value: declaration,
      enumerable: false,
      writable: false,
      configurable: true
    });
  return ir;
}
function assertCompiled(ir) {
  if (ir === null || typeof ir !== "object" || ir[COMPILED2] !== COMPILED2)
    throw new ProvenanceError("IR was not produced by the compile seam (compileBehaviorsFromSource / `bc generate --from`, or a fingerprint-gated loader): missing/invalid provenance token \u2014 hand-built, un-tokened, or tampered IR is rejected (NON_COMPILED_IR, fail-closed). Author behavior via `@behavior` static methods and compile from source, or load serialized IR through loadCompiledIR().");
}
function loadCompiledIR(doc, expectedFingerprint) {
  if (typeof expectedFingerprint !== "string" || expectedFingerprint.length === 0)
    throw new ProvenanceError("loadCompiledIR: the expected fingerprint is required \u2014 pass the fingerprint the generated module baked in (its exported `IR_FINGERPRINT` constant, emitted next to the IR document). Without it the loader would mint a provenance token for any hand-built object, which is exactly what NON_COMPILED_IR exists to prevent (fail-closed).");
  assertIrDocShape(doc, "loadCompiledIR");
  const actual = fingerprintComponentGraph(doc);
  if (actual !== expectedFingerprint)
    throw new ProvenanceError(`loadCompiledIR: fingerprint mismatch (expected ${expectedFingerprint}, recomputed ${actual}) \u2014 serialized IR is stale or tampered (NON_COMPILED_IR, fail-closed)`);
  return mintCompiled(doc);
}
function assertIrDocShape(doc, where) {
  if (doc === null || typeof doc !== "object" || Array.isArray(doc))
    throw new ProvenanceError(`${where}: input must be a portable component-graph IR document (fail-closed)`);
  if (doc.irVersion !== 2 && doc.irVersion !== 3)
    throw new ProvenanceError(`${where}: irVersion must be 2 or 3 (v3 adds optional nominal type names), got ${JSON.stringify(doc.irVersion)} (fail-closed)`);
}
function fingerprintComponentGraph2(ir) {
  assertCompiled(ir);
  return fingerprintComponentGraph(ir);
}

// node_modules/behavior-contracts/dist/behavior.js
function portableTypeNotation(t) {
  if (typeof t === "string")
    return t;
  if ("opt" in t)
    return `opt(${portableTypeNotation(t.opt)})`;
  if ("arr" in t)
    return `arr(${portableTypeNotation(t.arr)})`;
  if ("map" in t)
    return `map(${portableTypeNotation(t.map)})`;
  const parts = Object.entries(t.obj).map(([k, v]) => `${k}:${portableTypeNotation(v)}`);
  return `obj{${parts.join(",")}}${t.rest !== void 0 ? `&map(${portableTypeNotation(t.rest)})` : ""}`;
}
function nodeWirePassthrough(n) {
  return n !== null && typeof n === "object" && n.wirePassthrough === true;
}
function mapTransformExpr(m) {
  return m.component === void 0 ? m.transform : void 0;
}
function nodeConstructsValue(n) {
  return "expr" in n || "cond" in n || "map" in n && mapTransformExpr(n.map) !== void 0;
}
function nodeStoresOpaqueAsIs(n) {
  return portableTypeHasValue(n.outType) && (nodeWirePassthrough(n) || nodeConstructsValue(n));
}
function wirePassthroughOutTypeOk(outType) {
  return portableTypeHasValue(outType);
}
function portableTypeHasValue(t) {
  if (t === void 0)
    return false;
  if (typeof t === "string")
    return t === "value";
  if ("opt" in t)
    return portableTypeHasValue(t.opt);
  if ("arr" in t)
    return portableTypeHasValue(t.arr);
  if ("map" in t)
    return portableTypeHasValue(t.map);
  return Object.values(t.obj).some(portableTypeHasValue) || t.rest !== void 0 && portableTypeHasValue(t.rest);
}
var BehaviorFailure = class extends Error {
  code;
  /** 構造化された回復可能ペイロード（scp-error.md「The Error Value」）。 */
  detail;
  constructor(code, message, detail) {
    super(message);
    this.code = code;
    if (detail !== void 0)
      this.detail = detail;
    this.name = "BehaviorFailure";
  }
};
function bfail(code, message, detail) {
  throw new BehaviorFailure(code, message, detail);
}
function nodeKind(n) {
  if ("fanout" in n)
    return "fanout";
  if ("map" in n)
    return "map";
  if ("cond" in n)
    return "cond";
  if ("expr" in n)
    return "expr";
  if ("component" in n)
    return "componentRef";
  bfail("UNKNOWN_NODE_KIND", `body node '${n.id ?? "?"}' is not componentRef/map/cond/fanout/expr`);
}
function nodeParent(n) {
  if ("fanout" in n)
    return n.fanout.parent;
  if ("map" in n)
    return n.map.parent;
  if ("cond" in n)
    return n.cond.parent;
  return n.parent;
}
function nodeBindField(n) {
  if ("map" in n || "cond" in n || "fanout" in n || "expr" in n)
    return void 0;
  return n.bindField;
}
function nodePolicy(n) {
  if ("fanout" in n)
    return n.fanout.policy;
  if ("map" in n)
    return n.map.policy;
  if ("cond" in n || "expr" in n)
    return void 0;
  return n.policy;
}
function nodeRelationKind(n) {
  if ("fanout" in n)
    return n.fanout.relationKind;
  if ("map" in n)
    return n.map.relationKind;
  if ("cond" in n || "expr" in n)
    return void 0;
  return n.relationKind;
}
var PORT_SCHEMA_TYPES = /* @__PURE__ */ new Set([
  "string",
  "literal",
  "int",
  "float",
  "number",
  "bool",
  "null",
  "value",
  "array",
  "arr",
  "list",
  "map",
  "object",
  "unknown"
]);
var PORT_SCHEMA_ELEM_TYPES = /* @__PURE__ */ new Set([
  "array",
  "arr",
  "list",
  "map",
  "object"
]);
function portableTypeOfInputPort(schema) {
  const base = (() => {
    switch (schema.type) {
      case "string":
      case "literal":
        return "string";
      case "int":
        return "int";
      case "float":
      case "number":
        return "float";
      case "bool":
      case "null":
        return schema.type;
      case "value":
        return "value";
      case "array":
      case "arr":
      case "list":
        return schema.elemType !== void 0 ? { arr: schema.elemType } : void 0;
      case "map":
        return schema.elemType !== void 0 ? { map: schema.elemType } : void 0;
      case "object":
        return schema.elemType;
      default:
        return void 0;
    }
  })();
  if (base === void 0)
    return void 0;
  return schema.required === false ? { opt: base } : base;
}
function descend(t, field) {
  if (typeof t === "string")
    return void 0;
  if ("obj" in t)
    return Object.hasOwn(t.obj, field) ? t.obj[field] : void 0;
  if ("opt" in t) {
    const inner = descend(t.opt, field);
    return inner === void 0 || typeof inner === "object" && "opt" in inner ? inner : { opt: inner };
  }
  return void 0;
}
function nodeResultType(n) {
  const ot = n.outType;
  if (ot === void 0)
    return void 0;
  return "map" in n ? { arr: ot } : ot;
}
function bareRefPath(over) {
  if (over === null || typeof over !== "object" || Array.isArray(over))
    return void 0;
  const keys2 = Object.keys(over);
  if (keys2.length !== 1)
    return void 0;
  const k = keys2[0];
  if (k !== "ref" && k !== "refOpt")
    return void 0;
  const p = over[k];
  if (!Array.isArray(p) || p.length === 0 || !p.every((s) => typeof s === "string"))
    return void 0;
  return p;
}
function isOptArrType(t) {
  if (t === void 0 || typeof t !== "object" || !("opt" in t))
    return false;
  const inner = t.opt;
  return typeof inner === "object" && inner !== null && "arr" in inner;
}
function overIsDeclaredOptArr(over, body, inputPorts) {
  const path = bareRefPath(over);
  if (path === void 0)
    return false;
  const [head, ...rest] = path;
  const node = body.find((n) => n.id === head);
  let cur;
  if (node !== void 0) {
    cur = nodeResultType(node);
  } else {
    const schema = inputPorts[head];
    if (schema === void 0)
      return false;
    if (rest.length === 0)
      return schema.required === false && schema.type === "array";
    cur = portableTypeOfInputPort(schema);
  }
  if (cur === void 0)
    return false;
  for (const f of rest) {
    cur = descend(cur, f);
    if (cur === void 0)
      return false;
  }
  return isOptArrType(cur);
}
function resolveOverArray(over, overExpr, body, inputPorts, opId, code, label) {
  if (Array.isArray(over))
    return over;
  if (over === null && overIsDeclaredOptArr(overExpr, body, inputPorts))
    return [];
  bfail(code, `${label} '${opId}': 'over' did not evaluate to an array`);
}
function evalPorts(ports, scope) {
  const out = {};
  for (const k of Object.keys(ports))
    out[k] = evaluate(ports[k], scope);
  return out;
}
function resolveEntry(ir, entry) {
  const comp = entry ? ir.components.find((c) => c.name === entry) : ir.components[0];
  if (!comp)
    bfail("UNKNOWN_ENTRY", `component '${entry ?? "<first>"}' not found in IR`);
  return comp;
}
function buildOps(body, idToIndex) {
  return body.map((n) => {
    const pid = nodeParent(n);
    const parent = pid !== void 0 ? idToIndex.get(pid) ?? null : null;
    const spec = { id: n.id, parent };
    const bf = nodeBindField(n);
    if (bf !== void 0)
      spec.bindField = bf;
    const rk = nodeRelationKind(n);
    if (rk !== void 0)
      spec.relationKind = rk;
    const pol = nodePolicy(n);
    if (pol !== void 0)
      spec.policy = pol;
    return spec;
  });
}
function wireTypeName(v) {
  if (v === null)
    return "null";
  if (typeof v === "bigint")
    return "int";
  if (typeof v === "number")
    return "float";
  if (Array.isArray(v))
    return "arr";
  if (typeof v === "object")
    return "obj";
  return typeof v;
}
function rawValueOf(v) {
  if (typeof v === "bigint")
    return v.toString();
  if (typeof v === "string")
    return v;
  try {
    return JSON.stringify(v) ?? String(v);
  } catch {
    return String(v);
  }
}
function conformFail(code, message, kind, nodeId, field, expected, actual) {
  const detail = {
    kind,
    model: nodeId,
    field,
    expectedType: portableTypeNotation(expected)
  };
  if (actual !== void 0) {
    detail.actualWireType = wireTypeName(actual);
    detail.rawValue = rawValueOf(actual);
  }
  throw new ExprFailure(code, message, detail);
}
function fieldAt(field, seg) {
  return seg === void 0 ? field : typeof seg === "number" ? `${field}[${seg}]` : `${field}.${seg}`;
}
function assertConformsToOutType(nodeId, v, t, field, opaque = false, seg) {
  if (typeof t === "string")
    return conformScalar(nodeId, v, t, field, seg, opaque);
  if ("opt" in t) {
    if (v === null)
      return null;
    return assertConformsToOutType(nodeId, v, t.opt, field, opaque, seg);
  }
  if (seg !== void 0)
    field = fieldAt(field, seg);
  if ("arr" in t) {
    if (!Array.isArray(v))
      conformShapeFail(nodeId, field, t, v);
    return v.map((el, i) => assertConformsToOutType(nodeId, el, t.arr, field, opaque, i));
  }
  if ("map" in t) {
    if (v === null || typeof v !== "object" || Array.isArray(v))
      conformShapeFail(nodeId, field, t, v);
    const out2 = {};
    const m = v;
    for (const k of Object.keys(m)) {
      if (k === FORBIDDEN_OBJECT_KEY)
        conformForbiddenKey(nodeId, field);
      out2[k] = assertConformsToOutType(nodeId, m[k], t.map, field, opaque, k);
    }
    return out2;
  }
  if (v === null || typeof v !== "object" || Array.isArray(v))
    conformShapeFail(nodeId, field, t, v);
  const o = v;
  const out = {};
  for (const k of Object.keys(t.obj)) {
    const ft = t.obj[k];
    if (!Object.prototype.hasOwnProperty.call(o, k)) {
      if (typeof ft === "object" && "opt" in ft) {
        out[k] = null;
        continue;
      }
      conformMissingProp(nodeId, field, k, ft);
    }
    out[k] = assertConformsToOutType(nodeId, o[k], ft, field, opaque, k);
  }
  if (t.rest !== void 0)
    for (const k of Object.keys(o)) {
      if (Object.prototype.hasOwnProperty.call(t.obj, k))
        continue;
      if (k === FORBIDDEN_OBJECT_KEY)
        conformForbiddenKey(nodeId, field);
      out[k] = assertConformsToOutType(nodeId, o[k], t.rest, field, opaque, k);
    }
  return out;
}
function conformScalar(nodeId, v, t, field, seg, opaque = false) {
  switch (t) {
    case "string":
      if (typeof v !== "string")
        conformFail("TYPE_MISMATCH", `node '${nodeId}': ${fieldAt(field, seg)}: expected string, got ${wireTypeName(v)}`, "typeMismatch", nodeId, fieldAt(field, seg), t, v);
      return v;
    case "int":
      if (typeof v === "number" && Number.isInteger(v) && v >= -(2 ** 63) && v < 2 ** 63)
        return BigInt(v);
      if (typeof v !== "bigint" || v < I64_MIN || v > I64_MAX)
        conformFail("TYPE_MISMATCH", `node '${nodeId}': ${fieldAt(field, seg)}: expected int${typeof v === "bigint" ? " within i64 (got a magnitude beyond int64)" : ""}, got ${wireTypeName(v)}`, "typeMismatch", nodeId, fieldAt(field, seg), t, v);
      return v;
    case "float":
      if (typeof v === "bigint")
        return Number(v);
      if (typeof v !== "number")
        conformFail("TYPE_MISMATCH", `node '${nodeId}': ${fieldAt(field, seg)}: expected float, got ${wireTypeName(v)}`, "typeMismatch", nodeId, fieldAt(field, seg), t, v);
      return v;
    case "bool":
      if (typeof v !== "boolean")
        conformFail("TYPE_MISMATCH", `node '${nodeId}': ${fieldAt(field, seg)}: expected bool, got ${wireTypeName(v)}`, "typeMismatch", nodeId, fieldAt(field, seg), t, v);
      return v;
    case "null":
      if (v !== null)
        conformFail("TYPE_MISMATCH", `node '${nodeId}': ${fieldAt(field, seg)}: expected null, got ${wireTypeName(v)}`, "typeMismatch", nodeId, fieldAt(field, seg), t, v);
      return v;
    case "value":
      if (opaque)
        return v;
      conformFail("TYPE_MISMATCH", `node '${nodeId}': ${fieldAt(field, seg)}: 'value' (opaque wire) cannot appear in the output type of a node without the output-passthrough flag (a node needs the explicit output-passthrough flag to carry a 'value' output)`, "typeMismatch", nodeId, fieldAt(field, seg), t, v);
  }
}
function conformShapeFail(nodeId, field, t, v) {
  const expected = typeof t === "object" && "arr" in t ? "arr" : typeof t === "object" && "map" in t ? "map" : "obj";
  conformFail("TYPE_MISMATCH", `node '${nodeId}': ${field}: expected ${expected}, got ${wireTypeName(v)}`, "typeMismatch", nodeId, field, t, v);
}
function conformMissingProp(nodeId, field, k, ft) {
  conformFail("MISSING_PROP", `node '${nodeId}': ${field}: missing property .${k}`, "missingField", nodeId, `${field}.${k}`, ft, void 0);
}
function conformForbiddenKey(nodeId, field) {
  throw new ExprFailure("FORBIDDEN_KEY", `node '${nodeId}': ${field}: object key "${FORBIDDEN_OBJECT_KEY}" is forbidden (fail-closed)`);
}
function checkNodeOutTypeIn(body, idToIndex, opId, v) {
  const idx = idToIndex.get(opId);
  if (idx === void 0)
    return v;
  const node = body[idx];
  const t = node.outType;
  if (t === void 0)
    return v;
  return conformResultToOutType(opId, v, t, "map" in node, nodeStoresOpaqueAsIs(node));
}
function conformResultToOutType(nodeId, value, outType, isMapNode, opaque = false) {
  return assertConformsToOutType(nodeId, value, isMapNode ? { arr: outType } : outType, "result", opaque);
}
function evalTransformMap(m, transform, over, base) {
  const out = [];
  for (const el of over) {
    const scope = { ...base, [m.as]: el };
    if (m.when !== void 0 && evaluate({ cond: [m.when, true, false] }, scope) !== true)
      continue;
    out.push(evaluate(transform, scope));
  }
  return out;
}
function resolveElementPolicy(opId, m) {
  const p = m.elementPolicy ?? "error";
  if (!ELEMENT_POLICY_KINDS.includes(p))
    bfail("UNKNOWN_ELEMENT_POLICY", `map '${opId}': unknown element policy '${p}' (fail-closed)`);
  if (p === "skip" && m.batched === true)
    bfail("ELEMENT_POLICY_NOT_APPLICABLE", `map '${opId}': elementPolicy 'skip' needs a per-element Failure, but a batched map takes ONE outcome for the whole batch (fail-closed)`);
  return p;
}
function checkBatchAligned(opId, r, want) {
  if (!Array.isArray(r) || r.length !== want)
    bfail("MAP_BATCH_RESULT_MISMATCH", `map '${opId}': batched handler must return a list aligned to items (want ${want}, got ${Array.isArray(r) ? r.length : typeof r})`);
  return r;
}
function fanoutDedupDrop(alignedBodies, spec) {
  const items = [];
  const seen = /* @__PURE__ */ new Set();
  for (const body of alignedBodies) {
    const isObj = body !== null && typeof body === "object" && !Array.isArray(body);
    const rec = isObj ? body : void 0;
    const keyVal = rec !== void 0 ? rec[spec.dedupeKey] : void 0;
    const hasKey = keyVal !== void 0 && keyVal !== null;
    if (!hasKey) {
      if (spec.drop === "dangling")
        continue;
      items.push(body);
      continue;
    }
    const seenKey = typeof keyVal === "string" ? "s:" + keyVal : "j:" + canonicalJson(keyVal);
    if (seen.has(seenKey))
      continue;
    seen.add(seenKey);
    if (spec.implicitSource !== void 0 && rec !== void 0 && spec.implicitSource in rec) {
      const copy = { ...rec };
      delete copy[spec.implicitSource];
      items.push(copy);
    } else {
      items.push(body);
    }
  }
  return items;
}
function fanoutPortsItems(op, f, baseScope, body, inputPorts) {
  const over = resolveOverArray(evaluate(f.over, baseScope()), f.over, body, inputPorts, op.id, "FANOUT_OVER_NOT_ARRAY", "fanout");
  const items = [];
  for (const el of over) {
    const scope = { ...baseScope(), [f.as]: el };
    items.push(evalPorts(f.ports, scope));
  }
  return items;
}
function fanoutWrap(opId, f, rawAligned, want) {
  const aligned = checkFanoutAligned(opId, rawAligned, want);
  const items = fanoutDedupDrop(aligned, { dedupeKey: f.dedupeKey, drop: f.drop, implicitSource: f.implicitSource });
  return { items, cursor: null };
}
function checkFanoutAligned(opId, r, want) {
  if (!Array.isArray(r) || r.length !== want)
    bfail("FANOUT_BATCH_RESULT_MISMATCH", `fanout '${opId}': batched handler must return a list aligned to the deduped id list (want ${want}, got ${Array.isArray(r) ? r.length : typeof r})`);
  return r;
}
function applyInto(opId, into, over, keptIdx, collected, relationKind) {
  const requireObject2 = (el, i) => {
    if (el === null || typeof el !== "object" || Array.isArray(el))
      bfail("MAP_INTO_ELEMENT_NOT_OBJECT", `map '${opId}': 'into' requires object elements (element ${i} is not an object)`);
    return el;
  };
  const augmented = [];
  let k = 0;
  for (let i = 0; i < over.length; i++) {
    const el = over[i];
    if (k < keptIdx.length && keptIdx[k] === i) {
      augmented.push({ ...requireObject2(el, i), [into]: collected[k] });
      k++;
    } else {
      augmented.push({ ...requireObject2(el, i), [into]: unproducedValue(relationKind) });
    }
  }
  return augmented;
}
function bindUnproduced(results) {
  return (op) => {
    results[op.id] = unproducedValue(op.relationKind);
  };
}
var INT_OF_JSON_MESSAGE = { head: "the value ", tail: " is not an Int (an integer within \xB1(2^53-1))" };
function intOfJson(v) {
  if (v === null || v === void 0)
    return null;
  if (typeof v !== "number" || !Number.isSafeInteger(v))
    throw new Error(`${INT_OF_JSON_MESSAGE.head}${JSON.stringify(v)}${INT_OF_JSON_MESSAGE.tail}`);
  return BigInt(v);
}
function materializeAbsentOpt(v, t) {
  if (t === void 0 || typeof t === "string" || v === null || typeof v !== "object")
    return v;
  if ("opt" in t)
    return materializeAbsentOpt(v, t.opt);
  if ("arr" in t)
    return Array.isArray(v) ? v.map((e) => materializeAbsentOpt(e, t.arr)) : v;
  if (Array.isArray(v))
    return v;
  const out = {};
  const o = v;
  if ("map" in t) {
    for (const k of Object.keys(o))
      setOwnData(out, k, materializeAbsentOpt(o[k], t.map));
    return out;
  }
  for (const k of Object.keys(o)) {
    if (Object.hasOwn(t.obj, k))
      setOwnData(out, k, materializeAbsentOpt(o[k], t.obj[k]));
    else if (t.rest !== void 0)
      setOwnData(out, k, materializeAbsentOpt(o[k], t.rest));
  }
  for (const k of Object.keys(t.obj)) {
    const ft = t.obj[k];
    if (!Object.hasOwn(o, k) && typeof ft === "object" && "opt" in ft)
      setOwnData(out, k, null);
  }
  return out;
}
function setOwnData(o, k, v) {
  if (k === FORBIDDEN_OBJECT_KEY)
    Object.defineProperty(o, k, { value: v, writable: true, enumerable: true, configurable: true });
  else
    o[k] = v;
}
function bindInputScope(comp, input) {
  const scope = {};
  for (const [name, schema] of Object.entries(comp.inputPorts ?? {})) {
    if (Object.prototype.hasOwnProperty.call(input, name))
      scope[name] = materializeAbsentOpt(input[name], portableTypeOfInputPort(schema));
    else if (schema.required === false)
      scope[name] = null;
  }
  return scope;
}
function runBehavior(ir, handlers, input = {}, entry) {
  assertCompiled(ir);
  const comp = resolveEntry(ir, entry);
  const body = comp.body;
  const idToIndex = /* @__PURE__ */ new Map();
  body.forEach((n, i) => idToIndex.set(n.id, i));
  const ops = buildOps(body, idToIndex);
  const boundInput = bindInputScope(comp, input);
  const results = {};
  const baseScope = () => ({ ...boundInput, ...results });
  const checkNodeOutType = (opId, v) => checkNodeOutTypeIn(body, idToIndex, opId, v);
  const exec = (op) => {
    const idx = idToIndex.get(op.id);
    const node = body[idx];
    const kind = nodeKind(node);
    if (kind === "cond") {
      const c = node.cond;
      const value = evaluate({ cond: [c.if, c.then, c.else] }, baseScope());
      return { ok: value };
    }
    if (kind === "expr") {
      return { ok: evaluate(node.expr, baseScope()) };
    }
    if (kind === "map") {
      const m = node.map;
      const over = resolveOverArray(evaluate(m.over, baseScope()), m.over, body, comp.inputPorts, op.id, "MAP_OVER_NOT_ARRAY", "map");
      const transform = mapTransformExpr(m);
      if (transform !== void 0)
        return { ok: evalTransformMap(m, transform, over, baseScope()) };
      const handler2 = handlers[m.component];
      if (!handler2)
        bfail("UNKNOWN_COMPONENT", `component '${m.component}' has no handler (fail-closed)`);
      const ctx = { nodeId: op.id, component: m.component };
      const keep = (el, scope) => m.when === void 0 || evaluate({ cond: [m.when, true, false] }, scope) === true;
      const keptIdx = [];
      const elementPolicy = resolveElementPolicy(op.id, m);
      let collected;
      if (m.batched === true) {
        const items = [];
        over.forEach((el, i) => {
          const scope = { ...baseScope(), [m.as]: el };
          if (!keep(el, scope))
            return;
          items.push(evalPorts(m.ports, scope));
          keptIdx.push(i);
        });
        if (items.length === 0) {
          collected = [];
        } else {
          const outcome = handler2({ items }, ctx);
          if ("error" in outcome)
            return outcome;
          collected = checkBatchAligned(op.id, outcome.ok, items.length);
        }
      } else {
        collected = [];
        for (let i = 0; i < over.length; i++) {
          const el = over[i];
          const scope = { ...baseScope(), [m.as]: el };
          if (!keep(el, scope))
            continue;
          const ports2 = evalPorts(m.ports, scope);
          const outcome = handler2(ports2, { ...ctx, bound: el });
          if ("error" in outcome) {
            if (elementPolicy === "skip")
              continue;
            return outcome;
          }
          collected.push(outcome.ok);
          keptIdx.push(i);
        }
      }
      if (m.into === void 0)
        return { ok: collected };
      return { ok: applyInto(op.id, m.into, over, keptIdx, collected, m.relationKind) };
    }
    if (kind === "fanout") {
      const f = node.fanout;
      const handler2 = handlers[f.component];
      if (!handler2)
        bfail("UNKNOWN_COMPONENT", `component '${f.component}' has no handler (fail-closed)`);
      const items = fanoutPortsItems(op, f, baseScope, body, comp.inputPorts);
      if (items.length === 0)
        return { ok: { items: [], cursor: null } };
      const outcome = handler2({ items }, { nodeId: op.id, component: f.component });
      if ("error" in outcome)
        return outcome;
      return { ok: fanoutWrap(op.id, f, outcome.ok, items.length) };
    }
    const cr = node;
    const handler = handlers[cr.component];
    if (!handler)
      bfail("UNKNOWN_COMPONENT", `component '${cr.component}' has no handler (fail-closed)`);
    const ports = evalPorts(cr.ports, baseScope());
    return handler(ports, { nodeId: op.id, component: cr.component });
  };
  const wrappedExec = (op, bound) => {
    const outcome = exec(op, bound);
    if ("ok" in outcome) {
      results[op.id] = checkNodeOutType(op.id, outcome.ok);
    }
    return outcome;
  };
  const plan = comp.plan ?? null;
  runPlan(plan, ops, wrappedExec, bindUnproduced(results));
  return evaluate(comp.output, baseScope());
}
async function runBehaviorAsync(ir, handlers, input = {}, entry) {
  assertCompiled(ir);
  const comp = resolveEntry(ir, entry);
  const body = comp.body;
  const idToIndex = /* @__PURE__ */ new Map();
  body.forEach((n, i) => idToIndex.set(n.id, i));
  const ops = buildOps(body, idToIndex);
  const boundInput = bindInputScope(comp, input);
  const results = {};
  const baseScope = () => ({ ...boundInput, ...results });
  const exec = async (op) => {
    const idx = idToIndex.get(op.id);
    const node = body[idx];
    const kind = nodeKind(node);
    if (kind === "cond") {
      const c = node.cond;
      const value = evaluate({ cond: [c.if, c.then, c.else] }, baseScope());
      return { ok: value };
    }
    if (kind === "expr") {
      return { ok: evaluate(node.expr, baseScope()) };
    }
    if (kind === "map") {
      const m = node.map;
      const over = resolveOverArray(evaluate(m.over, baseScope()), m.over, body, comp.inputPorts, op.id, "MAP_OVER_NOT_ARRAY", "map");
      const transform = mapTransformExpr(m);
      if (transform !== void 0)
        return { ok: evalTransformMap(m, transform, over, baseScope()) };
      const handler2 = handlers[m.component];
      if (!handler2)
        bfail("UNKNOWN_COMPONENT", `component '${m.component}' has no handler (fail-closed)`);
      const ctx = { nodeId: op.id, component: m.component };
      const keep = (el, scope) => m.when === void 0 || evaluate({ cond: [m.when, true, false] }, scope) === true;
      const keptIdx = [];
      const elementPolicy = resolveElementPolicy(op.id, m);
      let collected;
      if (m.batched === true) {
        const items = [];
        over.forEach((el, i) => {
          const scope = { ...baseScope(), [m.as]: el };
          if (!keep(el, scope))
            return;
          items.push(evalPorts(m.ports, scope));
          keptIdx.push(i);
        });
        if (items.length === 0) {
          collected = [];
        } else {
          const outcome = await handler2({ items }, ctx);
          if ("error" in outcome)
            return outcome;
          collected = checkBatchAligned(op.id, outcome.ok, items.length);
        }
      } else {
        collected = [];
        for (let i = 0; i < over.length; i++) {
          const el = over[i];
          const scope = { ...baseScope(), [m.as]: el };
          if (!keep(el, scope))
            continue;
          const ports2 = evalPorts(m.ports, scope);
          const outcome = await handler2(ports2, { ...ctx, bound: el });
          if ("error" in outcome) {
            if (elementPolicy === "skip")
              continue;
            return outcome;
          }
          collected.push(outcome.ok);
          keptIdx.push(i);
        }
      }
      if (m.into === void 0)
        return { ok: collected };
      return { ok: applyInto(op.id, m.into, over, keptIdx, collected, m.relationKind) };
    }
    if (kind === "fanout") {
      const f = node.fanout;
      const handler2 = handlers[f.component];
      if (!handler2)
        bfail("UNKNOWN_COMPONENT", `component '${f.component}' has no handler (fail-closed)`);
      const items = fanoutPortsItems(op, f, baseScope, body, comp.inputPorts);
      if (items.length === 0)
        return { ok: { items: [], cursor: null } };
      const outcome = await handler2({ items }, { nodeId: op.id, component: f.component });
      if ("error" in outcome)
        return outcome;
      return { ok: fanoutWrap(op.id, f, outcome.ok, items.length) };
    }
    const cr = node;
    const handler = handlers[cr.component];
    if (!handler)
      bfail("UNKNOWN_COMPONENT", `component '${cr.component}' has no handler (fail-closed)`);
    const ports = evalPorts(cr.ports, baseScope());
    return handler(ports, { nodeId: op.id, component: cr.component });
  };
  const wrappedExec = async (op, bound) => {
    const outcome = await exec(op, bound);
    if ("ok" in outcome) {
      results[op.id] = checkNodeOutTypeIn(body, idToIndex, op.id, outcome.ok);
    }
    return outcome;
  };
  const plan = comp.plan ?? null;
  await runPlanAsync(plan, ops, wrappedExec, bindUnproduced(results));
  return evaluate(comp.output, baseScope());
}

// node_modules/behavior-contracts/dist/expr-operator-types.js
var RESULT_RULES = /* @__PURE__ */ new Set([
  "arith-join",
  "div-float",
  "coalesce-join",
  "cond-join",
  "first-operand",
  "flat-elem",
  "indexed-at",
  "map-of-second"
]);
function isResultRule(r) {
  return typeof r === "string" && RESULT_RULES.has(r);
}
var OPERATOR_TYPE_SIGNATURES = /* @__PURE__ */ Object.freeze({
  // 文字列連結（n-ary, min 2）: 全 string → string。
  concat: { arity: "variadic", operands: "string", result: "string" },
  // 算術 2 項: int×int→int / float×float→float（混在禁止。被演算子の制約 numeric-same が compile の時に拒否する）。
  add: { arity: "binary", operands: "numeric-same", result: "arith-join" },
  sub: { arity: "binary", operands: "numeric-same", result: "arith-join" },
  mul: { arity: "binary", operands: "numeric-same", result: "arith-join" },
  mod: { arity: "binary", operands: "numeric-same", result: "arith-join" },
  // 除算: 常に float（TS セマンティクス）。
  div: { arity: "binary", operands: "numeric", result: "div-float" },
  // 単項マイナス: int→int / float→float。
  neg: { arity: "unary", operands: "numeric", result: "arith-join" },
  // 等価 2 項: 同型 → bool。
  eq: { arity: "binary", operands: "same", result: "bool" },
  ne: { arity: "binary", operands: "same", result: "bool" },
  // 順序比較 2 項: 同じ型の int/float/string → bool（混在は被演算子の制約 ordered が compile の時に拒否する）。
  lt: { arity: "binary", operands: "ordered", result: "bool" },
  le: { arity: "binary", operands: "ordered", result: "bool" },
  gt: { arity: "binary", operands: "ordered", result: "bool" },
  ge: { arity: "binary", operands: "ordered", result: "bool" },
  // 論理 2 項/単項: bool → bool（truthiness 禁止）。
  and: { arity: "binary", operands: "bool", result: "bool" },
  or: { arity: "binary", operands: "bool", result: "bool" },
  not: { arity: "unary", operands: "bool", result: "bool" },
  // 既定値 `??`: 非 null 側 join。
  coalesce: { arity: "binary", operands: "any", result: "coalesce-join" },
  // 長さ: 配列 → int。
  len: { arity: "unary", operands: "arr", result: "int" },
  // 文字列（code point 単位 — expression-ir.md §3.2）。
  codePoint: { arity: "unary", operands: "string", result: "int" },
  strLen: { arity: "unary", operands: "string", result: "int" },
  chars: { arity: "unary", operands: "string", result: { arr: "string" } },
  // 整数 → 10 進の文字列（float は対象外 — expression-ir.md §3.2）。
  intToStr: { arity: "unary", operands: "int", result: "string" },
  // float → 整数へ丸めた int（floor は負の無限大の方向、round は最も近い整数で中間は正の無限大の方向 — expression-ir.md §3.2）。
  floor: { arity: "unary", operands: "float", result: "int" },
  round: { arity: "unary", operands: "float", result: "int" },
  // 不透明な値（`value`）の型の判定・絞り込み（expression-ir.md §3.2）。`opt` の結果は、型が合わないときの null。
  wireType: { arity: "unary", operands: "value", result: "string" },
  wireStr: { arity: "unary", operands: "value", result: { opt: "string" } },
  wireBool: { arity: "unary", operands: "value", result: { opt: "bool" } },
  wireInt: { arity: "unary", operands: "value", result: { opt: "int" } },
  wireFloat: { arity: "unary", operands: "value", result: { opt: "float" } },
  // 配列なら要素が不透明な値の配列（要素の型は読まない）。
  wireArr: { arity: "unary", operands: "value", result: { opt: { arr: "value" } } },
  // 値から不透明な値を作る（値はそのまま。宣言型が value の位置に文書の値と既定の値を同じように置く）。
  wireOf: { arity: "unary", operands: "any", result: "value" },
  startsWith: { arity: "binary", operands: "string", result: "bool" },
  indexOf: { arity: "binary", operands: "string", result: "int" },
  strSlice: { arity: "ternary", operands: ["string", "int", "int-or-null"], result: "string" },
  // 第 2 被演算子は正準形の pattern の文字列リテラル（guard が検査する）。
  reTest: { arity: "binary", operands: "string", result: "bool" },
  // 配列・Record。
  arrConcat: { arity: "variadic", operands: "arr-same", result: "first-operand" },
  flat: { arity: "unary", operands: ["arr-arr"], result: "flat-elem" },
  includes: { arity: "binary", operands: ["arr-scalar", "elem-of-first"], result: "bool" },
  join: { arity: "binary", operands: ["arr-string", "string"], result: "string" },
  keys: { arity: "unary", operands: ["map"], result: { arr: "string" } },
  // key の配列と値の配列 → map<V>（V は値の配列の要素の型）。
  fromEntries: { arity: "binary", operands: ["arr-string", "arr"], result: "map-of-second" },
  sortStr: { arity: "unary", operands: ["arr-string"], result: { arr: "string" } },
  at: { arity: "binary", operands: ["map-or-arr", "key-of-first"], result: "indexed-at" }
});
function isValueOperator(op) {
  return Object.hasOwn(OPERATOR_TYPE_SIGNATURES, op);
}
function operatorSignature(op) {
  return OPERATOR_TYPE_SIGNATURES[op];
}
function sameType(a, b) {
  if (typeof a === "string" || typeof b === "string")
    return a === b;
  if ("opt" in a && "opt" in b)
    return sameType(a.opt, b.opt);
  if ("arr" in a && "arr" in b)
    return sameType(a.arr, b.arr);
  if ("map" in a && "map" in b)
    return sameType(a.map, b.map);
  if ("obj" in a && "obj" in b) {
    const ka = Object.keys(a.obj);
    const kb = Object.keys(b.obj);
    if (ka.length !== kb.length)
      return false;
    for (const k of ka) {
      if (!(k in b.obj))
        return false;
      if (!sameType(a.obj[k], b.obj[k]))
        return false;
    }
    if (a.rest === void 0 !== (b.rest === void 0))
      return false;
    return a.rest === void 0 || sameType(a.rest, b.rest);
  }
  return false;
}
function restAssignable(m, rest) {
  if (sameType(m, rest) || rest === "value")
    return true;
  if (typeof rest === "object" && "opt" in rest) {
    if (m === "null")
      return true;
    if (typeof m === "object" && "opt" in m)
      return restAssignable(m.opt, rest.opt);
    return restAssignable(m, rest.opt);
  }
  return false;
}
function resolveOperatorResult(sig, operandTypes) {
  if (!isResultRule(sig.result))
    return sig.result;
  switch (sig.result) {
    case "div-float":
      return "float";
    // TS セマンティクス: 除算は常に float。
    case "arith-join": {
      if (operandTypes.length === 0)
        return void 0;
      if (operandTypes.every((t) => t === "int"))
        return "int";
      if (operandTypes.every((t) => t === "float"))
        return "float";
      return void 0;
    }
    case "coalesce-join": {
      if (operandTypes.length !== 2)
        return void 0;
      const [a, b] = operandTypes;
      const aIsOpt = typeof a === "object" && "opt" in a;
      if (aIsOpt && b === "null")
        return a;
      const aBase = aIsOpt ? a.opt : a;
      if (sameType(aBase, b))
        return b;
      if (sameType(a, b))
        return b;
      return void 0;
    }
    case "cond-join": {
      if (operandTypes.length !== 2)
        return void 0;
      const [thenT, elseT] = operandTypes;
      if (sameType(thenT, elseT))
        return thenT;
      if (elseT === "null")
        return { opt: thenT };
      if (thenT === "null")
        return { opt: elseT };
      return void 0;
    }
    case "first-operand": {
      if (operandTypes.length < 2)
        return void 0;
      const [first, ...rest] = operandTypes;
      if (typeof first !== "object" || !("arr" in first))
        return void 0;
      return rest.every((t) => sameType(t, first)) ? first : void 0;
    }
    case "flat-elem": {
      const [a] = operandTypes;
      if (operandTypes.length !== 1 || typeof a !== "object" || !("arr" in a))
        return void 0;
      const inner = a.arr;
      return typeof inner === "object" && "arr" in inner ? inner : void 0;
    }
    case "indexed-at": {
      const [c] = operandTypes;
      if (operandTypes.length !== 2 || typeof c !== "object")
        return void 0;
      const v = "map" in c ? c.map : "arr" in c ? c.arr : "obj" in c ? c.rest : void 0;
      if (v === void 0)
        return void 0;
      return typeof v === "object" && "opt" in v ? v : { opt: v };
    }
    case "map-of-second": {
      const [, v] = operandTypes;
      if (operandTypes.length !== 2 || typeof v !== "object" || !("arr" in v))
        return void 0;
      return { map: v.arr };
    }
    default:
      return void 0;
  }
}

// node_modules/behavior-contracts/dist/guard.js
var ELEMENT_POLICY_KINDS2 = /* @__PURE__ */ new Set(ELEMENT_POLICY_KINDS);
var PortabilityError = class extends Error {
  path;
  constructor(path, message) {
    super(message);
    this.path = path;
    this.name = "PortabilityError";
  }
};
function assertPortable(value, path = "$") {
  if (typeof value === "function")
    throw new PortabilityError(path, `Portability Guard: functions cannot be placed in IR (at ${path})`);
  if (value instanceof Date || value instanceof Promise)
    throw new PortabilityError(path, `Portability Guard: ${value.constructor.name} cannot be placed in IR (at ${path})`);
  if (Array.isArray(value)) {
    value.forEach((v, i) => assertPortable(v, `${path}[${i}]`));
  } else if (value && typeof value === "object") {
    for (const [k, v] of Object.entries(value))
      assertPortable(v, `${path}.${k}`);
  }
}
var PORTABLE_EXPR_OPERATORS = /* @__PURE__ */ new Set([
  "int",
  "float",
  "ref",
  "refOpt",
  "obj",
  "arr",
  "add",
  "sub",
  "mul",
  "neg",
  "div",
  "mod",
  "concat",
  "eq",
  "ne",
  "lt",
  "le",
  "gt",
  "ge",
  "and",
  "or",
  "not",
  "coalesce",
  "cond",
  "failIf",
  "len",
  "strLen",
  "codePoint",
  "startsWith",
  "indexOf",
  "strSlice",
  "reTest",
  "chars",
  "arrConcat",
  "flat",
  "includes",
  "join",
  "keys",
  "fromEntries",
  "sortStr",
  "at",
  "fold",
  "get",
  "getOpt",
  "let",
  "intToStr",
  "floor",
  "round",
  "wireType",
  "wireStr",
  "wireBool",
  "wireInt",
  "wireFloat",
  "wireArr",
  "wireOf"
]);
var PORTABLE_SCALAR_TYPES = /* @__PURE__ */ new Set([
  "string",
  "int",
  "float",
  "bool",
  "null"
]);
var PORTABLE_VALUE_TYPE = "value";
var PORTABLE_COMPOUND_KINDS = /* @__PURE__ */ new Set([
  "opt",
  "arr",
  "map",
  "obj"
]);
var NOMINAL_NAME = /^[A-Za-z_][A-Za-z0-9_]*$/;
function assertNominalName(name, path) {
  if (typeof name !== "string" || !NOMINAL_NAME.test(name))
    throw new PortabilityError(path, `Portability Guard: obj type 'name' must be a non-empty identifier ([A-Za-z_][A-Za-z0-9_]*), got ${JSON.stringify(name)} (fail-closed) at ${path}`);
}
function assertPortableTypeNotation(node, path) {
  if (typeof node === "string") {
    if (!PORTABLE_SCALAR_TYPES.has(node) && node !== PORTABLE_VALUE_TYPE)
      throw new PortabilityError(path, `Portability Guard: unknown scalar type '${node}' \u2014 portable type notation allows only ${[...PORTABLE_SCALAR_TYPES].join("/")}/${PORTABLE_VALUE_TYPE} (fail-closed) at ${path}`);
    return;
  }
  if (node === null || typeof node !== "object" || Array.isArray(node))
    throw new PortabilityError(path, `Portability Guard: type notation must be a scalar-type string or a single-key {opt|arr|map|obj} object (fail-closed) at ${path}`);
  const rec = node;
  const keys2 = Object.keys(rec);
  const compoundKind = keys2.find((k) => PORTABLE_COMPOUND_KINDS.has(k));
  if (compoundKind === void 0 || compoundKind !== "obj" && keys2.length !== 1)
    throw new PortabilityError(path, `Portability Guard: compound type must be a single-key object (opt|arr|map|obj; obj may carry an optional 'name'), got keys [${keys2.join(",")}] (fail-closed) at ${path}`);
  const kind = compoundKind;
  const arg = rec[kind];
  if (kind === "opt" || kind === "arr" || kind === "map") {
    assertPortableTypeNotation(arg, `${path}.${kind}`);
    return;
  }
  if (kind === "obj") {
    for (const k of keys2)
      if (k !== "obj" && k !== "name" && k !== "rest")
        throw new PortabilityError(`${path}`, `Portability Guard: {obj} type allows only 'obj' and optional 'name' / 'rest', got '${k}' (fail-closed) at ${path}`);
    if (rec.name !== void 0)
      assertNominalName(rec.name, `${path}.name`);
    if (!arg || typeof arg !== "object" || Array.isArray(arg))
      throw new PortabilityError(`${path}.obj`, `Portability Guard: {obj: ...} type expects a field\u2192type object (fail-closed) at ${path}.obj`);
    for (const [k, v] of Object.entries(arg)) {
      if (k === FORBIDDEN_OBJECT_KEY)
        throw new PortabilityError(`${path}.obj`, `Portability Guard: object type key "${FORBIDDEN_OBJECT_KEY}" is forbidden (fail-closed) at ${path}.obj`);
      assertPortableTypeNotation(v, `${path}.obj.${k}`);
    }
    if (keys2.includes("rest")) {
      assertPortableTypeNotation(rec.rest, `${path}.rest`);
      for (const [k, v] of Object.entries(arg))
        if (!restAssignable(v, rec.rest))
          throw new PortabilityError(`${path}.obj.${k}`, `Portability Guard: member '${k}' of type ${portableTypeNotation(v)} is not assignable to the rest type ${portableTypeNotation(rec.rest)} (fail-closed) at ${path}.obj.${k}`);
    }
    return;
  }
  throw new PortabilityError(path, `Portability Guard: unknown compound type kind '${kind}' \u2014 portable type notation allows only opt/arr/map/obj (fail-closed) at ${path}`);
}
function assertPortableComponentGraph(ir, path = "$") {
  assertPortable(ir, path);
  if (!ir || typeof ir !== "object")
    throw new PortabilityError(path, `Portability Guard: IR root must be an object (at ${path})`);
  const root = ir;
  if (root.irVersion !== 2 && root.irVersion !== 3)
    throw new PortabilityError(`${path}.irVersion`, `Portability Guard: irVersion must be 2 or 3 (v2 = portSchemas contract; v3 adds optional nominal type names); got ${JSON.stringify(root.irVersion)} (fail-closed) at ${path}.irVersion`);
  if (!Array.isArray(root.components))
    throw new PortabilityError(`${path}.components`, `Portability Guard: IR.components must be an array`);
  root.components.forEach((c, ci) => assertPortableComponent(c, `${path}.components[${ci}]`));
}
function assertPortableComponent(c, path) {
  if (!c || typeof c !== "object")
    throw new PortabilityError(path, `Portability Guard: component must be an object (at ${path})`);
  const comp = c;
  if (typeof comp.name !== "string")
    throw new PortabilityError(`${path}.name`, `Portability Guard: component.name must be a string`);
  if (!Array.isArray(comp.body))
    throw new PortabilityError(`${path}.body`, `Portability Guard: component.body must be an array`);
  comp.body.forEach((n, ni) => assertPortableBodyNode(n, `${path}.body[${ni}]`));
  assertPortableExpr(comp.output, `${path}.output`);
  if (comp.outputType !== void 0) {
    assertPortableTypeNotation(comp.outputType, `${path}.outputType`);
  }
  const cc = c;
  if (cc.inputPorts !== void 0) {
    if (typeof cc.inputPorts !== "object" || cc.inputPorts === null || Array.isArray(cc.inputPorts))
      throw new PortabilityError(`${path}.inputPorts`, `Portability Guard: inputPorts must be an object (at ${path}.inputPorts)`);
    for (const [k, schema] of Object.entries(cc.inputPorts)) {
      assertInputPortName(k, `${path}.inputPorts.${k}`);
      assertPortSchemaType(schema, `${path}.inputPorts.${k}`);
      if (schema !== null && typeof schema === "object" && "elemType" in schema) {
        const et = schema.elemType;
        if (et !== void 0)
          assertPortableTypeNotation(et, `${path}.inputPorts.${k}.elemType`);
      }
    }
  }
}
var BINDING_NAME_FORM = /^\$[aev](0|[1-9][0-9]*)$/;
function isBindingNameForm(name) {
  return BINDING_NAME_FORM.test(name);
}
function assertInputPortName(name, path) {
  if (isBindingNameForm(name))
    throw new PortabilityError(path, `Portability Guard: input port name '${name}' has the form of a binding name ($a<N> / $e<N> / $v<N>), which a fold / let binding would hide (fail-closed) at ${path}`);
}
function assertPortableBodyNode(n, path) {
  if (!n || typeof n !== "object")
    throw new PortabilityError(path, `Portability Guard: body node must be an object (at ${path})`);
  const node = n;
  if ("map" in node) {
    const m = node.map;
    const isTransform = m.transform !== void 0;
    if (isTransform && (m.component !== void 0 || m.ports !== void 0))
      throw new PortabilityError(`${path}.map.transform`, `Portability Guard: 'transform' (a pure element expression) and 'component'/'ports' (a Component call) are exclusive (at ${path}.map.transform)`);
    if (isTransform) {
      assertPortableExpr(m.transform, `${path}.map.transform`);
      for (const k of ["into", "batched", "elementPolicy", "policy", "portSchemas", "leafSymbol"]) {
        if (m[k] === void 0)
          continue;
        throw new PortabilityError(`${path}.map.${k}`, `Portability Guard: '${k}' has no meaning on a pure-expression map \u2014 no Component is called, so there is no per-element outcome (at ${path}.map.${k})`);
      }
    } else {
      requireStringComponent(m.component, `${path}.map.component`);
      assertPortablePorts(m.ports, `${path}.map.ports`);
    }
    assertPortableExpr(m.over, `${path}.map.over`);
    if (m.when !== void 0)
      assertPortableExpr(m.when, `${path}.map.when`);
    if (m.into !== void 0 && typeof m.into !== "string")
      throw new PortabilityError(`${path}.map.into`, `Portability Guard: 'into' must be a string key (at ${path}.map.into)`);
    if (m.batched !== void 0 && typeof m.batched !== "boolean")
      throw new PortabilityError(`${path}.map.batched`, `Portability Guard: 'batched' must be a boolean (at ${path}.map.batched)`);
    if (m.elementPolicy !== void 0) {
      if (typeof m.elementPolicy !== "string" || !ELEMENT_POLICY_KINDS2.has(m.elementPolicy))
        throw new PortabilityError(`${path}.map.elementPolicy`, `Portability Guard: 'elementPolicy' must be "error" or "skip" (at ${path}.map.elementPolicy)`);
      if (m.elementPolicy === "skip" && m.batched === true)
        throw new PortabilityError(`${path}.map.elementPolicy`, `Portability Guard: 'elementPolicy' "skip" needs a per-element Failure, but a batched map takes ONE outcome for the whole batch (at ${path}.map.elementPolicy)`);
    }
    if (!isTransform)
      assertPortSchemas(m, `${path}.map`);
    assertLeafSymbol(m, `${path}.map`);
  } else if ("fanout" in node) {
    const fo = node.fanout;
    requireStringComponent(fo.component, `${path}.fanout.component`);
    assertPortableExpr(fo.over, `${path}.fanout.over`);
    assertPortablePorts(fo.ports, `${path}.fanout.ports`);
    if (typeof fo.as !== "string" || fo.as === "")
      throw new PortabilityError(`${path}.fanout.as`, `Portability Guard: fanout 'as' must be a non-empty element-binding string (at ${path}.fanout.as)`);
    if (typeof fo.dedupeKey !== "string" || fo.dedupeKey === "")
      throw new PortabilityError(`${path}.fanout.dedupeKey`, `Portability Guard: fanout 'dedupeKey' must be a non-empty string (at ${path}.fanout.dedupeKey)`);
    if (fo.drop !== "dangling" && fo.drop !== "none")
      throw new PortabilityError(`${path}.fanout.drop`, `Portability Guard: fanout 'drop' must be "dangling" or "none" (fail-closed) at ${path}.fanout.drop`);
    if (fo.implicitSource !== void 0 && typeof fo.implicitSource !== "string")
      throw new PortabilityError(`${path}.fanout.implicitSource`, `Portability Guard: fanout 'implicitSource' must be a string or absent (at ${path}.fanout.implicitSource)`);
    if (fo.relationKind !== "connection")
      throw new PortabilityError(`${path}.fanout.relationKind`, `Portability Guard: fanout 'relationKind' must be "connection" (fail-closed) at ${path}.fanout.relationKind`);
    assertPortSchemas(fo, `${path}.fanout`);
    assertLeafSymbol(fo, `${path}.fanout`);
  } else if ("cond" in node) {
    const co = node.cond;
    assertPortableExpr(co.if, `${path}.cond.if`);
    assertPortableExpr(co.then, `${path}.cond.then`);
    assertPortableExpr(co.else, `${path}.cond.else`);
  } else if ("expr" in node) {
    assertPortableExpr(node.expr, `${path}.expr`);
    if (node.outType === void 0)
      throw new PortabilityError(`${path}.outType`, `Portability Guard: an expr node must declare an outType (at ${path}.outType)`);
    if (node.wirePassthrough !== void 0)
      throw new PortabilityError(`${path}.wirePassthrough`, `Portability Guard: an expr node constructs its value in the graph \u2014 wirePassthrough has no meaning on it (at ${path}.wirePassthrough)`);
  } else if ("component" in node) {
    requireStringComponent(node.component, `${path}.component`);
    assertPortablePorts(node.ports, `${path}.ports`);
    assertPortSchemas(node, path);
    assertLeafSymbol(node, path);
  } else {
    throw new PortabilityError(path, `Portability Guard: unknown body node kind (not componentRef/map/cond/fanout/expr) at ${path}`);
  }
  if (node.outType !== void 0)
    assertPortableTypeNotation(node.outType, `${path}.outType`);
  if (node.wirePassthrough !== void 0 && typeof node.wirePassthrough !== "boolean")
    throw new PortabilityError(`${path}.wirePassthrough`, `Portability Guard: 'wirePassthrough' must be a boolean (at ${path}.wirePassthrough)`);
  const outType = node.outType;
  if (nodeWirePassthrough(node) && !wirePassthroughOutTypeOk(outType))
    throw new PortabilityError(`${path}.outType`, `Portability Guard: an output-passthrough node (wirePassthrough:true) must declare an outType that CARRIES an opaque wire value ('value') somewhere, got ${JSON.stringify(node.outType)} (fail-closed) at ${path}.outType`);
  if (!nodeConstructsValue(node) && portableTypeHasValue(outType) && !nodeWirePassthrough(node))
    throw new PortabilityError(`${path}.outType`, `Portability Guard: an output type carrying the opaque wire value (${JSON.stringify(node.outType)}) must declare wirePassthrough:true \u2014 the flag is what tells a reader the result has opaque positions stored AS-IS (strict-typing-and-debox.md \xA7D4b; the compile path derives it from the same type in setNodeOutType) (fail-closed) at ${path}.outType`);
}
function requireStringComponent(v, path) {
  if (typeof v !== "string")
    throw new PortabilityError(path, `Portability Guard: 'component' must be a string catalog reference, not ${typeof v} (at ${path})`);
}
function assertPortablePorts(ports, path) {
  if (!ports || typeof ports !== "object" || Array.isArray(ports))
    throw new PortabilityError(path, `Portability Guard: ports must be an object (at ${path})`);
  for (const [k, v] of Object.entries(ports))
    assertPortableExpr(v, `${path}.${k}`);
}
function assertLeafSymbol(holder, path) {
  const sym = holder.leafSymbol;
  if (sym === void 0)
    return;
  if (typeof sym !== "string" || sym === "")
    throw new PortabilityError(`${path}.leafSymbol`, `Portability Guard: leafSymbol must be a non-empty string (the SPEC-fixed leaf transport symbol) or absent at ${path}.leafSymbol`);
}
function assertPortSchemaType(schema, path) {
  const t = schema?.type;
  if (typeof t !== "string" || !PORT_SCHEMA_TYPES.has(t))
    throw new PortabilityError(`${path}.type`, `Portability Guard: PortSchema 'type' must be a canonical KIND keyword (one of ${[...PORT_SCHEMA_TYPES].sort().join(" | ")}), got ${JSON.stringify(t)} at ${path}.type \u2014 a type outside the set is not "some other type", it is a port whose declared contract nothing can read (fail-closed). BC has no parser for non-canonical type strings (e.g. "arr<obj<...>>" or "string[]"): structure is declared NOT in 'type' but in the separate 'elemType' field using portable type notation (e.g. { type: "array", elemType: { obj: { email: "string", name: "string" } } })`);
  if (schema.elemType !== void 0 && !PORT_SCHEMA_ELEM_TYPES.has(t))
    throw new PortabilityError(`${path}.elemType`, `Portability Guard: 'elemType' is the element/struct type annotation of a ${[...PORT_SCHEMA_ELEM_TYPES].sort().join(" / ")} port and nothing reads it on a '${t}' port at ${path}.elemType (fail-closed)`);
}
function assertPortSchemas(holder, path) {
  const ps = holder.portSchemas;
  if (ps === void 0 || typeof ps !== "object" || ps === null || Array.isArray(ps))
    throw new PortabilityError(`${path}.portSchemas`, `Portability Guard: portSchemas is required (irVersion 2 carries the port type contract) and must be an object at ${path}.portSchemas`);
  const ports = holder.ports ?? {};
  for (const k of Object.keys(ports))
    if (!Object.hasOwn(ps, k))
      throw new PortabilityError(`${path}.portSchemas.${k}`, `Portability Guard: port '${k}' has no PortSchema (irVersion 2 requires every port's type contract) at ${path}.portSchemas.${k}`);
  for (const [k, schema] of Object.entries(ps)) {
    if (schema === null || typeof schema !== "object" || Array.isArray(schema))
      throw new PortabilityError(`${path}.portSchemas.${k}`, `Portability Guard: portSchemas['${k}'] must be a PortSchema object at ${path}.portSchemas.${k}`);
    assertPortSchemaType(schema, `${path}.portSchemas.${k}`);
    const et = schema.elemType;
    if (et !== void 0)
      assertPortableTypeNotation(et, `${path}.portSchemas.${k}.elemType`);
  }
}
function assertPortableExpr(node, path) {
  if (node === null || typeof node === "boolean" || typeof node === "string" || typeof node === "number")
    return;
  if (typeof node === "function")
    throw new PortabilityError(path, `Portability Guard: functions cannot be placed in IR (at ${path})`);
  if (Array.isArray(node)) {
    node.forEach((e, i) => assertPortableExpr(e, `${path}[${i}]`));
    return;
  }
  if (typeof node !== "object")
    throw new PortabilityError(path, `Portability Guard: invalid expression node at ${path}`);
  const keys2 = Object.keys(node);
  if (keys2.length === 1) {
    const op = keys2[0];
    if (!PORTABLE_EXPR_OPERATORS.has(op))
      throw new PortabilityError(path, `Portability Guard: unknown operator '${op}' (fail-closed) at ${path}`);
    if (op === "obj") {
      const arg = node[op];
      if (!arg || typeof arg !== "object" || Array.isArray(arg))
        throw new PortabilityError(`${path}.obj`, `Portability Guard: {obj: ...} expects an object (at ${path}.obj)`);
      for (const [k, v] of Object.entries(arg)) {
        if (k === FORBIDDEN_OBJECT_KEY || k.startsWith("\0"))
          throw new PortabilityError(`${path}.obj`, `Portability Guard: object key ${JSON.stringify(k)} is forbidden (fail-closed) at ${path}.obj`);
        assertPortableExpr(v, `${path}.obj.${k}`);
      }
      return;
    }
    if (op === "get" || op === "getOpt") {
      const args = node[op];
      if (!Array.isArray(args) || args.length !== 2 || typeof args[1] !== "string")
        throw new PortabilityError(path, `Portability Guard: ${op} expects [<expression>, <string-literal field name>] at ${path}`);
      assertPortableExpr(args[0], `${path}.${op}[0]`);
      return;
    }
    if (op === "fold") {
      const arg = node[op];
      const FOLD_KEYS2 = ["over", "init", "acc", "as", "step", "type"];
      if (!arg || typeof arg !== "object" || Array.isArray(arg))
        throw new PortabilityError(path, `Portability Guard: {fold: ...} expects an object at ${path}`);
      const fkeys = Object.keys(arg);
      if (fkeys.length !== FOLD_KEYS2.length || !FOLD_KEYS2.every((k) => Object.hasOwn(arg, k)))
        throw new PortabilityError(path, `Portability Guard: fold expects exactly the keys [${FOLD_KEYS2.join(", ")}], got [${fkeys.join(", ")}] at ${path}`);
      const f = arg;
      for (const k of ["acc", "as"])
        if (typeof f[k] !== "string")
          throw new PortabilityError(`${path}.fold.${k}`, `Portability Guard: fold '${k}' must be a binding-name string at ${path}.fold.${k}`);
      assertPortableTypeNotation(f.type, `${path}.fold.type`);
      for (const k of ["over", "init", "step"])
        assertPortableExpr(f[k], `${path}.fold.${k}`);
      return;
    }
    if (op === "let") {
      const arg = node[op];
      const LET_KEYS2 = ["as", "value", "type", "in"];
      if (!arg || typeof arg !== "object" || Array.isArray(arg))
        throw new PortabilityError(path, `Portability Guard: {let: ...} expects an object at ${path}`);
      const lkeys = Object.keys(arg);
      if (lkeys.length !== LET_KEYS2.length || !LET_KEYS2.every((k) => Object.hasOwn(arg, k)))
        throw new PortabilityError(path, `Portability Guard: let expects exactly the keys [${LET_KEYS2.join(", ")}], got [${lkeys.join(", ")}] at ${path}`);
      const l = arg;
      if (typeof l.as !== "string")
        throw new PortabilityError(`${path}.let.as`, `Portability Guard: let 'as' must be a binding-name string at ${path}.let.as`);
      assertPortableTypeNotation(l.type, `${path}.let.type`);
      for (const k of ["value", "in"])
        assertPortableExpr(l[k], `${path}.let.${k}`);
      return;
    }
    if (op === "reTest") {
      const args = node[op];
      if (!Array.isArray(args) || args.length !== 2 || typeof args[1] !== "string")
        throw new PortabilityError(path, `Portability Guard: reTest expects [<string expression>, <string-literal pattern>] at ${path}`);
      try {
        assertCanonicalRegex(args[1]);
      } catch (e) {
        if (e instanceof RegexDialectError)
          throw new PortabilityError(path, `Portability Guard: reTest pattern is not in the canonical regex dialect (${e.message}) at ${path}`);
        throw e;
      }
      assertPortableExpr(args[0], `${path}.reTest[0]`);
      return;
    }
    if (op === "failIf") {
      const args = node[op];
      if (!Array.isArray(args) || args.length !== 3 || typeof args[1] !== "string")
        throw new PortabilityError(path, `Portability Guard: failIf expects [<bool expression>, <string-literal reason>, <expression>] at ${path}`);
      assertPortableExpr(args[0], `${path}.failIf[0]`);
      assertPortableExpr(args[2], `${path}.failIf[2]`);
      return;
    }
    assertPortableExpr(node[op], `${path}.${op}`);
    return;
  }
  for (const [k, v] of Object.entries(node))
    assertPortableExpr(v, `${path}.${k}`);
}

// node_modules/behavior-contracts/dist/type-gate.js
var UntypedNodeError = class extends Error {
  code;
  constructor(message) {
    super(message);
    this.code = "UNTYPED_NODE";
    this.name = "UntypedNodeError";
  }
};
var ExprTypeError = class extends Error {
  code;
  constructor(message) {
    super(message);
    this.code = "BAD_OPERAND_TYPE";
    this.name = "ExprTypeError";
  }
};
var NodeTypeError = class extends Error {
  code;
  constructor(message) {
    super(message);
    this.code = "NODE_TYPE_MISMATCH";
    this.name = "NodeTypeError";
  }
};

// node_modules/behavior-contracts/dist/codec.js
function decodeValue(x) {
  if (x === null)
    return null;
  if (typeof x === "boolean" || typeof x === "string")
    return x;
  if (typeof x === "number") {
    return Number.isInteger(x) ? BigInt(x) : x;
  }
  if (Array.isArray(x))
    return x.map(decodeValue);
  if (typeof x === "object") {
    const o = x;
    const keys2 = Object.keys(o);
    if (keys2.length === 1) {
      if (keys2[0] === "int" && typeof o.int === "string")
        return BigInt(o.int);
      if (keys2[0] === "float" && typeof o.float === "number")
        return o.float;
      if (keys2[0] === "nan")
        return NaN;
      if (keys2[0] === "inf")
        return o.inf < 0 ? -Infinity : Infinity;
    }
    const out = {};
    for (const k of keys2) {
      if (k === FORBIDDEN_OBJECT_KEY || k.startsWith("\0"))
        throw new ExprFailure("FORBIDDEN_KEY", `object key ${JSON.stringify(k)} is forbidden (fail-closed)`);
      out[k] = decodeValue(o[k]);
    }
    return out;
  }
  throw new Error(`cannot decode value: ${String(x)}`);
}
function deepEquals(a, b) {
  if (a === null || b === null)
    return a === b;
  if (typeof a !== typeof b)
    return false;
  if (typeof a === "bigint" || typeof a === "string" || typeof a === "boolean")
    return a === b;
  if (typeof a === "number")
    return a === b || Number.isNaN(a) && Number.isNaN(b);
  if (Array.isArray(a)) {
    if (!Array.isArray(b) || a.length !== b.length)
      return false;
    return a.every((v, i) => deepEquals(v, b[i]));
  }
  if (Array.isArray(b))
    return false;
  const ka = Object.keys(a).sort();
  const kb = Object.keys(b).sort();
  if (ka.length !== kb.length || ka.some((k, i) => k !== kb[i]))
    return false;
  return ka.every((k) => deepEquals(a[k], b[k]));
}

// node_modules/behavior-contracts/dist/primitives.js
var primitives_exports = {};
__export(primitives_exports, {
  add: () => add,
  and: () => and,
  arr: () => arr,
  arrAppend: () => arrAppend,
  arrConcat: () => arrConcat,
  at: () => at,
  chars: () => chars,
  coalesce: () => coalesce,
  codePoint: () => codePoint,
  concat: () => concat,
  cond: () => cond,
  conformForbiddenKey: () => conformForbiddenKey,
  conformMissingProp: () => conformMissingProp,
  conformScalar: () => conformScalar,
  conformShapeFail: () => conformShapeFail,
  div: () => div,
  eq: () => eq,
  failIf: () => failIf,
  flat: () => flat,
  floatLit: () => floatLit,
  floor: () => floor,
  fold: () => fold,
  foldAppend: () => foldAppend,
  foldItems: () => foldItems,
  fromEntries: () => fromEntries,
  ge: () => ge,
  get: () => get,
  getOpt: () => getOpt,
  gt: () => gt,
  includes: () => includes,
  indexOf: () => indexOf,
  intLit: () => intLit,
  intOfJson: () => intOfJson,
  intToStr: () => intToStr,
  join: () => join,
  keys: () => keys,
  le: () => le,
  len: () => len,
  lt: () => lt,
  mapWithConcurrency: () => mapWithConcurrency,
  mod: () => mod,
  mul: () => mul,
  ne: () => ne,
  neg: () => neg,
  not: () => not,
  numberLit: () => numberLit,
  obj: () => obj,
  or: () => or,
  reTest: () => reTest,
  reTestPrepare: () => reTestPrepare,
  reTestPrepared: () => reTestPrepared,
  ref: () => ref,
  refOpt: () => refOpt,
  round: () => round,
  skipConnection: () => skipConnection,
  slBind: () => slBind,
  slCat: () => slCat,
  slField: () => slField,
  sortStr: () => sortStr,
  startsWith: () => startsWith,
  strLen: () => strLen,
  strSlice: () => strSlice,
  sub: () => sub,
  unproducedValue: () => unproducedValue2,
  wireArr: () => wireArr,
  wireBool: () => wireBool,
  wireFloat: () => wireFloat,
  wireInt: () => wireInt,
  wireOf: () => wireOf,
  wireStr: () => wireStr,
  wireType: () => wireType
});
function slTypeName(v) {
  if (v === null)
    return "null";
  if (typeof v === "bigint")
    return "int";
  if (typeof v === "number")
    return "float";
  if (Array.isArray(v))
    return "arr";
  return typeof v;
}
function slBind(scope, head) {
  if (!Object.prototype.hasOwnProperty.call(scope, head))
    throw new ExprFailure("UNKNOWN_BINDING", `unknown binding: ${head}`);
  return scope[head];
}
function slField(op, cur, seg) {
  if (cur === null) {
    if (op === "refOpt")
      return null;
    throw new ExprFailure("NULL_REF", `null intermediate at .${seg}\uFF08?. \u3092\u4F7F\u3046\uFF09`);
  }
  if (typeof cur !== "object" || Array.isArray(cur))
    throw new ExprFailure("TYPE_MISMATCH", `cannot access .${seg} on ${slTypeName(cur)}`);
  if (!Object.prototype.hasOwnProperty.call(cur, seg))
    throw new ExprFailure("MISSING_PROP", `missing property .${seg}`);
  return cur[seg];
}
function slCat(...parts) {
  for (const p of parts)
    if (typeof p !== "string")
      throw new ExprFailure("TYPE_MISMATCH", `concat: string \u306E\u307F\uFF08got ${slTypeName(p)}\u3002\u6570\u5024\u306E\u6697\u9ED9 toString \u306F\u5B58\u5728\u3057\u306A\u3044\uFF09`);
  return parts.join("");
}
function ref(path, scope) {
  return refCore(path, scope, false);
}
function refOpt(path, scope) {
  return refCore(path, scope, true);
}
function intLit(literal) {
  return intLitCore(literal);
}
function floatLit(n) {
  return floatLitCore(n);
}
function numberLit(n) {
  return numberLitCore(n);
}
function obj(entries) {
  return makeObjCore(entries);
}
function arr(elems) {
  return elems;
}
function add(a, b) {
  return arithCore("add", a, b);
}
function sub(a, b) {
  return arithCore("sub", a, b);
}
function mul(a, b) {
  return arithCore("mul", a, b);
}
function neg(a) {
  return negCore(a);
}
function div(a, b) {
  return divCore(a, b);
}
function mod(a, b) {
  return modCore(a, b);
}
function concat(parts) {
  return concatCore(parts);
}
function eq(a, b) {
  return eqNeCore("eq", a, b);
}
function ne(a, b) {
  return eqNeCore("ne", a, b);
}
function lt(a, b) {
  return compareCore("lt", a, b);
}
function le(a, b) {
  return compareCore("le", a, b);
}
function gt(a, b) {
  return compareCore("gt", a, b);
}
function ge(a, b) {
  return compareCore("ge", a, b);
}
function and(a, b) {
  if (!requireBoolCore(a(), "and"))
    return false;
  return requireBoolCore(b(), "and");
}
function or(a, b) {
  if (requireBoolCore(a(), "or"))
    return true;
  return requireBoolCore(b(), "or");
}
function not(a) {
  return !requireBoolCore(a, "not");
}
function coalesce(a, b) {
  const av = a();
  return av === null ? b() : av;
}
function cond(c, then, els) {
  return requireBoolCore(c(), "cond") ? then() : els();
}
function failIf(c, reason, rest) {
  return failIfCore(c(), reason, rest);
}
function len(a) {
  return lenCore(a);
}
function strLen(a) {
  return strLenCore(a);
}
function codePoint(a) {
  return codePointCore(a);
}
function intToStr(a) {
  return intToStrCore(a);
}
function floor(a) {
  return floorCore(a);
}
function round(a) {
  return roundCore(a);
}
function wireType(a) {
  return wireTypeCore(a);
}
function wireStr(a) {
  return wireStrCore(a);
}
function wireBool(a) {
  return wireBoolCore(a);
}
function wireInt(a) {
  return wireIntCore(a);
}
function wireFloat(a) {
  return wireFloatCore(a);
}
function wireArr(a) {
  return wireArrCore(a);
}
function wireOf(a) {
  return wireOfCore(a);
}
function chars(a) {
  return charsCore(a);
}
function startsWith(a, b) {
  return startsWithCore(a, b);
}
function indexOf(a, b) {
  return indexOfCore(a, b);
}
function strSlice(s, start, end) {
  return strSliceCore(s, start, end);
}
function reTest(s, pattern) {
  return reTestCore(s, reTestPattern(pattern));
}
function reTestPrepare(pattern) {
  try {
    return { pattern: reTestPattern(pattern), failure: null };
  } catch (e) {
    if (e instanceof ExprFailure)
      return { pattern: null, failure: e };
    throw e;
  }
}
function reTestPrepared(s, prepared) {
  if (prepared.pattern === null)
    throw prepared.failure;
  return reTestCore(s, prepared.pattern);
}
function arrConcat(parts) {
  return arrConcatCore(parts);
}
function flat(a) {
  return flatCore(a);
}
function includes(a, v) {
  return includesCore(a, v);
}
function join(a, sep) {
  return joinCore(a, sep);
}
function keys(m) {
  return keysCore(m);
}
function fromEntries(ks, vs) {
  return fromEntriesCore(ks, vs);
}
function sortStr(a) {
  return sortStrCore(a);
}
function at(c, k) {
  return atCore(c, k);
}
function get(e, key) {
  return getCore(e, key, false);
}
function getOpt(e, key) {
  return getCore(e, key, true);
}
function fold(init, over, step) {
  return foldCore(init, over, step);
}
function foldAppend(init, over, step) {
  return foldAppendCore(init, over, step);
}
function arrAppend(acc, parts) {
  arrAppendCore(acc, parts);
}
async function mapWithConcurrency(items, concurrency, worker) {
  const out = new Array(items.length);
  const limit = Math.max(1, Math.floor(concurrency));
  let next = 0;
  const runners = [];
  const runner = async () => {
    for (; ; ) {
      const i = next++;
      if (i >= items.length)
        return;
      out[i] = await worker(items[i], i);
    }
  };
  for (let k = 0; k < Math.min(limit, items.length); k++)
    runners.push(runner());
  await Promise.all(runners);
  return out;
}
function unproducedValue2(kind) {
  return unproducedValue(kind);
}
function skipConnection() {
  return unproducedValue("connection");
}
export {
  BehaviorFailure,
  CanonicalFailure,
  ELEMENT_POLICY_KINDS,
  ENVELOPE_SPEC_VERSION,
  ERROR_KINDS,
  EnvelopeFailure,
  ExprFailure,
  ExprTypeError,
  FORBIDDEN_OBJECT_KEY,
  NodeTypeError,
  OPERATOR_TYPE_SIGNATURES,
  POLICY_KINDS,
  PORTABLE_EXPR_OPERATORS,
  PORTABLE_SCALAR_TYPES,
  PlanFailure,
  PortabilityError,
  ProvenanceError,
  RELATION_KINDS,
  SPEC_VERSIONS,
  TemplateFailure,
  UntypedNodeError,
  add,
  and,
  arr,
  arrAppend,
  arrConcat,
  assertCompiled,
  assertPortable,
  assertPortableComponentGraph,
  assertPortableTypeNotation,
  at,
  canonicalJson,
  canonicalValue,
  chars,
  cmpCodePoints,
  coalesce,
  codePoint,
  primitives_exports as codegenPrimitives,
  concat,
  cond,
  conformForbiddenKey,
  conformMissingProp,
  conformResultToOutType,
  conformScalar,
  conformShapeFail,
  decodeValue,
  deepEquals,
  div,
  encodeValue,
  eq,
  evaluate as evaluateExpression,
  failIf,
  fanoutDedupDrop,
  finalTree,
  fingerprintComponentGraph2 as fingerprintComponentGraph,
  flat,
  floatLit,
  floor,
  fold,
  foldAppend,
  foldItems,
  fromEntries,
  ge,
  get,
  getOpt,
  gt,
  includes,
  indexOf,
  intLit,
  intOfJson,
  intToStr,
  isValueOperator,
  join,
  keys,
  le,
  len,
  loadCompiledIR,
  lt,
  mapWithConcurrency,
  materializeAbsentOpt,
  mod,
  mul,
  ne,
  neg,
  not,
  numberLit,
  obj,
  operatorSignature,
  or,
  portableTypeNotation,
  pyFloatRepr,
  reTest,
  reTestPrepare,
  reTestPrepared,
  ref,
  refOpt,
  renderTemplate,
  resolveOperatorResult,
  resolvePartial,
  round,
  runBehavior,
  runBehaviorAsync,
  runPlan,
  runPlanAsync,
  skipConnection,
  slBind,
  slCat,
  slField,
  sortStr,
  startsWith,
  strLen,
  strSlice,
  sub,
  unproducedValue2 as unproducedValue,
  validateEnvelope,
  wireArr,
  wireBool,
  wireFloat,
  wireInt,
  wireOf,
  wireStr,
  wireType
};
