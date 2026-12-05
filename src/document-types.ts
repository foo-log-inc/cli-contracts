/**
 * The TypeScript types of the documents of cli-contracts: a cli-contract.yaml document, a cli-contracts.config.yaml
 * document, the x-agent of a command and the normalized document of the renderers.
 *
 * The roots (CliContractsDocument, CliContractsConfig, XAgent, NormalizedContext, MemoryRef, MarkdownGeneratorOptions) are
 * generated from the Contracts of contracts/ into ./generated/contract-types.ts (`npm run types:generate`). The names
 * below are the parts of those roots; each is a path into the generated type, so no member is declared twice.
 */
import type {
  CliContractsConfig,
  CliContractsDocument,
  MarkdownGeneratorOptions,
  MemoryRef,
  NormalizedContext,
  XAgent,
} from "./generated/contract-types.js";

export type { CliContractsConfig, CliContractsDocument, MarkdownGeneratorOptions, MemoryRef, NormalizedContext, XAgent };

// cli-contract.yaml
export type Info = CliContractsDocument["info"];
export type CommandSet = CliContractsDocument["command_sets"][string];
export type Command = CommandSet["commands"][string];
export type Argument = NonNullable<Command["arguments"]>[number];
export type Option = NonNullable<Command["options"]>[number];
export type FileContract = NonNullable<Option["file"]>;
export type CsvMetadata = NonNullable<FileContract["csv"]>;
export type Effects = NonNullable<Command["effects"]>;
export type RiskLevel = NonNullable<Effects["risk_level"]>;
export type ExecutionMode = NonNullable<Effects["execution_mode"]>;
export type EffectRead = Extract<NonNullable<Effects["reads"]>[number], object>;
export type EffectWrite = Extract<NonNullable<Effects["writes"]>[number], object>;
export type NetworkEffect = Exclude<NonNullable<Effects["network"]>, boolean>;
export type Constraints = NonNullable<Command["constraints"]>;
export type MemoryRefSpec = NonNullable<Command["memory_ref"]>;
export type Streams = NonNullable<Command["streams"]>;
export type StreamContract = NonNullable<Streams["stdin"]>;
export type Framing = NonNullable<StreamContract["framing"]>;
export type Signal = NonNullable<Command["signals"]>[string];
export type Exit = Command["exits"][string];
export type OutputContract = NonNullable<Exit["stdout"]>;
export type GeneratedFile = NonNullable<Exit["files"]>[number];
export type Example = NonNullable<Command["examples"]>[number];
export type EnvVar = NonNullable<CommandSet["env"]>[string];
export type Group = NonNullable<CommandSet["groups"]>[string];
export type Components = NonNullable<CliContractsDocument["components"]>;

// the x-agent of a command
export type HumanReview = NonNullable<XAgent["human_review"]>;
export type Rollback = NonNullable<XAgent["rollback"]>;

// cli-contracts.config.yaml
export type GeneratorConfig = NonNullable<CliContractsConfig["generators"]>[string];
export type ExecutionProfile = NonNullable<CliContractsConfig["execution_profiles"]>[string];

// the normalized document
export type NormalizedCommandSet = NormalizedContext["command_sets"][number];
export type NormalizedCommand = NormalizedCommandSet["commands"][number];
export type NormalizedExit = NormalizedCommand["exits"][number];
export type NormalizedOption = NormalizedCommandSet["global_options"][number];
