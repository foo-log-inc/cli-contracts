# Changelog

## 0.38.5（2026-12-30）

- この版の後、Go と PHP の新しい版は社外からは取得できなくなります。npm・PyPI・crates.io の版は、今までどおり取得できます。生成する program の内容は、版の番号のほかは変わりません。

## 0.38.4（2026-12-30）

- `ssot-contracts` を 0.22.0 に更新した。生成する program(5 言語)の内容は、版の番号のほかは変わらない。
- custom template の描画は、handlebars.js 4.7.10 の結果に合わせた。`{{#with this}}` のように外側と同じ値のブロックは `../` の段に数えないため、`../../` で外側を読む template は値が空になる場合がある。`{{#each this as |row|}}` のように名前を付けて参照する。

## 0.38.3（2026-12-30）

- **動きが替わります**: `cli-contracts test` は、試験ケースのファイルに宣言の無い欄が在ると、ファイル名と欄の名前を出して誤りで終わります（これまでは黙って無視しました）。直し方: 欄の名前の綴りを直すか、その欄を消してください。宣言の欄は README の「Contract Tests」にあります。

## 0.38.2（2026-12-30）

- `cli-contracts test` の試験ケースに `argv`（文字列の list）を足した。`args`・`options` の代わりに、実行 profile の command の後ろへ書いたとおりの引数（command の path を含む）を渡す。同時には書けない。

## 0.38.1（2026-12-29）

- 契約の最上位に `program` を足した。どちらの設定も、書かなければ生成する program の動きは変わらない。5 言語とも同じ動きになる。
  - `repeated_options: reject`: 1 つの値を取る option を 2 回以上指定した呼び出しを、引数の誤りとして断る（`code` は `commander.repeatedOption`）。書かなければ、これまでどおり後の値を使う。`repeatable` の option と、値を取らない option は対象外。
  - `builtin_extract: false`: 組み込みの `extract` を付けない。
  - `diff` は、この 2 つを足した契約を互換性の無い変更として報告する。
- 生成する program の組み込みの `extract` は、契約に無い command ID を指定すると、引数の誤りとして断る（foo-log-inc/cli-contracts#234（組み込みの extract が、契約に無い command ID でも終了コード 0 で終わる））。以前は、その ID を無視して終了コード 0 で終わっていた。
- 生成した TypeScript の program は、大きいヘルプをパイプへ全部出力してから終わる（foo-log-inc/cli-contracts#242（長いヘルプが、パイプへ出力すると途中で切れる））。
- 引数を宣言するコマンドが無い契約から生成した Go の program が、gofmt の整形と一致するようにした。

## 0.38.0（2026-12-28）

- ssot-contracts を 0.21.32、behavior-contracts を 0.13.36 に更新し、生成物を作り直した。
- PHP の runtime の公開の method の引数と戻り値の型を、`mixed` から具体の型（`array`・`\stdClass` など）に変えた。宣言と違う型の値を渡すと `TypeError` になる。
- markdown の生成物の先頭、TypeScript の生成先へコピーする runtime（`program-runtime.ts`・`program-parser.ts`・`policy-leaf.ts`・`cli-argv.ts`・`bc/`）、Rust の runtime の `cli_parser.rs`・`cli_program.rs` などに、生成の印（generated と do not edit を含む 1 行）を付けた。更新後は再生成で差分が出る。
- 生成する program は、未知のコマンド・option の誤りに、宣言された名前の候補を 5 言語とも添える（例 `error: unknown command` と `(Did you mean lint?)`）。打った語と値は書かない。誤りの文と、どれを近いとするかは、各言語の解析ライブラリの基準による。
- 実行時の依存から `handlebars` を外した。
- 生成する TypeScript の program と cli-contracts 自身は、引数の解析を生成物の `program-parser.ts` で行い、commander を使わない。生成し直した後、アプリの依存から `commander` を外してよい。生成物の実行には Node.js 22 以上を使う。`createProgram` の使い方、handler に渡す値、契約の検査、終了値、`onUsageError` に渡す `code`（`commander.` で始まる）と `message`（上の候補を除く）、help と version の出力は変わらない（commander 14.0.3 と比較）。
- 次の 3 つの契約では、以前の生成物と結果が異なり、契約のとおりになる。`value_name` が `...` で終わる option は、位置引数を宣言するコマンドの option と、子コマンドを持つ段で受ける global option（子コマンドの名前より前に置いた物など）では、1 回の指定につき 1 つの値を取る（それ以外で、コマンド自身の option と、`repeatable` を指定した global option では、以前の生成物と同じく、次の option の手前までの続く値も取り、配列で渡る）。JavaScript のオブジェクトの組み込みのプロパティと同名の `repeatable` の option は、値を指定の順に集める（foo-log-inc/cli-contracts#235（生成した TypeScript の program が、value_name が ... で終わる option に後続の位置引数を取り込む））。既定の action の名前と同じ名前の子コマンドを宣言した契約は、起動時に失敗せず、宣言した子コマンドを実行する。
- `schema.type` が `array` で `repeatable: true` の無い option と、`variadic: true` の無い引数を、契約の誤りにした（`option-value-type`・`argument-value-type`）。command wrapper が配列をカンマでつないだ 1 つの値で渡し、program の handler で元の配列に戻せなかった。`type: object` の option・引数と、`repeatable: true` の option で `items` の型が `array`・`object` の物も、値を戻せないので誤りにする（command wrapper が `[object Object]` などの文字を渡していた）。`validate` と `generate` が、直す場所を示して止まる。`$ref` の先の schema は見ない。
  移行: 複数の値を取る option には `repeatable: true`、引数には `variadic: true` を足す。handler の型は、カンマを含む 1 つの文字列から文字列の配列になる。1 つの値だけを取る物は `schema` を `type: string` などにする。JSON を受け取る物は `type: string` とし、呼び出す側で JSON の文字列にして渡す。
- 位置引数の無いコマンドで、`value_name` が `...` で終わり `repeatable` を指定しない option（`schema.type` が `array` でない物）について、生成する TypeScript の handler の型を、実際に渡る値と同じ `string[]` に直した（以前は `string`）。既定値も配列で渡す。global option は、`repeatable` を指定しない限り、どこに置いても 1 つの値を文字列で渡す（foo-log-inc/cli-contracts#240）。
  移行: 生成し直した後、この option を `string` として扱う handler と、型の誤りを `@ts-expect-error` で抑えた行は型の検査で止まるので、`string[]` として扱う形に直す。`as unknown as string[]` のような型の打ち消しはそのままでも通り、外してよい。`as string[]` も通る。`repeatable` を指定しない global option に続けて複数の値を渡していた場合（例 `run --tag a b`）は引数の誤りになるので、契約に `repeatable: true` を指定する。
- 生成する Rust の command wrapper が、`$ref` の先の配列や object を値に取る option などで rustc と clippy の警告を出さないようにした（`-D warnings` で止まっていた）。CLI に渡す引数は変わらない。

## 0.37.21（2026-12-23）

- 公開ライブラリに必要なコードを組み込み、利用側での ssot-contracts と behavior-contracts のインストールを不要にした。配布物から source map と内部用の型宣言を除いた。

## 0.37.20（2026-12-23）

### 破壊的変更

- 正規表現の文字範囲の両端を文字列から整数のコードポイントに変更した。生成物と runtime は同じ版で使い、更新時に再生成が必要になる。

### 修正

- TypeScript で正規表現の文字範囲をコードポイント順に判定する。例えば `^[\uE000-\u{10000}]$` は、正規表現の `u` フラグを指定した場合と同じく U+10000 に一致する。

### 内部変更

- behavior-contracts を 0.13.32、ssot-contracts を 0.21.29 に更新した。数値の符号、整数部、小数部、指数と形式の妥当性を一度の走査で求める。

## 0.37.19（2026-12-22）

### 破壊的変更

- TypeScript は commander 14.0.3 以上の 14 系または 15 系、Go は Cobra、Rust は clap、Python は標準の argparse、PHP は Symfony Console を使用する。構文、help、診断文は各ライブラリに従い、分類できない構文エラーは `commander.usageError` に統合する。
- 空の path に対する隠しコマンド名は TypeScript 固有の挙動となる。他の言語では、例えば `fmt format a.go` の `format` は先頭のファイル名として扱う。
- 生成器と各言語の runtime を揃えて再生成する。TypeScript は生成先で commander が必要になる。`runtimeImport` と従来の `bc/bc-runtime/` のコピーは不要になる。Rust の最小対応版は 1.85。
- Go の親子同名 flag は子の前に指定しても子に渡る。負数の指定と help の呼び出し方は [構文の互換性](README.md#構文の互換性) を参照。

### 修正

- global option と組み込みの `extract` で名前や別名が重なる場合、`extract` の後では子の option を優先する。親の `-a` が値を取る場合も `extract -a --format json` は全コマンドを JSON で返す。
- 組み込みの `extract` と別名だけが重なる global option（例 `-F, --fmt`）は、長い名前も `extract` の前に置く。TypeScript では `extract other --fmt x` は `commander.unknownOption` になるため、`--fmt x extract other` と指定する。
- global option が `-h` を使う場合、子コマンドの help にも `--help` だけを表示し、`-h` を help の別名として表示しない。

### 内部変更

- ssot-contracts を 0.21.27 に更新し、CLI 文書と JSON Schema の表を生成する契約を TypeScript で直接実行できるようにした。ssot-contracts は behavior-contracts 0.13.30 を使用し、Go・Rust・Python・PHP の runtime 生成には引き続き 0.13.29 を使用する。TypeScript の runtime は宣言から直接実行用のコードを生成する。

## 0.37.18（2026-12-22）

### 破壊的変更

- ssot-contracts を 0.21.26 に更新した。YAML の明示キー（`?`）は `yaml-error` になる。通常の `key: value` に書き換える。

### 修正

- YAML の引用値や anchor に続くコメントと、字下げのない列の読み取りを修正した。

## 0.37.17（2026-12-22）

### 挙動の変更

- パッケージに含める Contract と Renderer Contract の id を、名前空間 `foo.log.contracts` の下に移した（foo-log-inc/ssot-contracts#141（foolog の側の Contract の id を名前空間 foo.log.contracts.<名前> に揃える））。
  - Contract: `cli.document`・`cli.document-local`・`cli.command`・`cli.config`・`cli.slot`・`cli.markdown-options`・`cli.memory-ref`・`cli.reference-view`・`cli.schema-table` は `foo.log.contracts.cli.<名前>` になる（例: `cli.document` は `foo.log.contracts.cli.document`）。
  - Renderer Contract: `cli-reference`・`option-lists`・`custom` は `foo.log.contracts.<名前>` になる。
  - パッケージの `contracts/`・`renderers/` を ssot-contracts から旧 id で参照している設定（`contract:`・`extends:`・`--contract`・Renderer の入力の `$ref`）は、新しい id に書き替える。生成した Behavior のファイル名（`dist/generated/behaviors/<id>@<版>.js`）も新しい id になる。cli-contracts の command の引数・option・終了コードは変わらない。
- `cli-contracts agents` の出力と、LLM の command が agent-contracts-runtime に渡す DSL に、`dsl/` で宣言済みの guardrails・guardrail_policies と artifact `ssot-contracts-definitions` が含まれるようになった（foo-log-inc/cli-contracts#199（公開の src/generated/dsl が dsl/ より古く guardrails が runtime に渡らず、CI の生成物の検査もこのずれを検知しない））。

### 修正

- `check-reference` が、effects を宣言した command（command か option の effects）について、`validate` が非推奨とする `x-agent.sideEffectNote` を推奨の項目として LLM への入力に入れていた。推奨から外す条件は `validate` の rule `xagent-deprecated-field` と同じにし、エージェントの定義 `cli-reference-checker` と README の文言もそろえた（foo-log-inc/cli-contracts#198（check-reference が、validate が非推奨とする x-agent.sideEffectNote を推奨の項目として LLM に案内する））。
- 公開の `src/generated/dsl` を `dsl/` から作り直した。CI の生成物の検査の段で `agent-runtime generate` も実行し、dsl の生成物のずれを失敗にする（foo-log-inc/cli-contracts#199（公開の src/generated/dsl が dsl/ より古く guardrails が runtime に渡らず、CI の生成物の検査もこのずれを検知しない））。
- cli-contracts 自身の契約の 7 command の `x-agent.sideEffectNote`・`idempotent`（非推奨の項目）を effects に移し、自身の契約の `validate` の warning を 0 件にした。`docs/cli-reference.md` から該当の x-agent の項目が無くなる。

### 文書

- README の引数の `index` と、schemas/cli-contract.schema.json の `index` の説明を実装に合わせた。生成する program とラッパーは引数を `arguments` の並びで扱い、`index` を使わない。生成物は変わらない（foo-log-inc/cli-contracts#223（引数の index の指定を生成する program とラッパーが使わず、README の記載と一致しない））。
- README の `diff` の schema の比較の説明に、`additionalProperties` が schema の場合、片方にだけある property をその schema で照合することを書いた（foo-log-inc/cli-contracts#221（diff が README の破壊的変更を検出し、契約と README の option・adapter の宣言を実装と一致させる））。

## 0.37.16（2026-12-22）

### 挙動の変更

- これまで成功していた `validate` または program の生成が失敗する契約がある（foo-log-inc/cli-contracts#219（program が宣言どおりに解釈しない option の宣言を validate か program の生成の誤りにする））。
  - `validate`: command の option が、同じ command set の global option の alias・long flag（`--<name>`、既定が true の boolean の `--no-<name>`）を使う契約は `global-option-overlap` の誤りになる。
  - program の生成: command の option が `--version`・`-V`、または program が登録する global option（1 つ目の command set の global option と、effects を宣言した契約の `--introspect`）の alias・long flag を使う契約、2 つ目以降の command set の global option が 1 つ目の command set に description を除いて同じ定義で無い契約、alias が 2 件以上の option を持つ契約は、program の生成が誤りになる。誤りの文に対象と直し方を書く。TypeScript の `emitProgram: false`・docs・custom の生成、`validate`・`diff` は成功する。Go・Rust・Python・PHP の生成器は program を必ず生成するため失敗する。
- `diff` の `--base`・`--head`・`--contract-path`・`--text` を削除し、old と new を必須にした。`diff` は README の「Breaking Change Detection」の変更を全て検出するため、これまで終了コード 0 だった比較が 7 になる場合がある（foo-log-inc/cli-contracts#221（diff の破壊的変更の検出と、契約・README に記載した option・adapter を実装と一致させる））。
- LLM の command の `--adapter` から `gemini` を、環境変数の宣言から `GEMINI_API_KEY` を削除した（依存の agent-contracts-runtime の adapter は `mock`・`claude`・`openai`）。README の表の `cursor` も削除した（同上）。
- 生成するラッパー（TypeScript・Go・Python・PHP・Rust）と `test` は、2 文字以上で `-` から始まる値がある呼び出しだけ、option を `--name=値`、位置引数を `--` の後に置く。該当する値の無い呼び出しの引数は変わらない。`--name=値` や `--` を受け付けない CLI に該当する値を渡す呼び出しは失敗する（foo-log-inc/cli-contracts#218（生成ラッパーと test が CLI を契約どおりに呼び出す））。

### 修正

- 生成するラッパーと `test` が、呼び出し側の値を値のまま CLI に渡すようにした。TypeScript のラッパーと `test` は、CLI の出力を全て受け取り、stdin を読む CLI でも終わるようにした（foo-log-inc/cli-contracts#218（生成ラッパーと test が CLI を契約どおりに呼び出す））。
- command の option と global option が同じ flag を使う契約、program が登録しない宣言（`--version` 等と重なる option、2 つ目以降の command set の global option、2 件目以降の alias）を持つ契約で、program が宣言と異なる解釈をしていた（foo-log-inc/cli-contracts#219（program が宣言どおりに解釈しない option の宣言を validate か program の生成の誤りにする））。
- command の失敗・名前の不一致を正しく判定する（foo-log-inc/cli-contracts#220（command が失敗・不一致を正しく判定する））。
  - `test` は、起動できない・signal で終わる・時間内に終わらない CLI の case を失敗にする。配列の値は要素ごとに渡し、repeatable の option は値ごとに flag を付ける。
  - `test` は、case の `args` を command の引数の宣言の並び（生成した program が読む順）で渡す。command が宣言していない引数の名前は、宣言していない option と同じく誤りにする。
  - `generate` の未知の生成器名、`test` の未知の `--profile`・`--case` は終了コード 2、`extract` の一致しない command ID は終了コード 8 になる（これまでは 0）。
  - `version-sync` は info.version を YAML として読んだ値（引用符・行末の comment を除く）で比べる。
  - `generate --clean` は、全生成器の描画の後、書き込みの前に出力を 1 回だけ削除する。同じ出力先の生成器のファイルが消えなくなった。
- `diff` が、path の変更、引数の順序の変更、任意から必須への変更、alias・`--no-<name>` の削除、互換性の無い schema の変更などを検出していなかった（foo-log-inc/cli-contracts#221（diff の破壊的変更の検出と、契約・README に記載した option・adapter を実装と一致させる））。
- 生成する PHP の doc comment が、契約の任意の文字列に対して構文として正しくなるようにした。生成する program の `--introspect` の policy が、file.mode を宣言した引数の読み書きを含んでいなかった。引数の読み書きは `source` が `argument:<name>` の項目になり、`active_options` には含めない。全言語の program に反映するには生成し直す（foo-log-inc/cli-contracts#222（生成する PHP の型注釈と policy に契約の内容を正しく反映する））。

## 0.37.15（2026-12-22）

### 破壊的変更

- ssot-contracts を 0.21.25 に更新した。YAML の読み込み時に、整数表記の値が ±(2^53−1) の範囲を超える場合は、暗黙に丸めず `not-json-compatible` で拒否する。
- YAML の書き出し時に、同じ範囲を超える整数値の `number` は指数表記になる。例えば `100000000000000000000` は `1e+20` になる。

## 0.37.14（2026-12-22）

### 変更

- YAML の読み書きを ssot-contracts 0.21.24 に統一した。`yaml` パッケージはテストでのみ使用する。設定、テンプレート定義、テストケース、埋め込み契約は空でない文書を 1 つだけ受け付ける。非有限数と循環参照は `not-json-compatible` と行番号で報告する。
- 引用しない YAML の merge key `<<` は構文エラーになる。通常のキーには `"<<"` を使い、合成が必要な場合は入力前に展開する。
- behavior-contracts 0.13.29 で各言語のコードを再生成した。`resolveExit` は終了コードに一致する出力先と形式を 1 回の走査で決める。TypeScript の `runtimeImport` で behavior-contracts を指定する場合は `^0.13.29` が必要になる。既定の構成では再生成で更新できる。

## 0.37.13（2026-12-21）

### 変更

- ssot-contracts 0.21.23 と behavior-contracts 0.13.28 で検査コードを再生成し、型変換と標準処理を共有する。
- TypeScript の生成物では、参照と文字列結合の共通処理を同梱の runtime に移した。既定の構成では再生成だけで更新できる。runtimeImport で behavior-contracts を指定する場合は 0.13.28 に更新する。

## 0.37.12（2026-12-21）

### 変更

- CLI の文書の合成・分割、Relation の解決、検査、参照展開と描画に、契約から生成したコードを使う。文書ごとに一度だけ合成し、読み込みと検査で診断を共有する。Schema の表は `Std.walkSchema` で一度走査し、親の添字から行を組み立てる。
- ssot-contracts を 0.21.21、behavior-contracts を 0.13.27 に固定した。TypeScript の生成時に `runtimeImport` を指定する場合は、参照先の behavior-contracts を `^0.13.27` に更新する。既定では生成器が runtime を同梱するため、利用側での依存の追加は不要。

## 0.37.11（2026-12-20）

### 変更

- cli-contracts の CLI（bin）は、Node.js の compile cache（`module.enableCompileCache`）を使う。bin を 4 行の入口 `dist/cli-contracts.mjs` にし、cache を有効にしてから bundle（`dist/cli-contracts.bundle.mjs`）を読み込む。同じ bundle の 2 回目以降の実行は、V8 が compile した結果を使う。cache の置き場は `NODE_COMPILE_CACHE`、無ければ OS の一時のディレクトリの下で、`NODE_DISABLE_COMPILE_CACHE` で止まる（Node.js の仕様）。bundle を直接実行する呼び出しは従来どおり動く（cache は使わない）。
- 生成する TypeScript の program は、command の handler を実行する直前に compile cache を有効にする。`CommandHandlersLoader` で読み込む handler の module とその依存が cache の対象になる。version・help・引数の誤りでは有効にしない。compile cache の無い Node.js（22.1 より前）では、従来どおり cache なしで動く。TypeScript の program は生成し直すと反映される。Go・Rust・Python・PHP の program は変わらない。
- 依存の ssot-contracts を 0.21.17、behavior-contracts を 0.13.25 にした（完全固定）。契約の検査の behavior（`src/generated/behaviors/`）と behavior-contracts の実行時の写し（`src/bc/bc-runtime/`）を作り直した。生成する program の behavior（`bc/cli-program.ts`）は変わらず、`runtimeImport` で読む runtime の要件（`^0.13.23`）も変わらない。
- 上の結果、cli-contracts 自身の CLI の 1 回の実行の CPU 時間（user+sys。同じ入力の交互 11 回の中央値、cache は 2 回目以降の実行）は、0.37.10 に比べ `--version` 53→39 ms、`validate` 187→172 ms、`generate typescript -n` 239→220 ms、`docs -n` 270→247 ms になった。出力・診断・終了コードは変わらない。

## 0.37.10（2026-12-20）

### 追加

- 生成する TypeScript の program の `createProgram` は、handler の代わりに handler の読み込みの関数（`CommandHandlersLoader`。`CommandHandlers` の Promise を返す関数）を受け取る。program は command を実行する時に、1 つの program で 1 回だけ呼ぶ。version・help・引数の誤りだけを書く呼び出しは handler の module を読み込まないので、handler が大きい依存を読み込む CLI の起動の所要が減る（`createProgram(async () => (await import("./handlers.js")).handlers, version)`）。読み込んだ handler の型は、直に渡す handler と同じく `CommandHandlers` で照らされる。読み込みの関数の失敗は、それを呼んだ command の失敗になり、同じ program の後の command も同じ失敗になる（foo-log-inc/cli-contracts#197（自身の CLI の所要が置き換えの前の 0.36.3 に比べ 2.1〜3.7 倍になった））。handler を直に渡す呼び出しは従来どおり動く。Go・Rust・Python・PHP の program は変わらない。


## 0.37.9（2026-12-20）

### 修正

- cli-contracts 自身の CLI の 1 回の実行の CPU 時間（user+sys）を減らした。同じ入力の交互 11 回の中央値で、0.37.8 に比べ `--version` 134→62 ms、`validate` 392→212 ms、`generate typescript` 549→279 ms、`docs` 544→294 ms（foo-log-inc/cli-contracts#197（自身の CLI の所要が置き換えの前の 0.36.3 に比べ 2.1〜3.7 倍になった））。出力・診断・終了コードは変わらない。
  - 依存の ssot-contracts を 0.21.13、behavior-contracts を 0.13.23 にした（完全固定）。ssot-contracts は起動の時に自身の契約を解析せず、同じ文書を解析し直さない。behavior-contracts が生成するコードは、式を JavaScript の演算子と局所の変数で評価し、path を名前で引く評価をしない。behavior（`src/bc/` と各言語の runtime の生成物）と契約の検査の behavior（`src/generated/behaviors/`）を、この版で生成し直した。言語の runtime の生成物で変わったのは Rust（`rust/cli_contracts_runtime/src/cli_program.rs`）だけである。
  - `contracts/`・`schemas/` の文書と `renderers/` の Renderer Contract を、build の時に `ssot-contracts compile-behaviors --documents` で解析し、Contract の解決の記録と precompile したテンプレートとともに `src/generated/behaviors/documents.js` に置く（`npm run behaviors:generate`。`npm run behaviors:check` が生成し直した結果との差分を報告する）。実行の時はこれを使い、文書の解析・Contract の形式の検査・解決・テンプレートの compile をしない。テンプレートと Behavior の source は従来どおり本文で渡す。
  - `parseContractFile`・`parseContractString` が文書を読む時の構造の検査を、`validateContract` と同じ検査（文書・command・artifact slot の Instance を文書のディレクトリで検査）にし、同じ文書を同じ場所で続けて検査する `validateContract` はその結果を使う。構造の誤りとして報告する違反は従来どおり cli.document の Schema と invariant の code の無い違反だけである。
  - 生成器が program に埋め込む契約の本文（`contractYaml`）は、CLI が読んだファイルの本文と同じ場合は ssot-contracts が読んだ時の文書を使い、解析し直さない（`readDocumentsOf`）。ほかの本文は 1 回の生成で 1 回だけ解析する（これまでは TypeScript で 3 回、Go・Rust・Python・PHP で 2 回）。
  - `test` の `matchesSchema` の検査に使う ajv を、その検査の時だけ読み込む。

### 挙動の変更

- 生成する TypeScript の program の behavior（`bc/cli-program.ts`）を behavior-contracts 0.13.23 で生成する。生成器の option `runtimeImport` で runtime を別の module から読む場合、その module の behavior-contracts は 0.13.23 以降（`^0.13.23`）でなければならない。0.13.15〜0.13.22 の環境では生成が失敗し、何も書かない。
  - 移行: 利用者の behavior-contracts（または runtime を再 export する ssot-contracts の版が依存する behavior-contracts）を 0.13.23 以降にする。runtime の写しを生成する既定の場合は変更不要。
- 生成する TypeScript の program は、生成し直すと新しい behavior で引数を解釈する（結果は変わらない）。


## 0.37.8（2026-12-16）

### 修正

- 生成する program（TypeScript・Go・Rust・Python・PHP）は、繰り返しのオプション（`repeatable: true` の値のオプション）を、1 回の指定で値を 1 つだけ取り、繰り返した指定の値を指定の順に配列へ集めるオプションとして解釈する。`--file A --file B <宛先>` の `<宛先>` は位置引数になり、`<宛先> --file A --file B` と同じ結果（`file` は `["A", "B"]`）になる。help と引数の誤りの文言は、オプションを `--file <path>` の形で書く。これまでは繰り返しのオプションを commander の可変長の形（`--file <path...>`）で登録し、次の `-` で始まる語までの後ろの語を全部そのオプションの値として取り込んでいたため、オプションの後ろに置いた位置引数がオプションの値になり、必須の位置引数の欠落（`error: missing required argument`。`onUsageError` が有る場合は終了コード 2）や、可変長の引数・省略可能な引数の取りこぼしになっていた（foo-log-inc/acen#418（acen send の --file が後ろの宛先まで値として取り込み、宛先を後ろに置く形が失敗する））。可変長の形の登録は最初の版（0.1.0）からで、構文解析を behavior（`CliProgram.parseInvocation`）にした 0.37.0 以降は全言語の program が同じ規則で解釈していた。TypeScript の program は生成し直すと、Go・Rust・Python・PHP の program は runtime をこの版にして生成し直すと反映される。可変長の引数（`variadic: true` の argument）と boolean のオプションの解釈は変わらない。
- cli-contracts 自身の CLI の繰り返しのオプション（`--file`・`--case`・`audit` の `--checks`）も同じく 1 回の指定で値を 1 つ取る。`generate -f a.yaml typescript` の `typescript` は、`--file` の値でなく生成器の名前（位置引数）になる。

### 挙動の変更

- 繰り返しのオプションに 1 回の指定で複数の値を続けて渡していた呼び出し（`--tag x y`）は、2 つ目以降の値が位置引数になる。位置引数を取らないコマンドでは引数の数の誤り（`error: too many arguments`）になる。
  - 移行: 値ごとにオプションを指定する（`--tag x --tag y`）。
- 生成する program の command tree（Go・Rust の `OptionSpec`、TypeScript・Python・PHP の option の辞書）の項目 `variadic` を `repeatable` に改名した。生成する program は runtime と同じ版の cli-contracts で生成し直す。

## 0.37.7（2026-12-09）

### 修正

- 生成する program（TypeScript・Go・Rust・Python・PHP）は、`--introspect` を、呼び出しが与える必要のあるオプション（`required`。command set の global option を含む）と組の制約（`mutuallyExclusive`・`requiredOneOf`・`requiredTogether`）の検査より先に処理する。それらを与えない呼び出し・破る呼び出しでも、与えたオプションから導いた policy を書き、command は実行しない。不明なオプション、引数の数、enum・pattern・数値の範囲の外の値は、従来どおり `--introspect` より先に拒否する。`--help` は従来から検査より先に処理しており、変わらない。これまでは、必須のオプションや組の制約を持つ command の `--introspect` が引数の誤り（`onUsageError` が無い場合は終了コード 1）になり、command の契約を introspect で読めなかった（foo-log-inc/cli-contracts#195（生成 program が必須の option の検査を --introspect より先に行い、必須の option を持つ command の契約を introspect で読めない））。TypeScript の program は生成し直すと、Go・Rust・Python・PHP の program は runtime をこの版にすると反映される。
- cli-contracts 自身の CLI は、最上位の引数の誤り（不明なオプション `--bogus`、不明な command `frobnicate`、値の無い `--config`）を、command の下の引数の誤りと同じく、契約の終了コード 2 と Error の JSON（`{"code":"INVALID_ARGS",…}`）で終える。これまでは program の文言と終了コード 1 で終えていた。command を指定しない呼び出し（引数なし、`help` に知らない名前）は、従来どおり help を stderr に書いて終了コード 1 で終える。生成する program（5 言語）は従来から最上位の引数の誤りも `onUsageError` に渡しており、変更していない（foo-log-inc/cli-contracts#194（CLI の最上位の引数の誤り〔不明な option・command〕が、契約の 2 でなく 1 になる））。
- 依存の ssot-contracts を 0.21.7（完全固定）にした。0.21.7 は、root を `/` にした source で instance の指定に先頭の `/` の無いパスを渡すと解決できない 0.21.6 の退行の修正を含む。behavior-contracts は 0.13.15 のまま。契約の検査の behavior（`src/generated/behaviors/`）を 0.21.7 の compile-behaviors で生成し直した（digest だけが変わり、検査の処理は変わらない）。

### 挙動の変更

- 必須のオプション・組の制約を持つ command に `--introspect` を付けた呼び出しは、引数の誤りでなく policy の JSON（終了コード 0）になり、`onUsageError` は呼ばれない。
- cli-contracts 自身の CLI の最上位の引数の誤りは、終了コードが 1 から 2 に、stderr が文言から Error の JSON になる。終了コード 1 で引数の誤りを判定していた場合は 2 で判定する。

## 0.37.6（2026-12-09）

### 修正

- 依存の ssot-contracts を 0.21.6、behavior-contracts を 0.13.15 にした（どちらも完全固定）。behavior-contracts 0.13.15 は、handler を呼ばない component の async の関数が同期の関数の本体を重ねて出力しない。生成する TypeScript の program の behavior（`bc/cli-program.ts`）は 551,130 バイトから 286,341 バイトになり、試験 generated-typecheck の strict-typecheck-contract.yaml の型検査の所要は、手元の計測で全件の中 3,349〜3,563 ms から 2,009〜2,127 ms（時間の上限 5,000 ms の半分以下）になった。試験の時間の上限は変えていない。生成する program の動作は変わらない（foo-log-inc/cli-contracts#186（試験 generated-typecheck の tsc の型検査が時間の上限 5,000 ms の近くで動き、CI で偽の失敗になりうる））。
- 同梱の behavior の runtime（`bc/bc-runtime/`）、Rust の runtime の behavior（`cli_program.rs`。値の複製を借用にした変更で、動作は同じ）、契約の検査の behavior（`src/generated/behaviors/`）を、更新した依存で生成し直した。Go・Python・PHP の runtime の behavior は変わらない。
- 契約の文書の誤りの文言は、ファイルを先頭の `/` の付いた絶対パスで示す（ssot-contracts 0.21.6 の修正。これまでは先頭の `/` の無いパスで、実在しない位置を指していた）。

### 移行が必要な変更

- TypeScript の生成器の option `runtimeImport` を指定して生成する場合、読み込み先の behavior-contracts は `^0.13.15`（cli-contracts が behavior を生成した版）を満たす必要がある（0.37.5 は `^0.13.9`）。0.13.14 以前が入っている場合、生成は何も書かずに失敗する。
  - 移行: dependencies の behavior-contracts を 0.13.15 以降（ssot-contracts の `ssot-contracts/bc-runtime` を指定する場合は ssot-contracts を 0.21.6 以降）にする。

## 0.37.5（2026-12-09）

### 修正

- TypeScript の生成器の option `runtimeImport` に、behavior-contracts の runtime を再公開する module（ssot-contracts 0.21.5 の `ssot-contracts/bc-runtime` など）を指定できる。behavior-contracts のパッケージの外の module は、生成の時に `bc/cli-program.ts` から Node.js の解決の規則で解決して（子の process で）読み込み、その module が解決する behavior-contracts の runtime と同じ export（同じ名前と同じ値）を持つ場合に受理し、版の検査（`^0.13.9`）はその再公開された behavior-contracts に当てる。export が一致しない module は、不足・余分・値の違う export の名前を示して拒否し、何も書かない。これまでは behavior-contracts のパッケージの外の module を `does not name the runtime of behavior-contracts` で拒否し、ssot-contracts だけを依存に宣言する利用者の生成 program が、宣言していない behavior-contracts を import していた（foo-log-inc/cli-contracts#191（生成 program の runtimeImport が ssot-contracts/bc-runtime〔behavior-contracts の runtime の再公開〕を拒否する））。
- 依存の ssot-contracts を 0.21.5（完全固定）にした。behavior-contracts は 0.13.9 のまま（ssot-contracts 0.21.5 の依存と同じ版）。契約の検査の behavior（`src/generated/behaviors/`）は 0.21.5 の compile-behaviors で生成し直した（runtime の import が `ssot-contracts/bc-runtime` になり digest が変わった。検査の処理は変わらない）。

## 0.37.4（2026-12-08）

### 修正

- 生成する program（TypeScript・Go・Rust・Python・PHP）は、schema の `type` が `number` の引数・オプションの値を、JSON の number の文法（符号・小数・指数。`-?[0-9]+(\.[0-9]+)?([eE][+-]?[0-9]+)?`）で読む。指数の表記（`1e2`・`1E2`・`1e+2`・`5e-1`）を数値として受理し、`minimum`・`maximum`・`exclusiveMinimum`・`exclusiveMaximum` と桁数・指数によらず正確に比較する（`1.0000000000000000000001e2` は `maximum: 100` を超える）。handler には従来どおり与えられた文字列（例 `"1e2"`）を渡す。0.37.3 は指数の表記を `Expected a number.` で拒否していた（0.37.2 以前は検査せずに handler に渡していた）。TypeScript の program は生成し直すと、Go・Rust・Python・PHP の program は runtime をこの版にすると反映される（生成するコマンドの木は変わらない）。整数部の先頭の 0（`0099.5`）は従来どおり受理し、先頭の `+`・`.5`・`5.`・空白・`0x`・`Infinity` は従来どおり拒否する。`integer` の値の形式（10 進の整数 `-?[0-9]+`）は変更していない（foo-log-inc/cli-contracts#187（生成 program の number の型の検査が、指数の表記〔1e2 など〕の有効な数値を拒否する））。
- TypeScript の生成する program は、各コマンドの handler が受け取るオプションの型を、Go・Rust・Python と同じ規則の名前 `<Command>HandlerOptions`（例 コマンド `deploy-app` の `DeployAppHandlerOptions`）の型として `program.ts` と `index.ts` から export し、`CommandHandlers` の handler の第 1 引数（引数の後）をその型にする。PHP は同じ名前を `CommandHandlers` の PHPStan の型の別名（`@phpstan-type`）にし、handler の `@param` に使う。型の中身（オプションは与えられた文字列・boolean・繰り返しのオプションの文字列の配列、`required` と既定値のあるオプションは省略不可）は変わらない。client の入力の型 `<Command>Options`（`types.ts`。`number` の schema は number）も変わらない。これまでは TypeScript の handler の型が名前の無い型で、client の `<Command>Options` と値の型（handler は文字列、client は number）が食い違って見えた。handler の型の値の写像と名前の規則は生成器の 1 か所（`src/generators/runtime-spec.ts`）にした（foo-log-inc/cli-contracts#188（number の型の option の型が、生成物の types.ts〔number〕と生成 program の handler〔string〕で食い違う））。
- 生成する client の入力の型（TypeScript の `types.ts` の `<Command>Options`、Go・Rust・Python・PHP の同じ型）で、繰り返しのオプション（`repeatable: true`）の Schema が `type: array` の場合、値の型を `items` の型の配列にする（`items: { type: number }` は TypeScript `number[]`・Go `[]float64`・Rust `Option<Vec<f64>>`・Python `List[float]`・PHP `list<float>`）。Schema が値ごとの型の場合は従来どおりその型の配列。これまでは Schema 全体を配列で包み、配列の配列（`number[][]`・`[][]float64`・`Vec<Vec<f64>>`）にしていたため、正しい値（`[0.5, 0.25]`）を渡すと Go・Rust・TypeScript で型の誤りになっていた（foo-log-inc/cli-contracts#189（繰り返しの option の Schema が array の場合、生成する client の入力の型が配列の配列になる））。
- 依存の ssot-contracts を 0.21.4、behavior-contracts を 0.13.9 にした（どちらも完全固定）。ssot-contracts 0.21.4 は behavior-contracts 0.13.9 に完全固定で依存し、0.37.3 の依存（ssot-contracts 0.21.3・behavior-contracts 0.13.8）と利用者の依存（behavior-contracts 0.13.9 以降）を合わせた依存の木に ssot-contracts・behavior-contracts が 2 版ずつ入る状態を解消する。契約の検査の behavior（`src/generated/behaviors/`）は 0.21.4 の compile-behaviors で生成し直した（digest だけが変わり、検査の処理は変わらない）。各言語の behavior の生成物と TypeScript の behavior の runtime は 0.13.9 で生成しても同一である。

### 移行が必要な変更

- TypeScript の生成器の option `runtimeImport` を指定して生成する場合、読み込み先の behavior-contracts は `^0.13.9`（cli-contracts が behavior を生成した版）を満たす必要がある（0.37.3 は `^0.13.8`）。0.13.8 が入っている場合、生成は何も書かずに失敗する。
  - 移行: dependencies の behavior-contracts を 0.13.9 以降にする。
- Schema が `type: array` の繰り返しのオプションに、client の関数へ配列の配列を渡していた呼び出しは、型の検査で誤りになる。
  - 移行: 値の配列（`[[0.5], [0.25]]` は `[0.5, 0.25]`）を渡す。

## 0.37.3（2026-12-08）

### 修正

- 生成する program（TypeScript・Go・Rust・Python・PHP）は、schema の `type` が `number` の引数・オプションの値が 10 進の数値（`-?[0-9]+(\.[0-9]+)?`）でない場合と、`minimum` 未満・`maximum` 超の場合を、handler を呼ぶ前に code `commander.invalidArgument` で拒否する。指数（`1e2`）・先頭の `+`・空白・`0x`・`.5`・`5.`・`Infinity`・空文字は数値として読まない。文言は値を書かず、境界を書く（`Expected a number.`・`Expected at least 0.`・`Expected at most 100.`）。値は桁数によらず正確に比較し、契約が指数で書いた境界（`1e-7`）は 10 進で書く（`Expected at least 0.0000001.`）。複数の値を取るオプションと可変長の引数は、schema の `items` の宣言を値ごとに検査する。これまでは `integer` だけを検査し、`number` の数値でない値・範囲の外の値を handler に渡していた（foo-log-inc/cli-contracts#181（生成 program が number の型の option・argument の値〔数値の形式・minimum・maximum〕を検査しない））。
- 生成する program は、`number`・`integer` の schema の `exclusiveMinimum` 以下・`exclusiveMaximum` 以上の値を同じく拒否する（`Expected more than 0.`・`Expected less than 1.5.`）。これまでは `integer` の `exclusiveMinimum`・`exclusiveMaximum` も検査していなかった（同上）。
- 生成する program は、値を取らないオプション（boolean のオプション、その `--no-` の形、`--help`、`--version`。コマンドと祖先のコマンドのオプション）に `=` で値を付けた実行（例 `--strict=true`）を、値を取らないオプションとして、そのオプションの flags で報告する（`error: option '-s, --strict' does not take a value`。code は従来どおり `commander.unknownOption`、値は書かない）。これまでは存在するオプションを未知のオプションと報告し、同じ名前を候補に示していた（`error: unknown option '--strict'` と `(Did you mean --strict?)`）（foo-log-inc/cli-contracts#182（boolean の option に値を付けると、存在する option を未知と報告し同じ名前を候補に示す））。
- 生成する program の組み込みの `extract` コマンドで、コマンドの ID も `--all` も与えない実行を、契約のコマンドの `requiredOneOf` と同じ検査で拒否する（`error: argument 'commands' or option '-a, --all' is required`、code `commander.missingMandatoryOptionValue`）。`onUsageError` が有る場合はそれに渡し、無い場合は文言を stderr に書いて終了コード 1 で終わる（他の引数の誤りと同じ）。これまでは `onUsageError` を通さず、cli-contracts 自身の形の `{"code":"INVALID_ARGS","message":"Specify command IDs or use --all"}` を stderr に書いて終了コード 2 で終わり、利用者の契約の Error の形にならなかった（foo-log-inc/cli-contracts#183（組み込みの extract の引数の誤りが onUsageError を通らず、利用者の契約の Error の形にならない））。

### 移行が必要な変更

- `number` の値の形式・範囲の外の値、`exclusiveMinimum`・`exclusiveMaximum` の外の値を与える実行は handler に届かず、`onUsageError`（無い場合は文言を stderr に書いて終了コード 1）で終わる。
  - 移行: handler の中の数値の形式・範囲の判定を削除する。
- Go・Rust・Python・PHP の生成物と runtime は、同じ版の組み合わせでだけ動く（生成するコマンドの木に `number`・`exclusiveMinimum`・`exclusiveMaximum` の項目が加わり、runtime の behavior がそれを読む）。
  - 移行: この版の cli-contracts で生成し直し、runtime もこの版にする。
- `onUsageError` を指定しない program で、組み込みの `extract` コマンドを ID も `--all` も与えずに実行した場合の出力は、`{"code":"INVALID_ARGS",…}` と終了コード 2 から、`error: argument 'commands' or option '-a, --all' is required` と終了コード 1 になる。
  - 移行: 引数の誤りを契約の宣言する Error の形と終了コードにする場合は、`onUsageError` を指定する（組み込みの `extract` の誤りもそれに渡る）。

### 内部の変更

- 試験 `test/integration/generated-standalone.test.ts` の 2 件（policy の生成物と型だけの出力を、cli-contracts を導入しない場所でコンパイルする試験）のコンパイルを 1 回の tsc の起動（`tsc -b`）にまとめ、ファイルの最初の試験の前に開始して他の試験と並行して実行する。試験の時間の上限と検査の範囲は変更していない（foo-log-inc/cli-contracts#185（試験 generated-standalone の tsc のコンパイルが時間の上限 5,000 ms の近くで動き、CI で偽の失敗になる））。

## 0.37.2（2026-12-08）

### 修正

- 生成する program（TypeScript・Go・Rust・Python・PHP）は、契約が `required: true` と宣言するオプション（コマンドのオプションと、コマンドの集合の global option）を与えない実行を、handler を呼ぶ前に拒否する。文言は commander と同じ `error: required option '<flags>' not specified`、code は `commander.missingMandatoryOptionValue`。既定値のあるオプションは常に値を持つため拒否しない。これまでは欠落をそのまま handler に渡し、拒否を handler の責務としていた（foo-log-inc/cli-contracts#176（生成 program が option の required・integer の範囲・requiredOneOf の複数の組を検査する））。
- 生成する program は、schema の `type` が `integer` の引数・オプションの値が 10 進の整数（`-?[0-9]+`）でない場合と、`minimum` 未満・`maximum` 超の場合を、handler を呼ぶ前に code `commander.invalidArgument` で拒否する。文言は値を書かず、境界を書く（`Expected an integer.`・`Expected at least 1.`・`Expected at most 5.`）。値は桁数によらず正確に比較する。整数でない境界は、その側の整数に丸めて比較する（`maximum: 2.5` は 2 まで）。複数の値を取るオプションと可変長の引数は、schema の `items` の宣言を値ごとに検査する（同上）。
- TypeScript の生成する handler の第 1 引数（オプション）の型で、`required` のオプションと既定値のあるオプションを省略不可にする。Go・Rust・Python・PHP の handler の型は変えない（program が欠落を handler の前に拒否するため、handler には値が届く）（同上）。
- コマンドの `constraints.requiredOneOf` に、名前の配列（1 組。従来の書き方で、意味は変わらない）に加えて、名前の配列の配列（複数の組。例 `[[from, in], [out, shared-types-out]]`）を書ける。生成する program（TypeScript・Go・Rust・Python・PHP）は組ごとに、どの名前も与えない実行を handler を呼ぶ前に code `commander.missingMandatoryOptionValue` で拒否する（文言は従来と同じ `error: <名前> or <名前> is required`。最初に満たさない組を報告する）。契約の検査（`constraint-unknown-reference`）は組の内側の名前まで調べ、`/constraints/requiredOneOf/<組>/<名前>` の位置で報告する。markdown の生成は組ごとに `Required one of` の行を出す。空の `requiredOneOf` は組を持たず、何も検査しない（従来は全ての実行を拒否していた）（同上）。
- TypeScript の生成する handler の第 2 引数（`parentOpts`）を、`Record<string, unknown>` から、コマンドの集合の global option とコマンド自身のオプションから作る型にする。program が第 2 引数に渡す値（コマンドとその祖先のオプションの値。同じ key は global option の値）と同じ形で、`required` のオプションと既定値のあるオプションは省略不可（例: 既定値 `"."` の global option `root` は `parentOpts.root: string`）。global option もオプションも無いコマンドは `Record<string, never>`（foo-log-inc/cli-contracts#178（生成する handler の第 2 引数を global option の型にする））。
- 依存の behavior-contracts を 0.13.8 にし、各言語の behavior の生成物、TypeScript の behavior の runtime（`src/bc/`）と、契約の検査の behavior（`src/generated/behaviors/`）を生成し直した。0.13.8 は、不透明な値の配列を読む `Wire.asArray`（foo-ogawa/behavior-contracts#421（Wire に配列を読む語彙を加える））を含み、`requiredOneOf` の組の内側の名前の検査に使う。
- 依存の ssot-contracts を 0.21.3 にした。0.21.3 は behavior-contracts 0.13.8 に固定で依存し、cli-contracts と同じ版の behavior-contracts で契約の検査の behavior（`src/generated/behaviors/`）を生成する（0.21.1 は 0.13.5 に固定で依存し、利用者の install に古い behavior-contracts が入れ子で入っていた）。生成物は 0.21.3 の compile-behaviors で生成し直した（0.21.2 以前の生成物は 0.21.3 で behaviors-stale になる）。

### 追加

- TypeScript の生成器の option `runtimeImport` を加えた。指定すると、生成する behavior（`bc/cli-program.ts`）は behavior-contracts の runtime を指定の module（例 `behavior-contracts/runtime`。behavior-contracts 自身は自身の runtime の module への `bc/cli-program.ts` からの相対のパス）から import し、runtime の複写（`bc/bc-runtime/`）を生成しない。生成の時に、その module の属する behavior-contracts の版（生成先が behavior-contracts 自身の中なら自身、それ以外は最も近い `node_modules` の物）が、cli-contracts が behavior を生成した版の `^`（この版では `^0.13.8`）を満たすことを検査し、満たさない・入っていない場合は何も書かずに生成を失敗にする。既定（指定しない場合）は従来どおり runtime を複写する。tsc だけで build する consumer では、複写の `runtime.js` が出力先に複写されず、生成 program が `ERR_MODULE_NOT_FOUND` で起動しないことを実測した。この option で解消する（foo-log-inc/cli-contracts#177（生成 program の behavior-contracts の runtime の読み込み先を指定し、複写を置かない option を加える））。
- 生成する command wrapper（TypeScript の `commands.ts`、Go・Rust・Python・PHP の commands）の関数に、実行の option を加えた。`cwd` は CLI のプロセスの作業ディレクトリ、`stdio` は `pipe`（既定。従来どおり出力を結果に持つ）か `inherit`（CLI がこのプロセスの標準入出力を使い、結果は終了コードだけ。TypeScript は `{ exitCode }`、他の言語は stdout・stderr が空の結果）。起動できない CLI と signal で終わった CLI は、どちらの `stdio` でも終了コード 1（全ての言語で同じ）。指定の方法は、TypeScript は最後の引数（省略可）、Go は可変長の最後の引数 `execOptions ...rt.ExecOptions`、Python は keyword の引数 `exec_options`、PHP は最後の引数 `?Rt\ExecOptions $exec = null`、Rust は加えた関数 `<名前>_with_exec(…, &rt::ExecOptions)`（既存の関数はこの関数に既定の option で委譲し、signature は変わらない）。runtime には `ExecOptions`（Rust は加えて `Stdio`・`exec_with`、Go は `Stdio` の定数）を加えた。従来の呼び出しの引数と結果は、全ての言語で変わらない（foo-log-inc/cli-contracts#179（生成する client の関数に作業ディレクトリと標準入出力の引き継ぎの option を加える））。

### 移行が必要な変更

- tsc だけで build し、生成 program を使う consumer は、`runtimeImport: behavior-contracts/runtime` を指定し、dependencies に behavior-contracts（`^0.13.8`）を加える。以前の生成で置かれた `bc/bc-runtime/` は削除されないため、削除するか `cli-contracts generate --clean` で生成する。
- `required` のオプションを与えない実行は handler に届かず、`onUsageError`（無い場合は文言を stderr に書いて終了コード 1）で終わる。`integer` の値の範囲外も同じ。
  - 移行: handler の中の `required` のオプションの欠落の判定と、整数の形式・範囲の判定を削除する。終了コードと出力は `onUsageError` で契約の宣言のとおりにする。
- TypeScript の handler の第 2 引数（`parentOpts`）で、契約に無い key を読む処理は型の検査で誤りになる（値は常に undefined だった）。第 2 引数に `Record<string, unknown>` の注記を書いた handler は、そのまま型の検査を通る。
  - 移行: 契約に無い key の読み取りを削除し、`parentOpts` の値の型の変換（`as string` など）を削除する。
- cli-contracts 自身の CLI の `test --timeout <ms>` は、整数でない値を終了コード 2（`INVALID_ARGS`）で拒否する（自身の契約の `type: integer` の宣言のとおり）。
- Go・Rust・Python・PHP の生成物と runtime は、同じ版の組み合わせでだけ動く（生成するコマンドの木に `integer`・`minimum`・`maximum`・`mandatory` の項目が加わり、runtime の behavior がそれを読む）。
  - 移行: この版の cli-contracts で生成し直し、runtime もこの版にする。
- 公開する型 `Command` の `constraints.requiredOneOf` は `string[] | string[][]` になる（複数の組の書き方を表す）。`string[]` として読む TypeScript の処理は型の検査で誤りになる。
  - 移行: 要素が配列か（`Array.isArray`）で 1 組の書き方と複数の組の書き方を分けて読む。

## 0.37.1（2026-12-08）

### 修正

生成する program（TypeScript・Go・Rust・Python・PHP）は、次の検査を handler を呼ぶ前に行う。判定と文言は `src/behaviors/cli-program.ts` の宣言から全ての言語に生成した処理で行い、全ての言語で同じである。違反は、既存の usage error と同じく、`onUsageError` が無い場合は文言を stderr に書いて終了コード 1 で終わり、有る場合は `onUsageError` に渡す。

- 不明なコマンド・オプションのエラーの文言は、既知のコマンド・オプションの候補（Did you mean …）がある場合に限って語を書き（例 `error: unknown option '--key-fil'` と `(Did you mean --key-file?)`）、候補が無い場合は語を書かない文言（`error: unknown command`・`error: unknown option`）にする。語を書くのは名前の形（ASCII の英字・数字と `-`。オプションは `--` に続き、`=` 以降を除いた物）の語に限る。利用者の入力の値（PEM の秘密鍵〔`-----BEGIN …`〕、`-k値` の短いオプション、`AKIA…` のような秘密値等）が文言に出ないようにするためで、commander の文言とは一致しない（foo-log-inc/cli-contracts#171（生成された program の「不明なオプション」のエラーが、`--name=値` の値を stderr にそのまま出力する））。
- オプションの `enum` の外の値のエラーの文言は値を書かない（`error: option '<flags>' argument is invalid. Allowed choices are …`）。秘密値を誤ってオプションに与えた場合に、値が出力に残らないようにするためで、commander の文言（値を含む）とは一致しない。
- 引数の schema の `enum`・`pattern` と、オプションの schema の `pattern` を検査する。違反の code は `commander.invalidArgument`。複数の値を取るオプションと可変長の引数は、schema の `items` の `enum`・`pattern`（無ければ schema の物）を値ごとに検査する。`pattern` は ECMA-262 の `u` フラグの `RegExp.prototype.test` と同じ判定を、生成の時に組み立てた automaton で行う。文言は値を書かない（foo-log-inc/cli-contracts#172（生成された program が、引数（arguments）の schema の pattern・enum と、オプションの schema の pattern を検査しない））。
- コマンドの `constraints` を強制する。`mutuallyExclusive` の 2 つ以上の指定は code `commander.conflictingOption`、`requiredOneOf` の指定の無いこと・`requiredTogether` の一部だけの指定は code `commander.missingMandatoryOptionValue`。オプションは指定した場合（既定値を含まない）、引数は値を与えた場合に指定とみなす（foo-log-inc/cli-contracts#173（生成された program で、契約の constraints（排他・いずれかが必須）を実行時に強制する））。
- `file.exists: true` の引数・オプションに与えた値のパスに何も存在しない場合（作業ディレクトリからの相対。ディレクトリは存在とみなす）は、code `commander.invalidArgument` で拒否する。指定していない既定値は検査しない。文言はパスを書かない（foo-log-inc/cli-contracts#174（生成された program で、引数・オプションの file の宣言（exists 等）を実行時に検査する））。
- 依存の behavior-contracts を 0.13.7 にし、各言語の behavior の生成物と TypeScript の behavior の runtime（`src/bc/`）を生成し直した。Rust の生成物が clippy の `needless_borrow` で失敗する欠陥（foo-ogawa/behavior-contracts#413（rust の生成物で、文字列の配列の要素を比較する式に `&` が重ねて付く））と、fold の中で読む入力の文字列が move されてコンパイルできない欠陥（foo-ogawa/behavior-contracts#414（rust の生成物で、fold の中で読む入力の文字列が clone されずに move され、E0382 でコンパイルできない））の修正を含む。

### 移行が必要な変更

- 不明なコマンド・オプションと、オプションの `enum` の外の値のエラーの文言が変わる（上記。値を書かない。不明なコマンド・オプションは候補が無い場合に語を書かない）。
  - 移行: `onUsageError` などで文言の値・語の部分を読んでいた場合は、code（`commander.unknownCommand`・`commander.unknownOption`・`commander.invalidArgument`）で判定する。
- 後方参照・先読み・後読み・`\b`・`\B`・`\p{…}` を使う `pattern` を引数・オプションの schema に持つ契約は、program の生成が失敗する。
  - 移行: 該当の `pattern` をこれらを使わない形に書き換える。
- Go・Rust・Python・PHP の生成物と runtime は、同じ版の組み合わせでだけ動く（生成するコマンドの木に、`pattern`・`constraints`・`file.exists` の項目が加わり、runtime の behavior がそれを読む）。
  - 移行: この版の cli-contracts で生成し直し、runtime もこの版にする。
- cli-contracts 自身の CLI の `audit`・`check-reference`・`propose-tests`・`propose-agent-policy`・`explain-diff`・`docs`・`extract` は、コマンドラインで与えた契約のファイルが存在しない場合、終了コード 3（`CONTRACT_INVALID`）ではなく、自身の契約が宣言する終了コード 2（`INVALID_ARGS`）で終わる。`audit`・`check-reference`・`propose-tests`・`propose-agent-policy` に位置引数の契約と `--file` の両方を与えた場合は、位置引数を優先せず、終了コード 2（`INVALID_ARGS`）で終わる（自身の契約の `mutuallyExclusive` の宣言のとおり）。
  - 移行: 終了コード 3 で存在しないファイルを判定していた場合は、終了コード 2 で判定する。契約のファイルは位置引数と `--file` のどちらか一方で与える。

## 0.37.0

文書の構造の検査（zod）、意味の検査（src/validator.ts）、`$ref` と `extends` の処理、markdown と利用者のテンプレートの描画を、ssot-contracts の Contract（`contracts/`・`schemas/`・`renderers/`）とその実行に置き換えた。生成する program の引数の解析・方針の導出・`extract`・入力の検査・終了コードの選択を、behavior-contracts の宣言（`src/behaviors/cli-program.ts`）から 5 言語に生成した処理に置き換え、TypeScript の生成 program から commander への依存を除いた。公開の API に移行の必要な変更がある。

### 公開 API の変更（移行が必要）

- zod の schema の export を削除し、dependencies から zod を除いた。削除した export: `CliContractsDocumentSchema`・`CliContractsConfigSchema`・`InfoSchema`・`CommandSetSchema`・`CommandSchema`・`ArgumentSchema`・`OptionSchema`・`ExitSchema`・`OutputContractSchema`・`FileContractSchema`・`StreamsSchema`・`StreamContractSchema`・`ComponentsSchema`・`XAgentSchema`・`HumanReviewSchema`・`RollbackSchema`・`RiskLevelSchema`・`ExecutionModeSchema`・`EffectWriteSchema`・`EffectReadSchema`・`NetworkEffectSchema`・`EffectsSchema`・`MemoryRefSchema`・`MemoryRefSpecSchema`。`cli-contracts/agent` からも `XAgentSchema`・`HumanReviewSchema`・`RollbackSchema`・`AgentAuditResultSchema` を削除した（型 `AgentAuditResult` は変わらない）。
  - 移行: 値の検査には `parseContractString`・`validateContract` を使うか、パッケージに含まれる `schemas/cli-contract.schema.json` で検査する。型（`CliContractsDocument`・`Command` など）の名前は変わらない。
- 次の関数は Promise を返す（非同期）: `parseContractString`・`validateContract`・`normalizeContract`・`generateMarkdown`、`cli-contracts/agent` の `validateXAgent`。
  - 移行: 呼び出しに `await` を付ける。
- 次の export を削除した。
  - `resolveContractString`: `parseContractString(content, filePath)` に統合した。文字列の `extends` は `filePath` のディレクトリから読み、ファイルと同じ経路で合成する（これまでは `extends` を持つ文字列は `ParseError` になった）。返すのは合成した文書だけで、`sourcePath`・`basePaths` は返さない。移行: `parseContractString` を使う。合成元のパスが必要な場合は、文書をファイルに置いて `resolveContractFile` を使う。
  - `mergeCliContract`・`MergeError`: 移行: 合成は文書の `extends` に書き、`resolveContractFile`・`parseContractFile`・`parseContractString` で行う。合成の誤りは `ResolveError`・`ParseError` で報告する（下記の「読み込みと合成」）。
  - `validateXAgentDeprecation`・`validateEffectsConsistency`・`validateMemoryRef`: 移行: `validateContract` の診断（rule `xagent-deprecated-field`・`xagent-effects-contradiction`・`memory-ref-output-no-side-effects`）を使う。
  - `collectRefs`・`validateRefs`: 移行: 未解決の `$ref` は `validateContract` の診断（rule `unresolved-ref`）を、展開は `resolveRefs` を使う。
- `normalizeContract` は、文書の Schema の error の違反を持つ文書を ssot-contracts の誤り（`instance-invalid`）で拒否する。`parseContractFile`・`parseContractString` が返した文書は該当しない。
  - 移行: 構文解析を経ずに作った値は、`validateContract` で確認してから渡す。
- `NormalizedContext` に `builtin_options`（生成するプログラムが加える option〔`--introspect`・`--show-prompt`、`extract` の `--all`・`--include-meta`・`--format`〕の正規化した値）が加わる。正規化した option に `spellings`（コマンドラインの綴り。`--<name>` と、既定値が true の boolean は `--no-<name>`）が加わる。`NormalizedContext`・`NormalizedCommandSet`・`NormalizedCommand`・`NormalizedExit` の型は `schemas/cli-reference-view.schema.json` から生成する（名前は変わらない）。
  - 利用者のテンプレートが受け取るデータにも `builtin_options` と `spellings` が加わる。正規化した文書や option を JSON で出力するテンプレートは、出力が変わる。
- cli-contracts 自身の契約（パッケージに含む `cli-contract.yaml`）と `docs/cli-reference.md` が宣言する `validate` の出力（`ValidateResult`）と `diff` の出力（`DiffResult`）の項目名を、camelCase（`errorCount`・`warningCount`・`hasBreakingChanges`・`breakingCount`・`nonBreakingCount`）から、実際の出力の snake_case（`error_count`・`warning_count`・`has_breaking_changes`・`breaking_count`・`non_breaking_count`）に修正した。あわせて、実際の出力が常に持つ `DiffResult` の `breaking_count`・`non_breaking_count` と、`Diagnostic`（`ValidateResult` の `errors`・`warnings` の要素）の `severity` を required に加えた。実際の出力は 0.36.3 から変わらない。
  - 移行: 宣言の camelCase の項目名に従って JSON の出力を読んでいた場合（宣言から型や検証器を生成した場合を含む）は、snake_case の項目名で読む。
  - TypeScript の型 `ValidateResult`・`DiffResult`・`Diagnostic` は、この Schema から生成する。項目と、その必須・省略可能は 0.36.3 の型と同じである。
- 文書の型（`CliContractsDocument`・`CommandSet`・`Command`・`Argument`・`Option`・`Exit`・`Components` など）を `schemas/cli-contract.schema.json` から生成する。0.36.3 の型との差は次のとおり。
  - 埋め込みの JSON Schema の項目（`Argument`・`FileContract`・`GeneratedFile`・`OutputContract`・`StreamContract`・`CommandSet` の `env` の値の `schema`、`StreamContract` の `item_schema`、`Components` の `schemas` の値）の型は、`JsonSchema`（`type`・`properties` などを持つ型）から `Record<string, unknown>` になる。文書の検査は、0.36.3 と同じく、これらの値が object であることだけを確認するため、0.36.3 の型は実際の値（例: `type` が数値の値）を表していなかった。`Option` の `schema` の型は、`Record<string, unknown>` に `type`（文字列か文字列の配列。文書の検査が確認する）と `default` を加えた型になる。export の `JsonSchema` の型は変わらない。
  - 移行: `type`・`properties` などを読む場合は、値を確認してから `JsonSchema` として扱う。
  - 未知のキーの索引（`[key: string]: unknown`）は無くなる。拡張のキーを持てる `CommandSet`・`Command`・`Argument`・`Exit` と、command・command set の option の要素は、`x-` で始まるキーの索引（`` [key: `x-${string}`]: unknown ``）を持つ（上記の Schema の `additionalProperties: false` と同じ）。`Command` の `x-agent` と、`XAgent` の非推奨の項目（`sideEffectNote`・`requiresConfirmationWhen`・`dangerousOptions`・`idempotent_note`）は、名前を持つ項目として宣言する。
- TypeScript の生成 program（`program.ts`）の `createProgram(handlers, version, options)` は、commander の `Command` ではなく、`parse(argv?)`（Promise を返す。`argv` の既定は `process.argv`）だけを持つ `Program` を返す。`ProgramOptions.onUsageError(error, command)` の `error` は `{ code, exitCode, message }`（`code` は commander の誤りの code と同じ値）、`command` は `{ name(), exitCodes }`（`exitCodes` は契約がそのコマンドに宣言する終了コード）になる。
  - 移行: `parse`・`parseAsync` の呼び出しは `await createProgram(handlers, version, options).parse(process.argv)` にする。commander の `Command` の他のメソッド（`configureOutput`・`exitOverride` など）は使えない。生成先の project は、生成 program のために commander を依存に持つ必要が無い。
- Go・Rust・Python・PHP の runtime から、引数の解析・方針の導出・`extract`・候補の提示の手書きの型と関数を削除し、宣言から生成した処理（Go の `cli_contracts_runtime/cliprogram`、Rust・Python の `cli_program`、PHP の `CliProgram`）に置き換えた。削除したファイル: Go の `tree.go`・`policy.go`・`extract.go`・`suggest.go`、Rust の `tree.rs`・`policy.rs`・`extract.rs`・`suggest.rs`、Python の `policy.py`・`extract.py`、PHP の `Action`・`Argument`・`ExitNow`・`Extract`・`ExtractSet`・`ExtractSpec`・`Option`・`Policy`・`Suggest`。0.36.x の生成物はこれらの型と関数を参照するため、0.37.0 の runtime と組み合わせて使えない。
  - 移行: 0.37.0 の cli-contracts で生成し直し、runtime も 0.37.0 にする。
- Go・Rust・Python・PHP の runtime の引数の誤りの handler（Go の `ProgramOptions.OnUsageError`、Rust の `UsageErrorHandler`〔`ProgramOptions.on_usage_error`〕、Python の `on_usage_error`、PHP の `$onUsageError`）は、3 番目の引数に、program が誤りを書く stderr（`Run`・`run` に渡した writer・stream。渡さない場合はプロセスの標準エラー出力）を受け取る（下記の「修正」の foo-log-inc/cli-contracts#152）。生成する `NewProgram`・`create_program`・`Program::create` の引数の型も同じである。
  - 移行: handler に 3 番目の引数（Go は `io.Writer`、Rust は `&mut dyn Write`、Python は `IO[str]`、PHP は resource）を加え、出力はその writer・stream に書く。

### 挙動の変更

#### 読み込みと合成

- 読み込み・YAML・合成の誤りの文言は、ssot-contracts の誤りの code を付けた `<code>: <message>`（複数は `; ` で連結）になる。例: 存在しないファイルは `instance-file-missing`、YAML の構文の誤りは `yaml-error`、合成の演算子の誤りは `operator-*`。これまでの `Cannot read file`・`Circular extends detected`・`Invalid YAML: <YAML の文言>` の文言は無くなる（複数の YAML の document を持つファイルの文言 `Invalid YAML: a contract is one YAML document; ...` は変わらない）。例外の区分（`ResolveError`・`ParseError`）は変わらない。
  - 移行: 誤りを文言で判定している場合は、code で判定する。
- `extends` が文字列でも文字列の配列でもない文書は、誤り（`extends-format`）になる。これまでは黙って無視した。
- 合成は、最上位の節の外の object も deep merge し、深い位置の合成の演算子も解決する。

#### 参照（`$ref`）

- `unresolved-ref` の診断の path は、参照の値から、`$ref` の member の JSON Pointer（例 `/components/schemas/A/$ref`）に変わる。message は変わらない。
- `undefined-slot-reference` の診断の path に、要素の添字が加わる（`…/effects/reads` から `…/effects/reads/<添字>`）。
- `#` で始まらない `$ref`（ファイルへの参照）も検査し、`resolveRefs` はファイル全体を展開する。文字列でない `$ref` と、JSON Pointer でない fragment も報告する。展開できない参照では、`resolveRefs` が `RefResolutionError`（`Cannot resolve $ref: <code>: <message>`）を投げる。
- `resolveRefs` は、data keyword（`enum`・`const`・`default`・`examples`）の中の `$ref` を展開せず、`$defs`・`definitions` を除く。`$ref` と兄弟の keyword を合わせられない場合は誤りにする。

#### 診断

- 診断の path の中の名前は、RFC 6901 で escape する（`~` は `~0`、`/` は `~1`）。command set・group・command の名前に `~`・`/` を含む文書だけが影響を受ける。
- x-agent が文書の Schema の error の違反（rule `xagent-invalid-type`・`xagent-schema-error`）を持つ文書では、他の意味の検査の診断（`slot-reference-without-artifact-slots`・`memory-ref-output-no-side-effects` を含む）を出さない。
- `$commandSet`・`$name` というキーを持つ command は、誤り（ssot-contracts の `member-conflict`。`validate` の終了コードは 2）になる。これまでは unknown-key の warning だった。
- option の `schema.type` は、文字列か文字列の配列を受理する。option の `schema.default` と、x-agent の非推奨の項目（`sideEffectNote`・`requiresConfirmationWhen`・`dangerousOptions`・`idempotent_note`）の値 `null` は、値が無いものとして扱う（これまでは `null` の default を値ありとして `option-default-type` を報告し、`null` の非推奨の項目を `xagent-deprecated-field` で報告した）。

#### 公開の Schema（`schemas/cli-contract.schema.json`）

- 未知のキーを報告する object に `additionalProperties: false` を宣言する。cli-contracts は注記（`x-ssot-violation`）により unknown-key の warning として報告するが、yaml-language-server の `$schema` などの標準の検証器は注記を解釈しないため、未知のキーと不正な x-agent を error として表示する。
  - 移行: 拡張のキーは `x-` で始める。未知のキーは修正する。
- `components.exits` の未知のキーも unknown-key の warning になる。unknown-key の候補（`Did you mean`）に `x-agent` が加わる。
- `stream-schema-conflict` は、Schema が stream として宣言するキー（`stdin`・`stdout`・`stderr`）だけを検査する。これまでは `streams` の全てのキーを検査した。

#### 利用者のテンプレート（generator.yaml。詳細は docs/custom-templates.md）

- 描画を ssot-contracts の generate で行う。テンプレートで使える helper は ssot-contracts の標準の helper（`eq`・`ne`・`json`・`pascalCase`・`camelCase`・`snakeCase`・`upper`・`lower`・`join`）で、`log` は使えない。`upper`・`lower`・`snakeCase` に `null` を渡すと空の文字列になる（これまでは例外）。
- 出力のパスに書けるのは値（`{{name}}`・`{{name.member}}`）だけで、他の Handlebars の式（helper・ブロック）は誤りになる。出力のパスの値は HTML のエスケープをしない（これまでは `&` を `&amp;` にしていた）。
- 次の場合は誤りになる: 出力のパスの値が無い（これまでは空にして出力先の外の絶対パスに書いた）、出力のパスが出力先の外（`..`・絶対パス）を指す、2 つの entry が同じパスに書く（ssot-contracts の `output-conflict`。これまでは上書き）、`each` が `command_sets`・`commandSets` 以外（これまではファイルを作らなかった）、`each` のある entry の出力のパスが要素の値を持たない（これまでは同じパスに上書き）。
- テンプレートの改行の CR LF・CR は LF に変換する。
- `each` は契約の項目名 `command_sets` と、その camelCase の `commandSets` を受理する。README の generator.yaml の例（`each: command_sets`）が実装と一致せず、command set ごとのファイルが作られなかった欠陥（foo-log-inc/cli-contracts#165）を修正した。

#### 生成する program

- TypeScript の生成物は、commander の代わりに、依存の無い runtime `program-runtime.ts`、宣言から生成した処理 `bc/cli-program.ts`、behavior-contracts の runtime（`bc/bc-runtime/`）を生成先に置く。方針の module（`policy.ts`）は `policy-leaf.ts` と `bc/` を使う。`policy-runtime.ts` は生成しない。
  - 移行: 生成先に残る 0.36.x の `policy-runtime.ts` は使われないため削除する。
- 全ての言語の生成 program は、契約が option の `schema.enum` に宣言する値の範囲を検査し、範囲外の値を引数の誤り（`error: option '<flags>' argument '<value>' is invalid. Allowed choices are <値の一覧>.`。`onUsageError` の `error.code` は `commander.invalidArgument`）として拒否する。検査は解析の後、handler と `--introspect` の前に行う。これまでは cli-contracts 自身の CLI だけが検査し、生成 program は範囲外の値を handler に渡していた。
- 副コマンドを持つコマンドを副コマンド無しで実行した場合（`help` に知らない名前を渡した場合を含む）は、全ての言語の生成 program で引数の誤り（`onUsageError` の `error.code` は `commander.help`、`error.message` はそのコマンドの help〔末尾の改行を除く〕、`error.exitCode` は 1）になる。`onUsageError` の無い program の出力（stderr の help、終了コード 1）は変わらない（下記の「修正」の foo-log-inc/cli-contracts#151）。
- 上記のほかの引数の解析・help・終了コード・`--introspect`・`extract` の出力は、0.36.3 の生成 program と変わらない（言語間の一致の試験の vector のうち、0.36.3 の時点の 262 件は、上記の副コマンドが無い場合の `onUsageError` の 6 件のほかは変更していない）。

#### cli-contracts の CLI の終了コードと出力

- `audit`・`check-reference`・`propose-tests`・`propose-agent-policy` は、入力の契約の検証の失敗を、終了コード 3 と stderr の Error の JSON（code `CONTRACT_INVALID`、`details` に `validate` の結果）で返す。これまでは終了コード 2 と、stdout の検証の結果だった。
- 契約が終了コード 3 を宣言するコマンド（`generate`・`docs`・`test`・`extract`・`audit`・`check-reference`・`propose-tests`・`propose-agent-policy`・`explain-diff`）は、入力の契約の読み込み・YAML・構造・合成・`$ref` の解決の失敗を、終了コード 3 と stderr の Error の JSON（code `CONTRACT_INVALID`）で返す。これまでは終了コード 1（code `UNEXPECTED`）だった。終了コード 3 を宣言しない `validate`・`resolve`・`diff` は、従来どおり終了コード 1 になる。
- `suggest`・`explain-diff`・`bundle` の入力の誤り（終了コード 2）は、`--report-format` の指定に関わらず、stderr の Error の JSON（code `INVALID_ARGS`、`bundle` で package.json が無い場合は `INVALID_PROJECT`）で返す。これまでは stdout に `--report-format` の形式（JSON・YAML・text）で出力した。
  - 移行: 失敗は、終了コードと stderr の Error の JSON の `code` で判定する。

#### 依存と配布物

- 対応する Node.js を 22.5 以上にした（`engines.node` は `>=22.5.0`。依存の ssot-contracts 0.21.1 の要件と同じ。Node.js 20 は 2026-04-30 に保守が終了している）。
  - 移行: Node.js 22.5 以上で実行する。
- dependencies に `ssot-contracts` 0.21.1（完全固定）を加えた。ssot-contracts は `behavior-contracts`・`@cfworker/json-schema`・`yaml` に依存する。ssot-contracts の optional の peer の `typescript` は、cli-contracts の実行に要らない。bundle（`dist/cli-contracts.bundle.mjs`）は ssot-contracts とその依存を含み、Node.js だけで動く。
- dependencies に `behavior-contracts` 0.13.5（完全固定。ssot-contracts 0.21.1 の依存と同じ版）を加えた。意味の検査の生成物（`dist/generated/behaviors/`）が、実行時に `behavior-contracts/runtime` を読み込む。
- `handlebars` を devDependencies から dependencies に移した（`docs` と利用者のテンプレートが実行時に使う）。
- パッケージに `contracts`・`renderers`・`docs/custom-templates.md` を含める。
- パッケージに、TypeScript の生成物に複写する `src/program-runtime.ts`・`src/policy-leaf.ts`・`src/bc` を含め、`src/policy-runtime.ts` を含めない。

#### 性能と大きさ

- 意味の検査を behavior-contracts の生成物で実行するため、3000 command の文書の読み込み（parseContractFile）は、意味の検査を TypeScript で実装していた版の 216 ms から約 480 ms に増える。原因の behavior-contracts の欠陥（式の中の map・reduce が要素ごとに配列を複写し、要素数の 2 乗の時間がかかる。foo-ogawa/behavior-contracts#396）の修正で改善する予定である。
- bundle（`dist/cli-contracts.bundle.mjs`）は、意味の検査の生成物を含むため約 2.75 MB から約 4.1 MB に増える。

### 修正

- `validateContract` に、構文解析を経ずに文書の Schema の error の違反（`parseContractFile`・`parseContractString` が `Schema validation failed` で報告する構造の失敗。例: summary の無い command、空の `command_sets`、object でない値）を持つ値を渡すと、違反を返さずに `valid: true` を返していた欠陥を修正した。違反を rule `schema-error` の error としてその位置で返し、`valid` は false になる。このような文書の意味の検査は実行しない。CLI の `validate` は構文解析で構造の失敗を報告するため、影響を受けない。
- 利用者のテンプレートの生成の結果（`generate` の出力するファイルの一覧）の順が、整数を表す出力のパス（例 `10`・`2`）を含む場合に entry の順と異なっていた欠陥を修正した。一覧は entry の順になる。
- `generate` が、`--file` または設定の `input.files` に 2 本以上の契約を指定しても先頭の 1 本しか生成せず、2 本目以降を知らせずに無視していた欠陥（foo-log-inc/cli-contracts#146）を修正した。全ての契約を検査してから、各 generator を全ての契約に対して実行する。2 本目以降の契約の検査の失敗も終了コード 3 で報告し、何も生成しない。2 本の契約が同じファイルに書く generator は、どのファイルも書かずに失敗する（終了コード 5、`error` は `<契約 A> and <契約 B> write the same file '<パス>'`）。
  - 移行: builtin の生成器はファイル名が固定のため、2 本の契約を同じ出力先に生成すると衝突する。契約ごとに出力先（`generators` の `output`）を分けた設定を用意して契約ごとに実行するか、`--file`（`-f`）と `--output`（`-o`）で契約と出力先を 1 本ずつ指定して実行する。
- `test` が、case の `expect.stderr.contains` を確認せず、stderr にその文字列が無い case を成功にしていた欠陥（foo-log-inc/cli-contracts#147）を修正した。stdout の `contains` と同じく、含まない場合は違反（`stderr_format_mismatch`、`stderr does not contain expected string`）として case を失敗にする。
- `test` が、契約の command の `path` を使わず、case の `command`（command の id）を `.` で区切った語をコマンドラインに渡していた欠陥（foo-log-inc/cli-contracts#148）を修正した。`path: []` の command に名前を付けて実行し、`path` で名前を変えた command を id の綴りで実行していた。生成する program と同じく、契約の `path`（組み込みの `extract` は `extract`）で実行する。契約が宣言しない command の case は、undeclared の option と同じく誤り（`Test case "<id>": command "<command>" is not declared for <command set>`）にする。これまでは id を区切った語で実行した。
  - 移行: case の `command` は、契約の command の id（command set の `commands` のキー）にする。契約が宣言しない command を実行する case は、その command を契約に宣言する。
- `test` が、設定の `contract_tests.timeout_ms` を使わず、常に 30000 ミリ秒で case を打ち切っていた欠陥（foo-log-inc/cli-contracts#149）を修正した。`--timeout` を指定しない場合は `contract_tests.timeout_ms`、それも無い場合は 30000 ミリ秒を使う。cli-contracts の契約の `test` の `--timeout` から既定値 `30000` を除き、説明に上記を記載した（help の `(default: "30000")` の表示は無くなる）。
- `test` が、case の `stdin` をコマンドの標準入力に渡さず、標準入力を読むコマンドの case が timeout まで終わらなかった欠陥（foo-log-inc/cli-contracts#150）を修正した。case の `stdin` を標準入力に書いて閉じる。コマンドが入力を読まずに終わった場合（EPIPE）も、終了コードと出力で case を判定する。`stdin` の無い case の標準入力は従来どおりである。
- 生成する program（TypeScript・Go・Rust・Python・PHP）が、副コマンドを持つコマンドを副コマンド無しで実行した場合に、`onUsageError` を呼ばずに help を stderr に書いて終了コード 1 で終わっていた欠陥（foo-log-inc/cli-contracts#151）を修正した。契約が引数の誤りに決めた終了コードと出力（`onUsageError` が返す値と書く内容）が、この場合だけ効かなかった。宣言（`src/behaviors/cli-program.ts`）の help の誤りを引数の誤り（`commander.help`）にし、全ての言語の生成物を作り直した。`help` に知らない名前を渡した場合も同じである。
  - 移行: `onUsageError` を渡す program で、この場合に従来どおり help を表示するには、handler で `error.code === "commander.help"` を判定し、`error.message` と改行を stderr に書いて、終了コード `error.exitCode`（1）を返す。Go は `err.Code`・`err.Message`・`err.ExitCode`、Rust・Python は `code`・`message`・`exit_code`、PHP は `code`・`message`・`exitCode` を使い、handler の 3 番目の引数の stderr に書く。
- Go の runtime が、`Program.Run(argv, stdout, stderr)` に渡した stderr を `OnUsageError` に渡さず、handler がその writer に書けなかった欠陥（foo-log-inc/cli-contracts#152）を修正した。handler は自分で writer を保持する必要があった。同じ口を持つ Rust・Python・PHP の runtime も同じ欠陥を持っていたため、4 つの runtime とも handler の 3 番目の引数に、その回の stderr を渡す（上記の「公開 API の変更」）。TypeScript の生成 program は stream を受け取らず、program と handler の両方がプロセスの標準エラー出力に書くため、変更しない。
- `docs` が、`--file` または設定の `input.files` に 2 本以上の契約を指定すると、全ての契約の markdown を同じ出力先（`--output`、既定は `docs/cli-reference.md`）に順に書き、最後の 1 本だけを残していた欠陥（foo-log-inc/cli-contracts#168）を修正した。これまでは終了コード 0 で何も知らせなかった。`generate` と同じく、全ての契約を書き込みの前に検査し、2 本の契約が同じファイルに書く場合は何も書かずに失敗する（終了コード 5、`error` は `<契約 A> and <契約 B> write the same file '<パス>'`）。出力先に書けない場合も、`generate` と同じく終了コード 5 と stdout の結果（`status: failed`）になる（これまでは終了コード 1、code `UNEXPECTED`）。cli-contracts の契約の `docs` に終了コード 5 を宣言した。
  - 移行: 2 本以上の契約の文書を作る場合は、`docs` を契約ごとに、`--file`（`-f`）と別の `--output`（`-o`）を指定して 1 本ずつ実行する。終了コード 1 で出力先の書き込みの失敗を判定していた場合は、終了コード 5 で判定する。
- `docs --dry-run` が、契約の宣言（ファイルを書かずに生成する内容を示す）に反して出力のファイルを書いていた欠陥（foo-log-inc/cli-contracts#169）を修正した。`--dry-run` を `generate --dry-run` と同じ経路に渡し、ファイルもフォルダも作らずに、書くはずのファイルを結果の `files` で報告する。

## 0.36.3

### 修正

- 生成物の `policy-runtime.ts` が、`exactOptionalPropertyTypes` と `noUncheckedIndexedAccess` を有効にした consumer の tsconfig の型の検査（TS2322・TS2379）を通らない不具合を修正した。省略可能なプロパティの型に `| undefined` を明記した。実行時の挙動は変わらない。

## 0.36.2

### 修正

- 設定ファイルの `generators.typescript.options.emitProgram: false` が生成器に渡されず、`program.ts` が常に生成されていた不具合を修正した。`false` を指定すると `program.ts` は生成されず、`index.ts` も program を export しない。

## 0.36.1

### 公開

- npm への公開を Trusted Publishing（GitHub Actions の OIDC）に切り替えた。機能の変更は無い。Go・Rust・Python・PHP の runtime の版も 0.36.1 に揃えた（内容の変更は無い）。

## 0.36.0

### 機能

- Go・Rust・Python・PHP の generator を追加した（`builtin:go`・`builtin:rust`・`builtin:python`・`builtin:php`）。各言語の生成物は、TypeScript の生成物と同じく program（command の tree と handler の interface）・型・command wrapper・JSON Schema の定数・policy の導出・built-in `extract`・契約の埋め込み（`cli-contracts generate` で生成した場合）を持つ。`builtin:go` は `options.package`、`builtin:php` は `options.namespace` を必須とする。
- 各言語の生成物が使う runtime を追加した。生成した program の argument・option の parse、usage error、help の出力、exit code、`--introspect`・`--show-prompt`・`extract` の出力は、同じ契約から生成した TypeScript の program（commander）と一致する。runtime は third-party の依存関係を持たない。
  - Go: module `github.com/foo-log-inc/cli-contracts/go`（import path `github.com/foo-log-inc/cli-contracts/go/cli_contracts_runtime`、tag `go/v0.36.0`）
  - Rust: crate `cli_contracts_runtime`（crates.io）
  - Python: `cli-contracts-runtime`（PyPI、import 名 `cli_contracts_runtime`）
  - PHP: `cli-contracts/runtime`（namespace `CliContracts\Runtime`。Packagist に publish しない）
- 生成の仕様を、言語に依存しない model（`src/generators/cli-model.ts`・`commander-tree.ts`・`runtime-spec.ts`・`type-model.ts`）に集約した。TypeScript の generator もこの model を描画する。
- `commander` を dependencies に移した（生成時に help を描画するため）。

### 挙動の変更

- TypeScript の generator が出力する `program.ts` は、help を stdout・stderr が端末である場合も 80 桁で折り返す（`program.configureOutput({ getOutHelpWidth: () => 80, getErrHelpWidth: () => 80 })`。subcommand はこの設定を継承する）。これまでは、端末では端末の桁数で折り返していた。stdout・stderr が端末でない場合の出力は変わらない。help の出力を、ほかの言語の生成物と同一にするための変更である。
- validator は、boolean の option の `schema.default` が true・false でない場合と、値を取る option の `schema.default` が true・false である場合を error（`option-default-type`）とする。該当する既存の契約は `validate`・`generate` で失敗する。これまでは、生成した program の handler が型と異なる値を受け取っていた。

### 修正

- TypeScript の `types.ts` の `<Cmd>Options` は、repeatable な option を要素の型の配列（例: `rule?: ("strict" | "loose")[]`）とし、`commands.ts` の command wrapper は各値を flag と組にして渡す（`--rule strict --rule loose`）。これまでは単一の値の型とし、配列を渡すと `"strict,loose"` という 1 つの値になっていた。
- TypeScript の型は、配列の要素の型が複数の member を持つ場合に括弧を付ける（`("a" | "b")[]`）。これまでは `"a" | "b"[]` という別の型になっていた。
- 自身の action を持つ group（ほかの command が入れ子になる path の command）の後に登録した subcommand の help と、未知の option の候補が、その subcommand ではなく group の default subcommand の option を表示していた点を修正した。group の help だけが default subcommand の option を表示する。
- repeatable な option の `schema.default` を、生成した program は文字列のまま handler に渡していた点を修正した。default は要素が 1 つの配列（例: `["go"]`）として渡り、help は `(default: ["go"])` と表示する。値を指定した場合は、従来どおり指定した値だけが渡る。

## 0.35.4

### 挙動の変更（確認を要求する側への変更）

- 導出される policy の `requires_confirmation` は、コマンドと有効な各オプションのそれぞれの寄与の論理和とする。各寄与は、その元の `requires_confirmation` の明示値（無ければ、その元の `risk_level` が high 以上か）である。明示の `false` は、その元の寄与だけを下げ、ほかの元の確認の要求を打ち消さない。これまでは、最初に格納された明示値が全体に優先し、結果がオプションの宣言の順に依存していた。次の組み合わせは `false` から `true` に変わる。
  - コマンドが high 以上で、有効なオプションが `requires_confirmation: false` を明示する場合
  - コマンドが `requires_confirmation: false` を明示し、有効なオプションが high 以上か `requires_confirmation: true` を明示する場合
- 生成される policy（`commandDefinitions`・`deriveCommandPolicy`・`--introspect`）は、コマンドの option に加えて、command set の global option の effects・file を含める。global option だけに effects がある契約でも、policy と `--introspect` を生成する。
- LLM のコマンド（`audit`・`propose-agent-policy`・`propose-tests`・`explain-diff`・`check-reference`・`suggest`・`bundle`）は、runtime のタスクの結果が success でない場合（error・escalation・validation_error）、指摘なしの結果を出力せず、exit 12（LLM provider or adapter error）で終了する。

### 修正

- TypeScript の生成器は、契約の文字列の値（enum の値・option の名前・executable）を文字列のリテラルとして、識別子でないキー（properties・components.schemas・arguments の名前など）を引用したキーとして出力する。型・関数・変数の名前にならない契約の名前は、生成を失敗させる。
- 入れ子のコマンドの親の名前にハイフンを含む契約から生成した `program.ts` が、構文の誤りになっていた点を修正した。

### CI

- `npm-audit-remediate.yml` を、依存を実行する job（`contents: read`）と、lockfile の変更だけを受け入れて push・issue の作成を行う job（`contents: write`・`issues: write`）に分離した。
