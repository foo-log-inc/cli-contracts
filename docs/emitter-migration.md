# src/generators の emitter の移行の表

src/generators の emitter を、ssot-contracts の binding・Relation・operation と Renderer Contract に移すときの、関数ごとの扱いを示す。

## 扱いの記号

| 記号 | 意味 |
|------|------|
| R | Renderer Contract に移す。生成物の文字列を組み立てる処理。 |
| 節 | 型式（`TypeExpr`）の木を再帰で辿る処理。再帰は Leaf のモジュール（src/type-expr.ts）の関数で行い（区分 (c)）、宣言の組み立ては binding の Instance と operation、出力は Renderer Contract で行う。 |
| 写像 | 置き換えた写像（typescript.ts の types.ts の生成）。JSON Schema の型式の導出と書式（`schemaType`・`refName`・`optionField`・`optionTakesManyValues`・`typeToTs`・`isCompound`・`propertyName`）は src/type-expr.ts に 1 つずつ置き、Leaf `TsTypeExpr`（Contract foo.log.contracts.ts.* の Behavior が呼ぶ）と type-model.ts・typescript.ts・option-flags.ts が使う。 |
| op | operation に移す。契約から値を導く処理（出力の文字列を作らない）。 |
| 残す | behaviors に移さずに残す。理由を下の区分で示す。 |
| 対象外 | 移行の対象にしない。program の引数の解析は各言語の CLI ライブラリ（TypeScript は commander、Go は Cobra、Rust は clap、Python は argparse、PHP は Symfony Console）が行い、その入力（命令の木・option と引数の登録・pattern の automaton・値の規則）を作る処理は移行の対象にしない。 |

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

「節」の関数の再帰は src/type-expr.ts の Leaf のモジュールの関数で行い（区分 (c)。BC に再帰を足さない）、Behavior はその出力から宣言を組み立てる。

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
| goEntry | 158 | 対象外 | 引数の解析の入力。対象に戻す場合は R |
| goInts | 162 | 対象外 | 同上 |
| goPatternSpec | 166 | 対象外 | 同上 |
| goOptionSpec | 174 | 対象外 | 同上 |
| goArgumentSpec | 178 | 対象外 | 同上 |
| goConstraintSpec | 182 | 対象外 | 同上 |
| goNodeSpec | 187 | 対象外 | 同上 |
| generateProgram | 191 | R | |
| generatePolicy | 254 | R | |
| generateContract | 293 | R | |
| generateGo | 307 | 残す | (b) 呼び出しの起点。契約の YAML の処理系と各 Contract の呼び出しをつなぐ |
| goType | 325 | 節 | |
| goFieldType | 349 | 節 | |
| goStructFields | 355 | 節 | 桁揃えは goFields（残す） |
| generateGoTypes | 365 | R | |
| goArgString | 422 | R | |
| generateGoCommands | 430 | R | |
| generateGoSchemas | 478 | R | |
| goLiteral | 495 | 残す | (c) |

### php.ts（28 件）

| 関数 | 行 | 扱い | 区分・備考 |
|------|----|------|-----------|
| phpIdentifier | 17 | 残す | (e) |
| phpMethod | 27 | 残す | (e)(g) |
| phpVariable | 32 | 残す | (e)(g) |
| phpString | 38 | 残す | (g) コードポイントごとの置き換え |
| phpPlain | 55 | 残す | (c)(d) |
| phpStrings | 65 | R | |
| fileHeader | 69 | R | |
| handlerOptionsType | 74 | R | |
| handlerOptionShape | 78 | R | |
| phpHandlerSignature | 88 | R | |
| generateHandlers | 97 | R | |
| generateProgram | 127 | R | |
| generatePolicy | 183 | R | |
| generateContract | 217 | R | |
| generatePhp | 231 | 残す | (b)(e) 呼び出しの起点。namespace の照合に正規表現を使う |
| phpDocType | 264 | 節 | |
| phpDocLiteral | 292 | 残す | (e) |
| phpDocKey | 298 | 残す | (e) |
| phpDocShapeOf | 303 | R | |
| phpDocShape | 309 | R | |
| phpDocText | 314 | R | |
| phpPropertyType | 319 | 節 | |
| generatePhpTypes | 345 | R | |
| phpValueClass | 374 | R | |
| phpArgString | 391 | R | |
| generatePhpCommands | 400 | R | |
| generatePhpSchemas | 442 | R | 定数名の導出（id への正規表現）は命名の関数（残す）に寄せる |
| phpLiteral | 456 | 残す | (c) |

### python.ts（21 件）

| 関数 | 行 | 扱い | 区分・備考 |
|------|----|------|-----------|
| pythonIdentifier | 20 | 残す | (e) |
| pythonSnake | 30 | 残す | (e)(g) |
| pythonType | 35 | 残す | (e)(g) |
| pythonString | 40 | R | |
| pythonPlain | 45 | 残す | (c)(d) |
| pythonStrings | 55 | R | |
| handlerOptionsType | 61 | R | |
| handlerOptionType | 65 | R | |
| pythonHandlerSignature | 69 | R | |
| dispatchCall | 80 | R | |
| generateProgram | 86 | R | |
| generatePolicy | 158 | R | |
| generateContract | 174 | R | |
| generatePython | 186 | 残す | (b) 呼び出しの起点 |
| pythonLiteralValue | 216 | 残す | (d) enum の値 |
| pythonTypeOf | 221 | 節 | |
| typedDict | 246 | R | |
| generatePythonTypes | 254 | R | |
| generatePythonCommands | 289 | R | |
| generatePythonSchemas | 335 | R | 定数名の導出（正規表現）は命名の関数（残す）に寄せる |
| pythonJsonValue | 347 | 残す | (c)(d) |

### rust.ts（42 件）

| 関数 | 行 | 扱い | 区分・備考 |
|------|----|------|-----------|
| rustIdentifier | 26 | 残す | (e) |
| rustSnake | 37 | 残す | (e)(g) |
| rustType | 43 | 残す | (e)(g) |
| rustString | 48 | 残す | (g) コードポイントごとの置き換え |
| rsString | 71 | R | |
| rsStrings | 72 | R | |
| rsSome | 74 | R | |
| rsStruct | 78 | R | |
| rsVec | 84 | R | |
| rsRead | 86 | R | |
| rsWrite | 97 | R | |
| rsNetwork | 114 | R | |
| rsEffects | 125 | R | |
| rsOptionDef | 138 | R | |
| rsPolicyDef | 150 | R | |
| rsExtractSpec | 158 | R | |
| rsEntry | 179 | 対象外 | 引数の解析の入力。対象に戻す場合は R |
| rsInts | 189 | 対象外 | 同上 |
| rsPatternSpec | 191 | 対象外 | 同上 |
| rsOptionSpec | 211 | 対象外 | 同上 |
| rsArgumentSpec | 229 | 対象外 | 同上 |
| rsConstraintSpec | 247 | 対象外 | 同上 |
| rsNodeSpec | 259 | 対象外 | 同上 |
| rustStrings | 273 | R | |
| handlerOptionsType | 281 | R | |
| handlerOptionField | 285 | R | |
| rustHandlerSignature | 289 | R | |
| renderDispatchArm | 299 | R | |
| rsRegistrations | 314 | 対象外 | 引数の解析の入力（命令の木の登録）を Rust の literal にする。対象に戻す場合は R |
| generateProgram | 320 | R | |
| generatePolicy | 410 | R | |
| generateContract | 433 | R | |
| generateRust | 447 | 残す | (b) 呼び出しの起点 |
| rustTypeOf | 475 | 節 | |
| rustFieldType | 497 | 節 | |
| rustVariants | 504 | 残す | (e)(f) |
| rustStructFields | 520 | R | |
| generateRustTypes | 524 | R | |
| rustArgString | 572 | 節 | 型式の木（配列の要素・alias）を辿る |
| generateRustCommands | 596 | R | |
| generateRustSchemas | 640 | R | |
| rustLiteral | 652 | 残す | (c) |

### typescript.ts（22 件）

types.ts の型の導出（写像）は、Contract foo.log.contracts.ts.*（contracts/ts-*.contract.yaml、behavior は contracts/behaviors/ts-types.ts）の
operation と Leaf `TsTypeExpr`（src/type-expr.ts）、Renderer Contract foo.log.contracts.ts-types（renderers/ts-types.renderer.yaml）が行う。

| 関数 | 行 | 扱い | 区分・備考 |
|------|----|------|-----------|
| generateTypeScript | 31 | 残す | (a) runtime の写しを読み込む |
| generateIndex | 79 | R | |
| generateTypes | 109 | 残す | (e)(g) 型の名前・field の鍵の導出と識別子の検査を、operation の出力の順に呼ぶ |
| generateCommands | 141 | R | |
| generateCommandFunction | 214 | R | |
| generateSchemas | 277 | R | schema の JSON の字下げ（WireValue の文字列化）は (d) として残す |
| toPascalCase | 309 | 残す | (g) |
| toCamelCase | 314 | 残す | (g) |
| propertyAccess | 321 | 残す | (e) 引用の規則は src/type-expr.ts の propertyName |
| safeIdentifier | 336 | 残す | (e) |
| identifier | 349 | 残す | (e) |
| commandTypeName | 357 | 残す | (e)(g) |
| tsLiteral | 367 | 残す | (c)(d) |
| generateProgram | 388 | R | |
| buildHandlerSignature | 532 | R | |
| handlerOptionsType | 559 | R | |
| handlerOptionField | 569 | R | |
| handlerGlobalFields | 580 | op | 祖先の option の値を重ねる導出 |
| runtimeSources | 602 | 残す | (a) |
| generatePolicyModule | 614 | R | |
| generateContractModule | 648 | R | |
| buildContractJson | 666 | 残す | (b) YAML の処理系 |

### cli-model.ts（10 件）

| 関数 | 行 | 扱い | 区分・備考 |
|------|----|------|-----------|
| buildPolicyDefinitions | 143 | op | |
| prefixKey | 152 | 対象外 | 命令の木の段の鍵 |
| optionRegistrations | 161 | 対象外 | 引数の解析の入力（option の登録）。対象に戻す場合は op |
| valueRules | 193 | 対象外 | 引数の解析の値の規則。対象に戻す場合は op |
| integerBound | 225 | 対象外 | 同上。対象に戻す場合は (g) |
| decimalBound | 235 | 対象外 | 同上。対象に戻す場合は (g) |
| argumentRegistrations | 253 | 対象外 | 引数の解析の入力。対象に戻す場合は op |
| constraintRegistrations | 271 | 対象外 | 同上 |
| assertProgramOptions | 306 | 対象外 | program が option を登録できるかの照合。対象に戻す場合は (d) |
| buildProgramModel | 356 | 対象外 | 命令の木の model。executable・effects・extract の有無は op に移す |

### type-model.ts（4 件と 1 クラス）

型式の導出（`schemaType`・`refName`・`optionField`）は src/type-expr.ts にあり、type-model.ts はそこから使う。

| 関数 | 行 | 扱い | 区分・備考 |
|------|----|------|-----------|
| Namer（クラス） | 72 | 残す | (f)(g) 使用済みの名前の集合と連番 |
| sameType | 88 | 節 | buildTypeModel の後続の置き換え |
| mergeFields | 93 | 節 | 同上 |
| buildTypeModel | 117 | 節 | 同上。内部の recordFields・flatten・name を含む |
| commandTypes | 206 | 節 | buildTypeModel の後続の置き換え |

### type-expr.ts（8 件と 1 クラス）

ssot.config.yaml の Leaf のモジュール。Behavior から呼ぶ Leaf `TsTypeExpr` と、全ての生成器が使う型式の導出と書式の関数を 1 つずつ置く。

| 関数 | 行 | 扱い | 区分・備考 |
|------|----|------|-----------|
| refName | 60 | 残す | (i) `$ref` の末尾の名前。全言語の型が使う |
| schemaType | 66 | 残す | (c) |
| optionTakesManyValues | 109 | 残す | (i) program の値の集め方と option の型の判定。option-flags.ts が export し直す |
| optionField | 119 | 残す | (i) 反復の option を配列にする規則 |
| propertyName | 128 | 残す | (e)(i) |
| isCompound | 133 | 残す | (i) |
| typeToTs | 144 | 残す | (c) 参照名を書く順に返す。識別子の検査は typescript.ts の generateTypes |
| fieldsOf | 181 | 残す | (c) |
| TsTypeExpr（クラス） | 187 | 残す | (c) Leaf。schemaTs・optionTs・componentParts |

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

### runtime-spec.ts（17 件）

| 関数 | 行 | 扱い | 区分・備考 |
|------|----|------|-----------|
| handlerOptionsName | 23 | R | |
| entryOf | 80 | 対象外 | 引数の解析の入力。対象に戻す場合は op |
| commandAt | 91 | 対象外 | 同上 |
| patternsOf | 96 | 対象外 | 同上。対象に戻す場合は (c)(e) |
| optionSpec | 106 | 対象外 | 同上。対象に戻す場合は op |
| argumentSpec | 124 | 対象外 | 同上 |
| constraintSpec | 142 | 対象外 | 同上 |
| emptyNode | 153 | 対象外 | 引数の解析の入力（命令の木の空の節） |
| registrations | 158 | 対象外 | 引数の解析の入力（command・option・引数の登録と命令の木の節）。対象に戻す場合は op |
| uniqueCommands | 233 | op | |
| handlerOptionType | 238 | op | |
| handlerOptionSpec | 243 | op | |
| specCommand | 252 | op | command の写像 |
| jsonAt | 269 | 残す | (b)(d) |
| entryAt | 274 | 残す | (b)(d) |
| buildExtract | 281 | 残す | (b)(d) YAML の処理系の結果を辿る |
| buildRuntimeSpec | 357 | 残す | (b) 呼び出しの起点 |

### 件数

| ファイル | 件数 | R | 節 | 写像 | op | 残す | 対象外 |
|----------|------|---|----|------|----|------|--------|
| go.ts | 39 | 23 | 3 | 0 | 0 | 6 | 7 |
| php.ts | 28 | 17 | 2 | 0 | 0 | 9 | 0 |
| python.ts | 21 | 13 | 1 | 0 | 0 | 7 | 0 |
| rust.ts | 42 | 24 | 3 | 0 | 0 | 7 | 8 |
| typescript.ts | 22 | 10 | 0 | 0 | 1 | 11 | 0 |
| cli-model.ts | 10 | 0 | 0 | 0 | 1 | 0 | 9 |
| type-model.ts | 5 | 0 | 4 | 0 | 0 | 1 | 0 |
| type-expr.ts | 9 | 0 | 0 | 0 | 0 | 9 | 0 |
| pattern.ts | 8 | 0 | 0 | 0 | 0 | 0 | 8 |
| runtime-spec.ts | 17 | 1 | 0 | 0 | 4 | 4 | 8 |
| 計 | 201 | 88 | 13 | 0 | 6 | 54 | 40 |

## 残す処理の表

behaviors に移さずに残す処理（上の表の「残す」）を、理由の区分ごとにまとめる。

| 区分 | ファイル: 関数 |
|------|----------------|
| (a) | typescript.ts: generateTypeScript・runtimeSources |
| (b) | go.ts: generateGo／php.ts: generatePhp／python.ts: generatePython／rust.ts: generateRust／typescript.ts: buildContractJson／runtime-spec.ts: jsonAt・entryAt・buildExtract・buildRuntimeSpec |
| (c) | go.ts: goLiteral／php.ts: phpPlain・phpLiteral／python.ts: pythonPlain・pythonJsonValue／rust.ts: rustLiteral／typescript.ts: tsLiteral／type-expr.ts: schemaType・typeToTs・fieldsOf・TsTypeExpr |
| (d) | php.ts: phpPlain／python.ts: pythonPlain・pythonLiteralValue・pythonJsonValue／typescript.ts: tsLiteral・generateSchemas の schema の字下げ／runtime-spec.ts: jsonAt・entryAt・buildExtract |
| (e) | go.ts: goIdentifier・goExported・goParam／php.ts: phpIdentifier・phpMethod・phpVariable・phpDocLiteral・phpDocKey・generatePhp／python.ts: pythonIdentifier・pythonSnake・pythonType／rust.ts: rustIdentifier・rustSnake・rustType・rustVariants／typescript.ts: generateTypes・propertyAccess・safeIdentifier・identifier・commandTypeName／type-expr.ts: propertyName |
| (f) | rust.ts: rustVariants／type-model.ts: Namer |
| (g) | go.ts: goExported・goParam・goFields／php.ts: phpMethod・phpVariable・phpString／python.ts: pythonSnake・pythonType／rust.ts: rustSnake・rustType・rustString／typescript.ts: generateTypes・toPascalCase・toCamelCase・commandTypeName／type-model.ts: Namer |
| (h) | 該当なし |
| (i) | type-expr.ts: refName・optionTakesManyValues・optionField・propertyName・isCompound |

対象外（引数の解析）の処理は、pattern.ts の全部、cli-model.ts の option・引数・制約の登録の導出、runtime-spec.ts の command・option・引数の登録と命令の木の節、go.ts・rust.ts の命令の木と登録の literal の出力である。
