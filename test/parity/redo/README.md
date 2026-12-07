# 部分の関数を呼ぶ基準の項目の再表現（redo）

基準の 241 件のうち、部分の関数を直接呼ぶ 40 件は、公開の入口（parseContractFile・parseContractString・validateContract・resolveContractFile）で観測できない。
このため、部分の値を最小の文書の決まった位置に置き、b518b19 の git archive の実装の公開の入口で実行して基準を記録し直した。
記録の道具は record.mts である（使い方は先頭のコメント）。各項目は redo/<基準の id>.json に、入力の仕様（spec）・期待値（expected）・部分の関数の診断が文書の診断に含まれることの記録（containment）を持つ。

## 再表現の方法

| 部分の関数 | 件数 | 文書の入力 | 入口 |
| --- | ---: | --- | --- |
| validateXAgent | 6 | 最小の文書の `/command_sets/s/commands/c/x-agent` に値を置く | validateContract |
| validateXAgentDeprecation | 2 | 同上。旧版が非推奨の診断を出す条件（effects の宣言）として、command に effects を加える | validateContract |
| validateMemoryRef | 2 | 最小の文書の `/command_sets/x/commands/run` に command を置く（位置は元の basePath と同じ） | validateContract |
| validateEffectsConsistency | 1 | 最小の文書の `/command_sets/s/commands/c` に command を置く | validateContract |
| mergeCliContract | 5 | redo/inputs/merge-<id>/ の親（parent.yaml）と子（child.yaml、extends: parent.yaml）の 2 ファイル | resolveContractFile |
| validateRefs | 2 | 文書を JSON 文字列（YAML の部分集合）で渡す。未解決の参照は unresolved-ref の診断として観測する | parseContractString + validateContract |
| collectRefs | 1 | 同上。全ての参照を観測するため、参照先の components を除いた文書にする | parseContractString + validateContract |
| resolveRefs | 21 | 同上。診断に加え、展開（resolveRefs）の結果の sha を比べる。基準の一時のフォルダは、外部の参照を持たない固定のフォルダに置き換える | parseContractString + validateContract + resolveRefs |

- validateContract は構文解析を経ない入口である。構造に違反する x-agent（文字列）も、この入口で旧版と同じ診断（xagent-invalid-type）になる。
- 部分の関数を呼ぶ試験は、単位 U2-1・U2-2・U2-4 で削除する関数の代わりに、この表の入口を使い続ける。
- resolveRefs の段階は、test/parity/entry.ts が入口（src/contract-source.ts）の resolveRefs を渡している（ssot-contracts の resolveSchemaRefs を文書に適用する 1 関数）。

## 部分の関数の診断が文書の診断に含まれることの記録

部分の関数の診断の path を、元の basePath から文書の位置に置き換えた値（pathMap）が、文書の診断に含まれることを、記録の時と試験の時（diagnostics.test.ts）の両方で確認している。
含まれない診断（notContained）は 0 件である。

- 項目: 基準の id
- 入口: 実行の入口（spec.run）
- from・to: 部分の関数の basePath と、文書の位置（pathMap）
- 部分の診断の件数: 部分の関数が返した診断の件数（validateRefs・collectRefs は、未解決の参照の件数）
- 含まれない件数: 部分の診断のうち、文書の診断に含まれない件数
- merge の部分集合: 部分の関数の結果が、解決した文書の部分集合であること（true）
- resolveRefs の一致: 展開の結果が、部分の関数の結果（sha または例外の区分）と一致すること（true）
- 文書の診断の件数: 旧版の公開の入口が文書に出した診断の件数

| 項目 | 入口 | from | to | 部分の診断の件数 | 含まれない件数 | merge の部分集合 | resolveRefs の一致 | 文書の診断の件数 |
| --- | --- | --- | --- | ---: | ---: | --- | --- | ---: |
| collectRefs__7b41a38d | parseString | - | - | 2 | 0 | - | - | 2 |
| mergeCliContract__3988d46b | resolveFile | - | - | - | - | true | - | 0 |
| mergeCliContract__50fe8be7 | resolveFile | - | - | - | - | false | - | 0 |
| mergeCliContract__62820937 | resolveFile | - | - | - | - | true | - | 0 |
| mergeCliContract__6489e43b | resolveFile | - | - | - | - | true | - | 0 |
| mergeCliContract__d8267d07 | resolveFile | - | - | - | - | true | - | 0 |
| resolveRefs__028f4d60 | parseString | - | - | - | - | - | true | 0 |
| resolveRefs__0b582a5d | parseString | - | - | - | - | - | true | 0 |
| resolveRefs__120920d5 | parseString | - | - | - | - | - | true | 0 |
| resolveRefs__226b1d33 | parseString | - | - | - | - | - | true | 0 |
| resolveRefs__25dc4842 | parseString | - | - | - | - | - | true | 0 |
| resolveRefs__28623d0f | parseString | - | - | - | - | - | true | 0 |
| resolveRefs__2d3609c2 | parseString | - | - | - | - | - | true | 0 |
| resolveRefs__341c5908 | parseString | - | - | - | - | - | true | 0 |
| resolveRefs__5053b28c | parseString | - | - | - | - | - | true | 0 |
| resolveRefs__60945548 | parseString | - | - | - | - | - | true | 0 |
| resolveRefs__70f25e3f | parseString | - | - | - | - | - | true | 0 |
| resolveRefs__95d7fabe | parseString | - | - | - | - | - | true | 0 |
| resolveRefs__a0f33bd7 | parseString | - | - | - | - | - | true | 0 |
| resolveRefs__a24c955b | parseString | - | - | - | - | - | true | 0 |
| resolveRefs__a9736591 | parseString | - | - | - | - | - | true | 0 |
| resolveRefs__be2ef720 | parseString | - | - | - | - | - | true | 0 |
| resolveRefs__c14e7360 | parseString | - | - | - | - | - | true | 0 |
| resolveRefs__d85b538f | parseString | - | - | - | - | - | true | 0 |
| resolveRefs__d8c0443a | parseString | - | - | - | - | - | true | 0 |
| resolveRefs__ea267de4 | parseString | - | - | - | - | - | true | 0 |
| resolveRefs__f134c3ef | parseString | - | - | - | - | - | true | 0 |
| validateEffectsConsistency__854f650c | validate | /test/cmd | /command_sets/s/commands/c | 1 | 0 | - | - | 2 |
| validateMemoryRef__1407e719 | validate | /command_sets/x/commands/run | /command_sets/x/commands/run | 1 | 0 | - | - | 1 |
| validateMemoryRef__70e23a83 | validate | /command_sets/test-tool/commands/analyze | /command_sets/test-tool/commands/analyze | 0 | 0 | - | - | 0 |
| validateRefs__4529550f | parseString | - | - | 0 | 0 | - | - | 0 |
| validateRefs__8eedc5b0 | parseString | - | - | 1 | 0 | - | - | 1 |
| validateXAgent__035310a0 | validate | /test | /command_sets/s/commands/c | 0 | 0 | - | - | 0 |
| validateXAgent__563b2bbe | validate | /test | /command_sets/s/commands/c | 0 | 0 | - | - | 0 |
| validateXAgent__5a7c35f7 | validate | /test | /command_sets/s/commands/c | 0 | 0 | - | - | 0 |
| validateXAgent__9021a721 | validate | /test | /command_sets/s/commands/c | 0 | 0 | - | - | 0 |
| validateXAgent__91d21ce7 | validate | /test | /command_sets/s/commands/c | 1 | 0 | - | - | 1 |
| validateXAgent__ca1a46be | validate | /test | /command_sets/s/commands/c | 1 | 0 | - | - | 1 |
| validateXAgentDeprecation__11db44af | validate | /test/cmd | /command_sets/s/commands/c | 0 | 0 | - | - | 0 |
| validateXAgentDeprecation__8e1e135a | validate | /test/cmd | /command_sets/s/commands/c | 13 | 0 | - | - | 13 |

## 再表現で生じた差（項目ごとの記録）

部分の関数の結果が、文書の入力の結果に含まれない差は 1 件である。

| 項目 | 部分の関数の結果 | 文書の入力の結果（旧版の実測） | 理由 |
| --- | --- | --- | --- |
| mergeCliContract__50fe8be7 | MergeError（演算子を extends 無しで使用） | ResolveError（構造の失敗: command_sets.cli.global_options は配列であるべき） | ファイルの経路は、extends が無い文書で merge を呼ばない。演算子を含む値が、先に構造の検査で拒否される。例外の区分が異なる状態を、そのまま基準とした |

その他の項目は、部分の関数の診断が全て文書の診断に含まれ、merge の結果は解決した文書の部分集合になり、resolveRefs の展開の結果は部分の関数の結果と一致する。
