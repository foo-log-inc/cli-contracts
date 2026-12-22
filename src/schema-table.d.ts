// compile-behaviors が出力する同期の描画用関数と標準 Leaf の型。
declare module "*foo.log.contracts.cli.schema-table@1.0.0.js" {
  type Schema = import("./json-schema.js").JsonSchema;
  type Input = { self: import("./generated/contract-types.js").SchemaTable };
  export interface SchemaVisit {
    parent: number;
    keyword: string;
    name: string;
    type: string;
    required: boolean;
    description: string;
    ref: string;
    schema: Schema;
  }
  export interface SchemaProperty {
    name: string;
    required: boolean;
    type: unknown;
    enum: unknown[] | null;
  }
  export const operationLeaves: {
    walkSchema(schema: Schema): SchemaVisit[];
    schemaProperties(schema: Schema): SchemaProperty[];
    jsonText(value: unknown): string;
  };
  export function bindJson(handlers: object): {
    row(input: Input): { show: boolean; path: string; children: string };
    displayType(input: Input): string;
    anchor(input: Input): string;
    refName(input: Input): string;
  };
}
