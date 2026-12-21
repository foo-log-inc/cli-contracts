// npm run behaviors:generate で生成
export const propertyNames: Record<string, string[]> = {
  "CsvMetadata": [
    "delimiter",
    "quote_char",
    "header_rows",
    "footer_rows"
  ],
  "FileContract": [
    "mode",
    "exists",
    "media_type",
    "encoding",
    "schema",
    "csv"
  ],
  "Argument": [
    "name",
    "index",
    "required",
    "description",
    "schema",
    "file",
    "variadic"
  ],
  "EffectWrite": [
    "target",
    "description",
    "overwrite",
    "destructive",
    "idempotent",
    "idempotency_key",
    "idempotent_note"
  ],
  "EffectRead": [
    "target",
    "description"
  ],
  "ArtifactSlot": [
    "description",
    "direction"
  ],
  "Effects": [
    "risk_level",
    "reads",
    "writes",
    "network",
    "execution_mode",
    "requires_confirmation",
    "description",
    "overwrites"
  ],
  "DeprecationInfo": [
    "since",
    "message",
    "alternative"
  ],
  "Option": [
    "name",
    "aliases",
    "required",
    "value_name",
    "description",
    "schema",
    "file",
    "effects",
    "repeatable",
    "deprecated"
  ],
  "OutputContract": [
    "required",
    "format",
    "schema",
    "examples"
  ],
  "GeneratedFile": [
    "path",
    "required",
    "media_type",
    "encoding",
    "schema",
    "description"
  ],
  "Exit": [
    "description",
    "stdout",
    "stderr",
    "files"
  ],
  "Framing": [
    "type",
    "delimiter"
  ],
  "StreamContract": [
    "required",
    "format",
    "encoding",
    "framing",
    "schema",
    "item_schema",
    "flush"
  ],
  "Streams": [
    "stdin",
    "stdout",
    "stderr"
  ],
  "Signal": [
    "description"
  ],
  "Example": [
    "name",
    "description",
    "command",
    "args",
    "options",
    "expected_exit_code"
  ],
  "MemoryRef": [
    "id",
    "provider",
    "compat",
    "created_at",
    "parent_run_id"
  ],
  "MemoryRefSpec": [
    "input",
    "output"
  ],
  "HumanReview": [
    "required",
    "reason"
  ],
  "Rollback": [
    "supported",
    "notes"
  ],
  "XAgent": [
    "risk_level",
    "requires_confirmation",
    "idempotent",
    "side_effects",
    "safe_dry_run_option",
    "recommended_before_use",
    "execution_mode",
    "reads",
    "writes",
    "requires_network",
    "requires_secrets",
    "human_review",
    "rollback",
    "dsl_task",
    "dsl_workflow",
    "sideEffectNote",
    "requiresConfirmationWhen",
    "dangerousOptions",
    "idempotent_note"
  ],
  "Constraints": [
    "mutuallyExclusive",
    "requiredOneOf",
    "requiredTogether"
  ],
  "Command": [
    "path",
    "summary",
    "description",
    "usage",
    "arguments",
    "options",
    "effects",
    "constraints",
    "memory_ref",
    "streams",
    "signals",
    "exits",
    "examples",
    "deprecated",
    "x-agent"
  ],
  "EnvVar": [
    "description",
    "schema",
    "required",
    "sensitive"
  ],
  "Group": [
    "summary",
    "description"
  ],
  "CommandSet": [
    "executable",
    "summary",
    "description",
    "commands",
    "groups",
    "global_options",
    "env"
  ],
  "Info": [
    "title",
    "version",
    "description",
    "license",
    "contact"
  ],
  "Components": [
    "schemas",
    "examples",
    "exits",
    "stream_items",
    "file_schemas"
  ],
  "CliContractsDocument": [
    "cli_contracts",
    "info",
    "artifact_slots",
    "command_sets",
    "components"
  ]
};
