# 描画の基準（段階 3 の起点 1c973fb の出力）

置き換えの前後で、描画の出力がバイト単位で一致することを、test/parity/render.test.ts で確認する。基準は、段階 3 の起点（commit 1c973fb）の実装の出力をそのまま記録した値である。基準を書き換えて一致させない。

markdown の描画の先頭には生成の印の行（と空行）が付く。render-entry.ts は印があることを確認して除き、残りの本文を基準と比べる。下の表の docs/cli-reference.md との一致も、この本文についての一致である。

## 構成（baseline/）

| 項目 | 件数 | 内容 |
| --- | ---: | --- |
| markdown-NN-* | 18 | 試験（test/unit/generators/markdown.test.ts・test/integration/generate.test.ts）が generateMarkdown に渡した入力と option の組。入力は normalizeContract に渡した文書（`<id>.json` の doc）、期待値は出力（`<id>.md`） |
| markdown-extra-* | 4 | 試験が渡さない option の組（includeToc・includeSchemas・includeExtensions を false にした出力。入力は valid-contract.yaml を resolveRefs した文書） |
| cli-reference | 1 | docs/cli-reference.md（cli-contract.yaml を parse・validate・resolveRefs し、cli-contracts.config.yaml の markdown の option で描画した文書が入力。出力は docs/cli-reference.md と同じバイト列） |
| templates-basic-* | 3 | 利用者のテンプレートの fixture（test/fixtures/templates/basic）を runGenerators で描画した出力。作られたファイルの相対のパス（順序つき）と内容 |

- 試験の入力 18 件は、試験の呼び出し 28 件（vitest の unit・integration）から、入力（描画の入力の値）と option が同じ呼び出しを 1 件にまとめた数である。まとめた呼び出しの一覧は各 JSON の sources にある。
- 子プロセスで cli を起動する試験（test/integration/cli.test.ts の docs など）は、プロセスの内側の generateMarkdown を呼ぶため記録の対象に含まれない。この描画の経路は cli-reference と同じ関数を通る。

## 記録の方法

- 呼び出しの捕捉: vitest の plugin（resolveId）で normalizer と generators/markdown を捕捉用の包みに置き換え、generateMarkdown の入力（normalizeContract に渡した文書、option）と出力を JSON Lines に記録した。包みは .lead-records/contracts-common-1204/cli-stage123/work/ の下にある。
- 検証: 記録した文書から normalizeContract が、記録した描画の入力（NormalizedContext）を再現すること、再描画の出力が記録と一致することを、記録の時に確認した。
- 利用者のテンプレートは、runGenerators（templates にフォルダを指定）で一時のフォルダに描画した。

## 利用者のテンプレートの fixture の現行の挙動（記録）

- 全ての helper（eq・ne・json・pascalCase・camelCase・snakeCase・upper・lower・join）を使う。`{{x}}` は HTML のエスケープを行い（`&lt;`・`&amp;`・`&quot;`）、`{{{x}}}` は行わない。json の出力もエスケープされる。
- join は、配列でない値に空の文字列を返し、区切りが文字列でない場合は `, ` を使う。
- generator.yaml の `each: commandSets` は、コマンドの集合ごとに 1 ファイルを作り、変数名は `commandSet` になる。
- README の例の欠陥（記録した起点の挙動）: generator.yaml の `each: command_sets`（README の綴り）は、反復の対象を得られず、ファイルを 1 件も作らない（誤りにもならない）。fixture の unlisted.txt.hbs の entry がこれにあたり、起点の基準には出力が無かった。段階 3 の U3-4 で綴りの規則を「契約の項目名 `command_sets`、またはその camelCase `commandSets`」に決めて実装し（https://github.com/foo-log-inc/cli-contracts/issues/165 ）、templates-basic-* の 3 項目の期待値に unlisted の 2 ファイル（my-tool_unlisted.txt・adminTool_unlisted.txt）を加えた。他のファイルの期待値は変えていない。
