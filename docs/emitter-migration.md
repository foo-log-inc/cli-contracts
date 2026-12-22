# src/generators の emitter の移行の表

src/generators の emitter を、ssot-contracts の binding・Relation・operation と Renderer Contract に移すときの、関数ごとの扱いを示す。

## 扱いの記号

| 記号 | 意味 |
|------|------|
| R | Renderer Contract に移す。生成物の文字列を組み立てる処理。 |
| 節 | 型式（`TypeExpr`）の木の節ごとの Instance に移し、子の出力を Relation の `with` で受ける。 |
| 写像 | 最初に置き換える写像。JSON Schema の木の節ごとの TypeScript の型式の導出（typescript.ts の型の生成）と、その入力（type-model.ts の `schemaType`・`optionField`）。 |
| op | operation に移す。契約から値を導く処理（出力の文字列を作らない）。 |
| 残す | behaviors に移さずに残す。理由を下の区分で示す。 |
| 対象外 | 移行の対象にしない。program の引数の解析（`CliProgram.parseInvocation`・program-runtime・各言語の runtime の解析）は、各言語の既存の CLI ライブラリに置き換える予定であり、その入力（命令の木・pattern の automaton・値の規則）だけを作る処理はその置き換えで扱う。 |

## 残す理由の区分

| 区分 | 理由 |
|------|------|
| (a) | I/O・外部コマンド・LLM |
| (b) | 外部の処理系（TypeScript の AST、JSON Schema の処理系、YAML の処理系、commander、IP とホストの照合など） |
| (c) | 再帰（BC の型は非再帰の DAG。behavior-contracts docs/strict-typing-and-debox.md:18、ssot-contracts docs/standard-leaves.md:9） |
| (d) | WireValue の走査（型の宣言の無い JSON の値を辿る） |
| (e) | 実行時の値に対する正規表現 |
| (f) | 計算量の悪化 |
| (g) | 順序・語彙の不足（文書の順、`localeCompare`・`Intl.Collator`、桁揃え、コードポイントごとの文字の置き換えなど） |
| (h) | Leaf の呼び出し位置の制約 |
| (i) | 実行時と同じ判定を 1 か所に保つため |

「節」の関数は、型式の木を再帰で辿る処理を、節の Instance と `with` による子の出力の受け取りに置き換える（BC に再帰を足さない）。

## 関数ごとの表

行は関数の定義の行。件数は表の行の数で、関数（`const` の矢印関数を含み、クラスのメソッドと関数の中の関数を除く）とクラス（1 行にまとめる）を数える。

### go.ts（39 件）

| 関数 | 行 | 扱い | 区分・備考 |
|------|----|------|-----------|
| goIdentifier | 32 | 残す | (e) |
| goExported | 40 | 残す | (e)(g) |
| goParam | 46 | 残す | (e)(g) |
| goString | 52 | R | |
| goStrings | 56 | R | |
| handlerOptionsType | 63 | R | |
| handlerOptionField | 67 | R | |
| handlerSignature | 71 | R | |
| renderHandler | 80 | R | |
| goFields | 97 | 残す | (g) 列の桁揃え |
| goOptional | 112 | R | |
| goOptionalStrings | 116 | R | |
| goList | 120 | R | |
| goRead | 124 | R | |
| goWrite | 128 | R | |
| goNetwork | 132 | R | |
| goEffects | 136 | R | |
| goOptionDef | 140 | R | |
| goPolicyDef | 144 | R | |
| goExtractSpec | 148 | R | |
| goEntry | 160 | 対象外 | 引数の解析の入力。対象に戻す場合は R |
| goInts | 164 | 対象外 | 同上 |
| goPatternSpec | 168 | 対象外 | 同上 |
| goOptionSpec | 176 | 対象外 | 同上 |
| goArgumentSpec | 180 | 対象外 | 同上 |
| goConstraintSpec | 184 | 対象外 | 同上 |
| goNodeSpec | 189 | 対象外 | 同上 |
| generateProgram | 194 | R | |
| generatePolicy | 246 | R | |
| generateContract | 285 | R | |
| generateGo | 299 | 残す | (b) 呼び出しの起点。契約の YAML の処理系と各 Contract の呼び出しをつなぐ |
| goType | 317 | 節 | |
| goFieldType | 341 | 節 | |
| goStructFields | 347 | 節 | 桁揃えは goFields（残す） |
| generateGoTypes | 357 | R | |
| goArgString | 414 | R | |
| generateGoCommands | 422 | R | |
| generateGoSchemas | 470 | R | |
| goLiteral | 487 | 残す | (c) |

### php.ts（28 件）

| 関数 | 行 | 扱い | 区分・備考 |
|------|----|------|-----------|
| phpIdentifier | 20 | 残す | (e) |
| phpMethod | 30 | 残す | (e)(g) |
| phpVariable | 35 | 残す | (e)(g) |
| phpString | 41 | 残す | (g) コードポイントごとの置き換え |
| phpPlain | 58 | 残す | (c)(d) |
| phpStrings | 68 | R | |
| fileHeader | 72 | R | |
| handlerOptionsType | 77 | R | |
| handlerOptionShape | 81 | R | |
| phpHandlerSignature | 91 | R | |
| generateHandlers | 100 | R | |
| generateProgram | 130 | R | |
| generatePolicy | 187 | R | |
| generateContract | 221 | R | |
| generatePhp | 235 | 残す | (b)(e) 呼び出しの起点。namespace の照合に正規表現を使う |
| phpDocType | 268 | 節 | |
| phpDocLiteral | 296 | 残す | (e) |
| phpDocKey | 302 | 残す | (e) |
| phpDocShapeOf | 307 | R | |
| phpDocShape | 313 | R | |
| phpDocText | 318 | R | |
| phpPropertyType | 323 | 節 | |
| generatePhpTypes | 349 | R | |
| phpValueClass | 378 | R | |
| phpArgString | 395 | R | |
| generatePhpCommands | 404 | R | |
| generatePhpSchemas | 446 | R | 定数名の導出（id への正規表現）は命名の関数（残す）に寄せる |
| phpLiteral | 460 | 残す | (c) |

### python.ts（21 件）

| 関数 | 行 | 扱い | 区分・備考 |
|------|----|------|-----------|
| pythonIdentifier | 23 | 残す | (e) |
| pythonSnake | 33 | 残す | (e)(g) |
| pythonType | 38 | 残す | (e)(g) |
| pythonString | 43 | R | |
| pythonPlain | 48 | 残す | (c)(d) |
| pythonStrings | 58 | R | |
| handlerOptionsType | 64 | R | |
| handlerOptionType | 68 | R | |
| pythonHandlerSignature | 72 | R | |
| dispatchCall | 83 | R | |
| generateProgram | 89 | R | |
| generatePolicy | 162 | R | |
| generateContract | 178 | R | |
| generatePython | 190 | 残す | (b) 呼び出しの起点 |
| pythonLiteralValue | 220 | 残す | (d) enum の値 |
| pythonTypeOf | 225 | 節 | |
| typedDict | 250 | R | |
| generatePythonTypes | 258 | R | |
| generatePythonCommands | 293 | R | |
| generatePythonSchemas | 339 | R | 定数名の導出（正規表現）は命名の関数（残す）に寄せる |
| pythonJsonValue | 351 | 残す | (c)(d) |

### rust.ts（41 件）

| 関数 | 行 | 扱い | 区分・備考 |
|------|----|------|-----------|
| rustIdentifier | 30 | 残す | (e) |
| rustSnake | 41 | 残す | (e)(g) |
| rustType | 47 | 残す | (e)(g) |
| rustString | 52 | 残す | (g) コードポイントごとの置き換え |
| rsString | 75 | R | |
| rsStrings | 76 | R | |
| rsSome | 78 | R | |
| rsStruct | 82 | R | |
| rsVec | 88 | R | |
| rsRead | 90 | R | |
| rsWrite | 101 | R | |
| rsNetwork | 118 | R | |
| rsEffects | 129 | R | |
| rsOptionDef | 142 | R | |
| rsPolicyDef | 154 | R | |
| rsExtractSpec | 162 | R | |
| rsEntry | 183 | 対象外 | 引数の解析の入力。対象に戻す場合は R |
| rsInts | 193 | 対象外 | 同上 |
| rsPatternSpec | 195 | 対象外 | 同上 |
| rsOptionSpec | 215 | 対象外 | 同上 |
| rsArgumentSpec | 238 | 対象外 | 同上 |
| rsConstraintSpec | 256 | 対象外 | 同上 |
| rsNodeSpec | 268 | 対象外 | 同上 |
| rustStrings | 292 | R | |
| handlerOptionsType | 300 | R | |
| handlerOptionField | 304 | R | |
| rustHandlerSignature | 308 | R | |
| renderDispatchArm | 318 | R | |
| generateProgram | 333 | R | |
| generatePolicy | 418 | R | |
| generateContract | 441 | R | |
| generateRust | 455 | 残す | (b) 呼び出しの起点 |
| rustTypeOf | 483 | 節 | |
| rustFieldType | 505 | 節 | |
| rustVariants | 512 | 残す | (e)(f) |
| rustStructFields | 528 | R | |
| generateRustTypes | 532 | R | |
| rustArgString | 580 | 節 | 型式の木（配列の要素・alias）を辿る |
| generateRustCommands | 604 | R | |
| generateRustSchemas | 648 | R | |
| rustLiteral | 660 | 残す | (c) |

### typescript.ts（38 件）

| 関数 | 行 | 扱い | 区分・備考 |
|------|----|------|-----------|
| generateTypeScript | 43 | 残す | (a) runtime の写しを読み込む |
| generateIndex | 96 | R | |
| generateTypes | 120 | 写像 | |
| generateCommandTypes | 140 | 写像 | |
| buildExitResultVariant | 188 | 写像 | |
| resolveOutputType | 210 | 写像 | |
| generateCommands | 222 | R | |
| generateCommandFunction | 295 | R | |
| generateSchemas | 358 | R | schema の JSON の字下げ（WireValue の文字列化）は (d) として残す |
| generateSchemaType | 388 | 写像 | |
| generateAllOfSchemaType | 420 | 写像 | |
| jsonSchemaToTs | 472 | 写像 | |
| isCompound | 477 | 写像 | |
| typeToTs | 484 | 写像 | |
| refToTypeName | 514 | 写像 | |
| toPascalCase | 522 | 残す | (g) |
| toCamelCase | 527 | 残す | (g) |
| propertyName | 535 | 残す | (e) |
| propertyAccess | 540 | 残す | (e) |
| safeIdentifier | 554 | 残す | (e) |
| identifier | 567 | 残す | (e) |
| commandTypeName | 575 | 残す | (e)(g) |
| tsLiteral | 585 | 残す | (c)(d) |
| generateProgram | 606 | R | |
| buildHandlerSignature | 743 | R | |
| handlerOptionsType | 770 | R | |
| handlerOptionField | 780 | R | |
| handlerGlobalFields | 791 | op | 祖先の option の値を重ねる導出 |
| runtimeSources | 813 | 残す | (a) |
| importingRuntime | 836 | 残す | (a) |
| enclosingPackage | 845 | 残す | (a) |
| runtimePackage | 863 | 残す | (a) |
| reexportedRuntime | 917 | 残す | (a) 子の Node.js の処理を起動する |
| versionNumbers | 934 | 残す | (a)(e) |
| checkRuntimeImport | 945 | 残す | (a) |
| generatePolicyModule | 964 | R | |
| generateContractModule | 998 | R | |
| buildContractJson | 1016 | 残す | (b) YAML の処理系 |

### cli-model.ts（10 件）

| 関数 | 行 | 扱い | 区分・備考 |
|------|----|------|-----------|
| buildPolicyDefinitions | 159 | op | |
| prefixKey | 168 | 対象外 | 命令の木の段の鍵。commander-tree.ts:169 に同じ実装がある |
| optionRegistrations | 177 | 対象外 | 引数の解析の入力（option の登録）。対象に戻す場合は op |
| valueRules | 211 | 対象外 | 引数の解析の値の規則。対象に戻す場合は op |
| integerBound | 243 | 対象外 | 同上。対象に戻す場合は (g) |
| decimalBound | 253 | 対象外 | 同上。対象に戻す場合は (g) |
| argumentRegistrations | 271 | 対象外 | 引数の解析の入力。対象に戻す場合は op |
| constraintRegistrations | 289 | 対象外 | 同上 |
| assertProgramOptions | 324 | 対象外 | program が option を登録できるかの照合。対象に戻す場合は (d) |
| buildProgramModel | 374 | 対象外 | 命令の木の model。executable・effects・extract の有無は op に移す |

### commander-tree.ts（12 件と 1 クラス）

全て対象外（引数の解析の入力）。対象に戻す場合は全て残す (b)（commander で木を組み、その内部を読む）。readNode は (c) も該当する。

| 関数 | 行 |
|------|----|
| DeclaredNameOption（クラス） | 94 |
| readRules | 114 |
| addOption | 136 |
| addRegistration | 143 |
| argumentToken | 157 |
| addArguments | 162 |
| prefixKey | 169 |
| noop | 173 |
| replay | 176 |
| internals | 255 |
| readOption | 259 |
| readNode | 276 |
| buildCommandTree | 338 |

### type-model.ts（7 件と 1 クラス）

| 関数 | 行 | 扱い | 区分・備考 |
|------|----|------|-----------|
| refName | 37 | 写像 | `$ref` の末尾の名前 |
| schemaType | 43 | 写像 | |
| Namer（クラス） | 139 | 残す | (f)(g) 使用済みの名前の集合と連番 |
| sameType | 155 | 節 | buildTypeModel の後続の置き換え |
| mergeFields | 160 | 節 | 同上 |
| buildTypeModel | 184 | 節 | 同上。内部の recordFields・flatten・name を含む |
| optionField | 279 | 写像 | |
| commandTypes | 285 | 節 | buildTypeModel の後続の置き換え |

### pattern.ts（5 件と 3 クラス）

全て対象外（引数の解析の pattern の automaton。runtime-spec.ts の patternsOf からだけ呼ばれる）。対象に戻す場合は全て残す (c)(e)。

| 関数 | 行 |
|------|----|
| PatternError（クラス） | 17 |
| normalized | 36 |
| complement | 47 |
| classEscape | 73 |
| isHex | 85 |
| Parser（クラス） | 89 |
| Builder（クラス） | 344 |
| compilePattern | 388 |

### runtime-spec.ts（21 件）

| 関数 | 行 | 扱い | 区分・備考 |
|------|----|------|-----------|
| handlerOptionsName | 28 | R | |
| optionCandidateKey | 91 | 対象外 | 引数の解析の候補の並び。対象に戻す場合は (g) |
| sortSuggestions | 95 | 対象外 | 同上。対象に戻す場合は (g)（`Intl.Collator`） |
| entryOf | 108 | 対象外 | 引数の解析の入力。対象に戻す場合は op |
| commandAt | 119 | 対象外 | 同上 |
| patternsOf | 124 | 対象外 | 同上。対象に戻す場合は (c)(e) |
| optionSpec | 134 | 対象外 | 同上。対象に戻す場合は op |
| argumentSpec | 157 | 対象外 | 同上 |
| constraintSpec | 175 | 対象外 | 同上 |
| pathOf | 186 | 対象外 | 同上 |
| nodeSpecs | 190 | 対象外 | 命令の木の平坦化。対象に戻す場合は節 |
| height | 215 | 対象外 | 同上 |
| treeInput | 220 | 対象外 | 同上 |
| uniqueCommands | 225 | op | |
| handlerOptionType | 230 | op | |
| handlerOptionSpec | 235 | op | |
| specCommand | 244 | op | command の写像 |
| jsonAt | 261 | 残す | (b)(d) |
| entryAt | 266 | 残す | (b)(d) |
| buildExtract | 273 | 残す | (b)(d) YAML の処理系の結果を辿る |
| buildRuntimeSpec | 349 | 残す | (b) 呼び出しの起点 |

### 件数

| ファイル | 件数 | R | 節 | 写像 | op | 残す | 対象外 |
|----------|------|---|----|------|----|------|--------|
| go.ts | 39 | 23 | 3 | 0 | 0 | 6 | 7 |
| php.ts | 28 | 17 | 2 | 0 | 0 | 9 | 0 |
| python.ts | 21 | 13 | 1 | 0 | 0 | 7 | 0 |
| rust.ts | 41 | 24 | 3 | 0 | 0 | 7 | 7 |
| typescript.ts | 38 | 10 | 0 | 10 | 1 | 17 | 0 |
| cli-model.ts | 10 | 0 | 0 | 0 | 1 | 0 | 9 |
| commander-tree.ts | 13 | 0 | 0 | 0 | 0 | 0 | 13 |
| type-model.ts | 8 | 0 | 4 | 3 | 0 | 1 | 0 |
| pattern.ts | 8 | 0 | 0 | 0 | 0 | 0 | 8 |
| runtime-spec.ts | 21 | 1 | 0 | 0 | 4 | 4 | 12 |
| 計 | 227 | 88 | 13 | 13 | 6 | 51 | 56 |

## 残す処理の表

behaviors に移さずに残す処理（上の表の「残す」）を、理由の区分ごとにまとめる。

| 区分 | ファイル: 関数 |
|------|----------------|
| (a) | typescript.ts: generateTypeScript・runtimeSources・importingRuntime・enclosingPackage・runtimePackage・reexportedRuntime・versionNumbers・checkRuntimeImport |
| (b) | go.ts: generateGo／php.ts: generatePhp／python.ts: generatePython／rust.ts: generateRust／typescript.ts: buildContractJson／runtime-spec.ts: jsonAt・entryAt・buildExtract・buildRuntimeSpec |
| (c) | go.ts: goLiteral／php.ts: phpPlain・phpLiteral／python.ts: pythonPlain・pythonJsonValue／rust.ts: rustLiteral／typescript.ts: tsLiteral |
| (d) | php.ts: phpPlain／python.ts: pythonPlain・pythonLiteralValue・pythonJsonValue／typescript.ts: tsLiteral・generateSchemas の schema の字下げ／runtime-spec.ts: jsonAt・entryAt・buildExtract |
| (e) | go.ts: goIdentifier・goExported・goParam／php.ts: phpIdentifier・phpMethod・phpVariable・phpDocLiteral・phpDocKey・generatePhp／python.ts: pythonIdentifier・pythonSnake・pythonType／rust.ts: rustIdentifier・rustSnake・rustType・rustVariants／typescript.ts: propertyName・propertyAccess・safeIdentifier・identifier・commandTypeName・versionNumbers |
| (f) | rust.ts: rustVariants／type-model.ts: Namer |
| (g) | go.ts: goExported・goParam・goFields／php.ts: phpMethod・phpVariable・phpString／python.ts: pythonSnake・pythonType／rust.ts: rustSnake・rustType・rustString／typescript.ts: toPascalCase・toCamelCase・commandTypeName／type-model.ts: Namer |
| (h) | 該当なし |
| (i) | 該当なし |

対象外（引数の解析）の処理は、commander-tree.ts と pattern.ts の全部、cli-model.ts の option・引数・制約の登録の導出、runtime-spec.ts の命令の木の平坦化と候補の並び、go.ts・rust.ts の命令の木の literal の出力である。
