import type { CharRange, PatternSpec, PatternState } from "../bc/cli-program.js";

// The `pattern` of a schema (a regular expression of ECMA-262, matched over
// code points as with the `u` flag) compiled, when the program is generated,
// into the automaton the CliProgram behaviors run (`PatternSpec`,
// src/behaviors/cli-program.ts). The program of every language matches a value
// with the same automaton, so the languages' regular expression engines, which
// differ, take no part in it.
//
// A pattern may use characters and escapes of characters, `.`, classes (with
// ranges, `\d \D \w \W \s \S` and negation), groups (capturing, named and
// `(?:`), alternation, the quantifiers (greedy or lazy, which a test does not
// tell apart) and the assertions `^` and `$`. The generation fails for the
// rest: back references, lookaround, `\b \B`, `\p{…}`, and lone surrogates.

/** Why a pattern cannot be compiled. */
export class PatternError extends Error {}

/** The largest number a quantifier may give, and the most states an automaton may have. */
const MAX_REPEAT = 1000;
const MAX_STATES = 20000;
const MAX_CODE_POINT = 0x10ffff;

/** Code point ranges, sorted and apart. */
type Ranges = Array<[number, number]>;

type Node =
  | { kind: "empty" }
  | { kind: "set"; ranges: Ranges; negate: boolean }
  | { kind: "seq"; items: Node[] }
  | { kind: "alt"; items: Node[] }
  | { kind: "repeat"; item: Node; min: number; max: number | null }
  | { kind: "start" }
  | { kind: "end" };

function normalized(ranges: Ranges): Ranges {
  const sorted = [...ranges].sort((a, b) => a[0] - b[0]);
  const out: Ranges = [];
  for (const [lo, hi] of sorted) {
    const last = out[out.length - 1];
    if (last && lo <= last[1] + 1) last[1] = Math.max(last[1], hi);
    else out.push([lo, hi]);
  }
  return out;
}

function complement(ranges: Ranges): Ranges {
  const out: Ranges = [];
  let next = 0;
  for (const [lo, hi] of normalized(ranges)) {
    if (lo > next) out.push([next, lo - 1]);
    next = hi + 1;
  }
  if (next <= MAX_CODE_POINT) out.push([next, MAX_CODE_POINT]);
  return out;
}

const DIGIT: Ranges = [[0x30, 0x39]];
const WORD: Ranges = [[0x30, 0x39], [0x41, 0x5a], [0x5f, 0x5f], [0x61, 0x7a]];
/** ECMA-262's WhiteSpace and LineTerminator. */
const SPACE: Ranges = normalized([
  [0x09, 0x0d], [0x20, 0x20], [0xa0, 0xa0], [0x1680, 0x1680], [0x2000, 0x200a],
  [0x2028, 0x2029], [0x202f, 0x202f], [0x205f, 0x205f], [0x3000, 0x3000], [0xfeff, 0xfeff],
]);
/** What `.` does not read: the line terminators. */
const LINE_TERMINATORS: Ranges = [[0x0a, 0x0a], [0x0d, 0x0d], [0x2028, 0x2029]];

/** The characters `\` makes literal in a pattern (SyntaxCharacter and `/`). */
const SYNTAX = new Set([..."^$\\.*+?()[]{}|/"]);
const CONTROL_ESCAPES: Record<string, number> = { n: 0x0a, t: 0x09, r: 0x0d, f: 0x0c, v: 0x0b };

/** The class escapes `\d \D \w \W \s \S` as ranges; undefined for another letter. */
function classEscape(c: string): Ranges | undefined {
  switch (c) {
    case "d": return DIGIT;
    case "D": return complement(DIGIT);
    case "w": return WORD;
    case "W": return complement(WORD);
    case "s": return SPACE;
    case "S": return complement(SPACE);
    default: return undefined;
  }
}

function isHex(c: string | undefined): boolean {
  return c !== undefined && /^[0-9A-Fa-f]$/.test(c);
}

class Parser {
  private pos = 0;
  private readonly chars: string[];

  constructor(private readonly source: string) {
    this.chars = [...source];
  }

  parse(): Node {
    const node = this.alternation();
    if (this.pos < this.chars.length) this.fail(`unexpected '${this.chars[this.pos]}'`);
    return node;
  }

  private fail(reason: string): never {
    throw new PatternError(`${reason} at position ${this.pos}`);
  }

  private peek(offset = 0): string | undefined {
    return this.chars[this.pos + offset];
  }

  private take(): string {
    const c = this.chars[this.pos];
    if (c === undefined) this.fail("the pattern ends early");
    this.pos++;
    return c;
  }

  private alternation(): Node {
    const items = [this.sequence()];
    while (this.peek() === "|") {
      this.pos++;
      items.push(this.sequence());
    }
    return items.length === 1 ? items[0]! : { kind: "alt", items };
  }

  private sequence(): Node {
    const items: Node[] = [];
    while (this.pos < this.chars.length && this.peek() !== "|" && this.peek() !== ")") items.push(this.term());
    return items.length === 1 ? items[0]! : items.length === 0 ? { kind: "empty" } : { kind: "seq", items };
  }

  private term(): Node {
    const c = this.peek();
    if (c === "^" || c === "$") {
      this.pos++;
      if (this.quantifierAhead()) this.fail(`'${c}' cannot be repeated`);
      return { kind: c === "^" ? "start" : "end" };
    }
    return this.quantified(this.atom());
  }

  private quantifierAhead(): boolean {
    const c = this.peek();
    return c === "*" || c === "+" || c === "?" || (c === "{" && this.braceQuantifier() !== undefined);
  }

  /** The `{n}`, `{n,}` or `{n,m}` at the position, with the number of characters it takes; undefined when there is none. */
  private braceQuantifier(): { min: number; max: number | null; length: number } | undefined {
    const m = /^\{(\d+)(,(\d*))?\}/.exec(this.chars.slice(this.pos, this.pos + 24).join(""));
    if (!m) return undefined;
    const min = Number(m[1]);
    const max = m[2] === undefined ? min : m[3] === "" ? null : Number(m[3]);
    return { min, max, length: m[0].length };
  }

  private quantified(item: Node): Node {
    let min: number;
    let max: number | null;
    const c = this.peek();
    if (c === "*" || c === "+" || c === "?") {
      this.pos++;
      [min, max] = c === "*" ? [0, null] : c === "+" ? [1, null] : [0, 1];
    } else if (c === "{") {
      const q = this.braceQuantifier();
      if (!q) this.fail("a lone '{'");
      this.pos += q.length;
      ({ min, max } = q);
      if (min > MAX_REPEAT || (max !== null && max > MAX_REPEAT)) this.fail(`a quantifier above ${MAX_REPEAT}`);
      if (max !== null && min > max) this.fail("a quantifier whose minimum is above its maximum");
    } else {
      return item;
    }
    // A lazy quantifier matches the same values as a greedy one.
    if (this.peek() === "?") this.pos++;
    if (this.quantifierAhead()) this.fail("a quantifier repeated");
    return { kind: "repeat", item, min, max };
  }

  private atom(): Node {
    const c = this.take();
    switch (c) {
      case "(":
        return this.group();
      case "[":
        return this.charClass();
      case ".":
        return { kind: "set", ranges: LINE_TERMINATORS, negate: true };
      case "\\":
        return this.atomEscape();
      case ")":
      case "]":
      case "{":
      case "}":
      case "*":
      case "+":
      case "?":
        this.pos--;
        return this.fail(`a lone '${c}'`);
      default:
        return this.literal(c.codePointAt(0)!);
    }
  }

  private literal(cp: number): Node {
    if (cp >= 0xd800 && cp <= 0xdfff) this.fail("a lone surrogate");
    return { kind: "set", ranges: [[cp, cp]], negate: false };
  }

  private group(): Node {
    if (this.peek() === "?") {
      const next = this.peek(1);
      if (next === ":") {
        this.pos += 2;
      } else if (next === "<" && this.peek(2) !== "=" && this.peek(2) !== "!") {
        // A named group matches what a group does.
        const close = this.chars.indexOf(">", this.pos);
        if (close < 0) this.fail("a group name without '>'");
        this.pos = close + 1;
      } else {
        this.fail("a lookahead or lookbehind");
      }
    }
    const inner = this.alternation();
    if (this.peek() !== ")") this.fail("a group without ')'");
    this.pos++;
    return inner;
  }

  private atomEscape(): Node {
    const c = this.take();
    const cls = classEscape(c);
    if (cls) return { kind: "set", ranges: cls, negate: false };
    if (c === "b" || c === "B") this.fail(`the assertion '\\${c}'`);
    if (c === "k" || /^[1-9]$/.test(c)) this.fail("a back reference");
    return this.literal(this.characterEscape(c, false));
  }

  /** The code point of the escape whose first character (after `\`) is `c`. */
  private characterEscape(c: string, inClass: boolean): number {
    if (c in CONTROL_ESCAPES) return CONTROL_ESCAPES[c]!;
    if (c === "0") {
      if (/^[0-9]$/.test(this.peek() ?? "")) this.fail("an octal escape");
      return 0;
    }
    if (c === "c") {
      const letter = this.peek();
      if (letter === undefined || !/^[A-Za-z]$/.test(letter)) this.fail("'\\c' without a letter");
      this.pos++;
      return letter.codePointAt(0)! % 32;
    }
    if (c === "x") {
      if (!isHex(this.peek()) || !isHex(this.peek(1))) this.fail("'\\x' without two hexadecimal digits");
      const cp = parseInt(this.take() + this.take(), 16);
      return cp;
    }
    if (c === "u") return this.unicodeEscape();
    if (c === "p" || c === "P") this.fail("a property escape");
    if (SYNTAX.has(c) || (inClass && c === "-")) return c.codePointAt(0)!;
    return this.fail(`the escape '\\${c}'`);
  }

  /** `\uXXXX` (a surrogate pair of two of them is one code point) or `\u{X…}`. */
  private unicodeEscape(): number {
    if (this.peek() === "{") {
      const close = this.chars.indexOf("}", this.pos);
      const digits = close < 0 ? "" : this.chars.slice(this.pos + 1, close).join("");
      if (!/^[0-9A-Fa-f]+$/.test(digits) || parseInt(digits, 16) > MAX_CODE_POINT) this.fail("an invalid '\\u{…}'");
      this.pos = close + 1;
      return parseInt(digits, 16);
    }
    const four = (): number => {
      const digits = this.chars.slice(this.pos, this.pos + 4).join("");
      if (!/^[0-9A-Fa-f]{4}$/.test(digits)) this.fail("'\\u' without four hexadecimal digits");
      this.pos += 4;
      return parseInt(digits, 16);
    };
    const high = four();
    if (high >= 0xd800 && high <= 0xdbff && this.peek() === "\\" && this.peek(1) === "u") {
      const at = this.pos;
      this.pos += 2;
      if (this.peek() !== "{") {
        const low = four();
        if (low >= 0xdc00 && low <= 0xdfff) return 0x10000 + ((high - 0xd800) << 10) + (low - 0xdc00);
      }
      this.pos = at;
    }
    return high;
  }

  private charClass(): Node {
    const negate = this.peek() === "^";
    if (negate) this.pos++;
    const ranges: Ranges = [];
    while (this.peek() !== "]") {
      if (this.pos >= this.chars.length) this.fail("a class without ']'");
      const lo = this.classAtom();
      if (this.peek() === "-" && this.peek(1) !== "]" && this.peek(1) !== undefined) {
        this.pos++;
        const hi = this.classAtom();
        if (typeof lo !== "number" || typeof hi !== "number") this.fail("a range of a class escape");
        if (lo > hi) this.fail("a range out of order");
        ranges.push([lo, hi]);
      } else if (typeof lo === "number") {
        ranges.push([lo, lo]);
      } else {
        ranges.push(...lo);
      }
    }
    this.pos++;
    return { kind: "set", ranges: normalized(ranges), negate };
  }

  /** A character of a class (its code point), or a class escape (its ranges). */
  private classAtom(): number | Ranges {
    const c = this.take();
    if (c !== "\\") {
      const cp = c.codePointAt(0)!;
      if (cp >= 0xd800 && cp <= 0xdfff) this.fail("a lone surrogate");
      return cp;
    }
    const e = this.take();
    const cls = classEscape(e);
    if (cls) return cls;
    if (e === "b") return 0x08;
    if (e === "B" || e === "k" || /^[1-9]$/.test(e)) this.fail(`the escape '\\${e}' in a class`);
    const cp = this.characterEscape(e, true);
    if (cp >= 0xd800 && cp <= 0xdfff) this.fail("a lone surrogate");
    return cp;
  }
}

// The automaton: Thompson's construction, built from the end, then its states
// that read a code point with, for each, the states reached without reading
// one (the assertions `^` and `$` pass only at the start and at the end).

type NfaNode =
  | { kind: "read"; ranges: Ranges; negate: boolean; out: number }
  | { kind: "split"; outs: number[] }
  | { kind: "start"; out: number }
  | { kind: "end"; out: number }
  | { kind: "match" };

class Builder {
  readonly nodes: NfaNode[] = [{ kind: "match" }];

  private add(node: NfaNode): number {
    if (this.nodes.length >= MAX_STATES) throw new PatternError(`the pattern needs more than ${MAX_STATES} states`);
    this.nodes.push(node);
    return this.nodes.length - 1;
  }

  /** The state that matches `node` and goes on to `next`. */
  build(node: Node, next: number): number {
    switch (node.kind) {
      case "empty":
        return next;
      case "set":
        return this.add({ kind: "read", ranges: node.ranges, negate: node.negate, out: next });
      case "seq":
        return node.items.reduceRight((out, item) => this.build(item, out), next);
      case "alt":
        return this.add({ kind: "split", outs: node.items.map((item) => this.build(item, next)) });
      case "start":
      case "end":
        return this.add({ kind: node.kind, out: next });
      case "repeat": {
        let tail = next;
        if (node.max === null) {
          const loop = this.add({ kind: "split", outs: [] });
          (this.nodes[loop] as { outs: number[] }).outs = [this.build(node.item, loop), next];
          tail = loop;
        } else {
          // `x{0,k}` as `(x(x(…)?)?)?`: once a copy is skipped, so are the rest.
          for (let i = node.min; i < node.max; i++) tail = this.add({ kind: "split", outs: [this.build(node.item, tail), next] });
        }
        for (let i = 0; i < node.min; i++) tail = this.build(node.item, tail);
        return tail;
      }
    }
  }
}

/**
 * Compiles a pattern. Throws a PatternError for one that uses what the
 * generated program does not match (see the top of this file).
 */
export function compilePattern(source: string): PatternSpec {
  const builder = new Builder();
  const entry = builder.build(new Parser(source).parse(), 0);
  const { nodes } = builder;

  const reads = nodes.flatMap((n, i) => (n.kind === "read" ? [i] : []));
  const index = new Map(reads.map((node, i) => [node, i]));
  const accept = reads.length;

  /** The states that read a code point (as indexes of `reads`, and `accept` for the match) reached from `from` without reading one. */
  const closure = (from: number, atStart: boolean, atEnd: boolean): bigint[] => {
    const seen = new Set<number>();
    const found = new Set<number>();
    const stack = [from];
    while (stack.length > 0) {
      const at = stack.pop()!;
      if (seen.has(at)) continue;
      seen.add(at);
      const node = nodes[at]!;
      switch (node.kind) {
        case "read":
          found.add(index.get(at)!);
          break;
        case "match":
          found.add(accept);
          break;
        case "split":
          stack.push(...node.outs);
          break;
        case "start":
          if (atStart) stack.push(node.out);
          break;
        case "end":
          if (atEnd) stack.push(node.out);
          break;
      }
    }
    return [...found].sort((a, b) => a - b).map(BigInt);
  };

  const char = (cp: number): string => String.fromCodePoint(cp);
  const states: PatternState[] = reads.map((at) => {
    const node = nodes[at] as Extract<NfaNode, { kind: "read" }>;
    return {
      ranges: node.ranges.map(([lo, hi]): CharRange => ({ lo: char(lo), hi: char(hi) })),
      negate: node.negate,
      next: closure(node.out, false, false),
      nextAtEnd: closure(node.out, false, true),
    };
  });
  return {
    source,
    states,
    accept: BigInt(accept),
    first: closure(entry, true, false),
    firstEmpty: closure(entry, true, true),
    later: closure(entry, false, false),
    laterAtEnd: closure(entry, false, true),
  };
}
