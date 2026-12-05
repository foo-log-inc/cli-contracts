import { behavior, type Int } from "behavior-contracts";

// The behaviors of a generated command line program, declared once and
// generated into the runtime of each language (`bc generate`, `npm run
// bc:generate`). A behavior is a pure function: it reads and writes no stream,
// starts no process and reads no clock. Everything a contract alone decides is
// computed when the program is generated and passed in as an input value.
//
// Lengths and characters are Unicode code points in every language.

/** The edit distance rows of the two previous candidate characters, and the number of candidate characters read. */
interface Rows {
  prev2: Int[];
  prev: Int[];
  read: Int;
}

/** The best distance found so far and the candidates at that distance. */
interface Best {
  distance: Int;
  similar: string[];
}

/** A candidate with its edit distance from the word. */
interface Scored {
  name: string;
  size: Int;
  distance: Int;
}

export class CliProgram {
  /**
   * The "(Did you mean ...?)" of an unknown option or command, by the rules of
   * commander 14 (lib/suggestSimilar.js): the candidates whose edit distance
   * from the word is smallest and at most 3, and whose similarity is above 0.4.
   *
   * `candidates` are in the order the program's generator sorted them (by
   * `Intl.Collator`, the order `String.prototype.localeCompare` gives), so the
   * ones that remain are listed in that order. Returns "" when none is similar.
   */
  @behavior
  static suggestSimilar(word: string, candidates: string[]): string {
    const searchingOptions = word.startsWith("--");
    const wordChars: string[] = [...(searchingOptions ? word.slice(2) : word)];
    const unique: string[] = candidates.reduce<string[]>((acc, c) => (acc.includes(c) ? acc : [...acc, c]), []);
    const names: string[] = unique.map((c) => (searchingOptions ? c.slice(2) : c));
    const scored: Scored[] = names.reduce<Scored[]>(
      (acc, c) => [
        ...acc,
        { name: c, size: [...c].length as Int, distance: this._editDistance(wordChars, [...c]) },
      ],
      [],
    );
    const init: Best = { distance: 3 as Int, similar: [] };
    const best: Best = scored.reduce<Best>(
      (acc, s) =>
        s.size > 1 && 5 * (this._max(wordChars.length as Int, s.size) - s.distance) > 2 * this._max(wordChars.length as Int, s.size)
          ? s.distance < acc.distance
            ? { distance: s.distance, similar: [s.name] }
            : s.distance === acc.distance
              ? { distance: acc.distance, similar: [...acc.similar, s.name] }
              : acc
          : acc,
      init,
    );
    const shown: string[] = best.similar.map((c) => (searchingOptions ? "--" + c : c));
    return shown.length > 1
      ? "\n(Did you mean one of " + shown.join(", ") + "?)"
      : shown.length === 1
        ? "\n(Did you mean " + (shown[0] ?? "") + "?)"
        : "";
  }

  /** The larger of two integers. */
  private static _max(a: Int, b: Int): Int {
    return a > b ? a : b;
  }

  /** The smaller of two integers. */
  private static _min2(a: Int, b: Int): Int {
    return a < b ? a : b;
  }

  /**
   * The Damerau-Levenshtein distance (adjacent transposition counts one) of
   * commander's editDistance, over code points. Rows are indexed by the
   * candidate's characters, the cells of a row by the word's.
   */
  private static _editDistance(a: string[], b: string[]): Int {
    return a.length - b.length > 3 || b.length - a.length > 3
      ? this._max(a.length as Int, b.length as Int)
      : (b.reduce<Rows>(
          (st, bj) => ({
            prev2: st.prev,
            prev: a.reduce<Int[]>(
              (row, ai) => [
                ...row,
                this._min2(
                  this._min2(
                    ((st.prev[row.length] ?? 0) + 1) as Int,
                    ((row[row.length - 1] ?? 0) + 1) as Int,
                  ),
                  this._min2(
                    ((st.prev[row.length - 1] ?? 0) + ((ai === bj ? 0 : 1) as Int)) as Int,
                    row.length > 1 && st.read > 0 && ai === (b[st.read - 1] ?? "") && (a[row.length - 2] ?? "") === bj
                      ? (((st.prev2[row.length - 2] ?? 0) + 1) as Int)
                      : (1000000 as Int),
                  ),
                ),
              ],
              [(st.read + 1) as Int],
            ),
            read: (st.read + 1) as Int,
          }),
          {
            prev2: [],
            prev: a.reduce<Int[]>((acc, _x) => [...acc, acc.length as Int], [0 as Int]),
            read: 0 as Int,
          },
        ).prev[a.length] ?? 0);
  }
}
