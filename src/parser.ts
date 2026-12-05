import { readFile } from "node:fs/promises";
import { parse as parseYaml } from "yaml";
import type { CliContractsDocument, CliContractsConfig } from "./generated/contract-types.js";
import { structureFailure } from "./contract-source.js";
import { resolveContractFile } from "./resolver/resolve.js";

export class ParseError extends Error {
  constructor(
    message: string,
    public readonly filePath: string,
    public readonly cause?: Error,
  ) {
    super(`${filePath}: ${message}`);
    this.name = "ParseError";
  }
}

export async function parseContractFile(
  filePath: string,
): Promise<CliContractsDocument> {
  const result = await resolveContractFile(filePath);
  return result.document;
}

export async function parseContractString(
  content: string,
  filePath = "<string>",
): Promise<CliContractsDocument> {
  const raw = parseYamlContent(content, filePath);
  if (
    typeof raw === "object" &&
    raw !== null &&
    !Array.isArray(raw) &&
    "extends" in raw
  ) {
    throw new ParseError(
      "Document has 'extends' field; use resolveContractString() for overlay resolution",
      filePath,
    );
  }
  const failure = await structureFailure("cli.document", raw);
  if (failure !== undefined) throw new ParseError(failure, filePath);
  return raw as CliContractsDocument;
}

export async function parseConfigFile(
  filePath: string,
): Promise<CliContractsConfig> {
  const content = await readFileContent(filePath);
  return parseConfigString(content, filePath);
}

export async function parseConfigString(
  content: string,
  filePath = "<string>",
): Promise<CliContractsConfig> {
  const raw = parseYamlContent(content, filePath);
  const failure = await structureFailure("cli.config", raw);
  if (failure !== undefined) throw new ParseError(failure, filePath);
  return raw as CliContractsConfig;
}

async function readFileContent(filePath: string): Promise<string> {
  try {
    return await readFile(filePath, "utf-8");
  } catch (err) {
    throw new ParseError(
      `Cannot read file: ${(err as Error).message}`,
      filePath,
      err as Error,
    );
  }
}

function parseYamlContent(content: string, filePath: string): unknown {
  try {
    return parseYaml(content);
  } catch (err) {
    throw new ParseError(
      `Invalid YAML: ${(err as Error).message}`,
      filePath,
      err as Error,
    );
  }
}
