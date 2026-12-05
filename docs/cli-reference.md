# CLI Contracts CLI

Contract definition for the cli-contracts command line tool itself. This is a self-referential contract: cli-contracts defines its own interface using the CLI Contracts specification.

**Version:** 0.36.3

## Table of Contents

- [cli-contracts](#cli-contracts)
  - [init](#cli-contracts-init)
  - [version-sync](#cli-contracts-version-sync)
  - [validate](#cli-contracts-validate)
  - [resolve](#cli-contracts-resolve)
  - [generate](#cli-contracts-generate)
  - [docs](#cli-contracts-docs)
  - [test](#cli-contracts-test)
  - [diff](#cli-contracts-diff)
  - [propose-agent-policy](#cli-contracts-propose-agent-policy)
  - [audit](#cli-contracts-audit)
  - [extract](#cli-contracts-extract)
  - [propose-tests](#cli-contracts-propose-tests)
  - [explain-diff](#cli-contracts-explain-diff)
  - [check-reference](#cli-contracts-check-reference)
  - [suggest](#cli-contracts-suggest)
  - [bundle](#cli-contracts-bundle)
  - [agents](#cli-contracts-agents)

---

## cli-contracts

Contract-first specification and toolchain for CLI interfaces.

### Global Options

| Option | Aliases | Required | Default | Description |
|---|---|---|---|---|
| `--config` | -c | No | `"cli-contracts.config.yaml"` | Path to cli-contracts.config.yaml. |
| `--verbose` | -v | No | `false` | Enable verbose output. |
| `--format` | -F | No | `"yaml"` | Output format for structured results (core commands only). Overrides the per-exit declared format at runtime; exit format declarations represent the default when this option is not explicitly set. Does NOT apply to LLM-powered commands which use --report-format instead. Precedence: core commands use --format; LLM commands use --report-format; --format is ignored by LLM commands. |
| `--quiet` | -q | No | `false` | Suppress informational/verbose output only. Does NOT suppress the primary structured stdout (schema guarantees remain valid). Only affects supplementary human-readable messages. |
| `--version` | -V | No |  | Print version and exit. |
| `--help` | -h | No |  | Show help and exit. |

### Environment Variables

| Variable | Description |
|---|---|
| `GEMINI_API_KEY` | API key for the Gemini adapter (required when --adapter=gemini). |
| `OPENAI_API_KEY` | API key for the OpenAI adapter (required when --adapter=openai). |
| `ANTHROPIC_API_KEY` | API key for the Claude adapter (required when --adapter=claude). |

### init

Initialize a contract file or project layout.

Generates a starter cli-contract.yaml (and optionally cli-contracts.config.yaml) in the current directory.

**Usage:**

```
cli-contracts init
```
```
cli-contracts init --name foo
```
```
cli-contracts init --name foo --multi-command-set
```

#### Options

| Option | Aliases | Required | Default | Description |
|---|---|---|---|---|
| `--name` | -n | No |  | Executable name for the initial command set. |
| `--multi-command-set` | -m | No | `false` | Scaffold multiple command sets. |
| `--output` | -o | No | `"."` | Output directory. |
| `--with-config` |  | No | `false` | Also generate cli-contracts.config.yaml. |

#### Exit Codes

**Exit 0:** Project initialized successfully.

- **stdout:** format=`yaml`

  | Property | Type | Required | Description |
  |---|---|---|---|
  | `contractFile` | `string` | Yes | Path to the generated cli-contract.yaml. |
  | `configFile` | `string` | No | Path to the generated cli-contracts.config.yaml (if --with-config). |

  <details>
  <summary>JSON Schema</summary>

  ```json
  {
    "type": "object",
    "required": [
      "contractFile"
    ],
    "properties": {
      "contractFile": {
        "type": "string",
        "description": "Path to the generated cli-contract.yaml."
      },
      "configFile": {
        "type": "string",
        "description": "Path to the generated cli-contracts.config.yaml (if --with-config)."
      }
    }
  }
  ```

  </details>

- **Generated files:**
  - `{stdout.contractFile}` (application/yaml)
  - `{stdout.configFile}` (application/yaml) *(optional)*

**Exit 1:** Unexpected error.

- **stderr:** format=`json`

  | Property | Type | Required | Description |
  |---|---|---|---|
  | `code` | `string` | Yes |  |
  | `message` | `string` | Yes |  |
  | `details` | `Record<string, any>` | No |  |

  <details>
  <summary>JSON Schema</summary>

  ```json
  {
    "type": "object",
    "required": [
      "code",
      "message"
    ],
    "properties": {
      "code": {
        "type": "string"
      },
      "message": {
        "type": "string"
      },
      "details": {
        "type": "object",
        "additionalProperties": true
      }
    }
  }
  ```

  </details>

**Exit 2:** Invalid arguments.

- **stderr:** format=`json`

  | Property | Type | Required | Description |
  |---|---|---|---|
  | `code` | `string` | Yes |  |
  | `message` | `string` | Yes |  |
  | `details` | `Record<string, any>` | No |  |

  <details>
  <summary>JSON Schema</summary>

  ```json
  {
    "type": "object",
    "required": [
      "code",
      "message"
    ],
    "properties": {
      "code": {
        "type": "string"
      },
      "message": {
        "type": "string"
      },
      "details": {
        "type": "object",
        "additionalProperties": true
      }
    }
  }
  ```

  </details>

**Exit 4:** Target file already exists.

- **stderr:** format=`json`

  | Property | Type | Required | Description |
  |---|---|---|---|
  | `code` | `string` | Yes |  |
  | `message` | `string` | Yes |  |
  | `details` | `Record<string, any>` | No |  |

  <details>
  <summary>JSON Schema</summary>

  ```json
  {
    "type": "object",
    "required": [
      "code",
      "message"
    ],
    "properties": {
      "code": {
        "type": "string"
      },
      "message": {
        "type": "string"
      },
      "details": {
        "type": "object",
        "additionalProperties": true
      }
    }
  }
  ```

  </details>

---

### version-sync

Synchronize info.version with the package version.

Writes the version field of package.json into info.version of each contract file from config input.files, rewriting only that one line so the rest of the file keeps its formatting and comments. Runs as a plain command, so it works where npm lifecycle scripts are disabled by ignore-scripts.

**Usage:**

```
cli-contracts version-sync
```
```
cli-contracts version-sync --check
```
```
cli-contracts version-sync --file cli-contract.yaml --package-file package.json
```

#### Options

| Option | Aliases | Required | Default | Description |
|---|---|---|---|---|
| `--file` | -f | No |  | Contract file(s) to synchronize. Defaults to config input.files. |
| `--package-file` |  | No | `"package.json"` | Package manifest to read the version from. |
| `--check` |  | No | `false` | Compare only and exit 9 when a contract file is out of sync. |

#### Exit Codes

**Exit 0:** Contract files are in sync, or were updated.

- **stdout:** format=`yaml`

  | Property | Type | Required | Description |
  |---|---|---|---|
  | `packageVersion` | `string` | Yes | Version read from the package manifest. |
  | `checked` | `boolean` | Yes | True when --check was set, so no file was written. |
  | `inSync` | `boolean` | Yes | True when every contract file already declared this version. |
  | `files` | `object[]` | Yes |  |
  | `files[].file` | `string` | Yes | Contract file path. |
  | `files[].contractVersion` | `string` | Yes | info.version as found in the contract file. |
  | `files[].packageVersion` | `string` | Yes | Version read from the package manifest. |
  | `files[].status` | `"in-sync" \| "updated" \| "out-of-sync"` | Yes | in-sync when the versions already matched, updated when the file was rewritten, out-of-sync when --check found a difference. |

  <details>
  <summary>JSON Schema</summary>

  ```json
  {
    "type": "object",
    "required": [
      "packageVersion",
      "checked",
      "inSync",
      "files"
    ],
    "properties": {
      "packageVersion": {
        "type": "string",
        "description": "Version read from the package manifest."
      },
      "checked": {
        "type": "boolean",
        "description": "True when --check was set, so no file was written."
      },
      "inSync": {
        "type": "boolean",
        "description": "True when every contract file already declared this version."
      },
      "files": {
        "type": "array",
        "items": {
          "type": "object",
          "required": [
            "file",
            "contractVersion",
            "packageVersion",
            "status"
          ],
          "properties": {
            "file": {
              "type": "string",
              "description": "Contract file path."
            },
            "contractVersion": {
              "type": "string",
              "description": "info.version as found in the contract file."
            },
            "packageVersion": {
              "type": "string",
              "description": "Version read from the package manifest."
            },
            "status": {
              "type": "string",
              "enum": [
                "in-sync",
                "updated",
                "out-of-sync"
              ],
              "description": "in-sync when the versions already matched, updated when the file was rewritten, out-of-sync when --check found a difference."
            }
          }
        }
      }
    }
  }
  ```

  </details>

**Exit 1:** Unexpected error.

- **stderr:** format=`json`

  | Property | Type | Required | Description |
  |---|---|---|---|
  | `code` | `string` | Yes |  |
  | `message` | `string` | Yes |  |
  | `details` | `Record<string, any>` | No |  |

  <details>
  <summary>JSON Schema</summary>

  ```json
  {
    "type": "object",
    "required": [
      "code",
      "message"
    ],
    "properties": {
      "code": {
        "type": "string"
      },
      "message": {
        "type": "string"
      },
      "details": {
        "type": "object",
        "additionalProperties": true
      }
    }
  }
  ```

  </details>

**Exit 2:** Invalid arguments.

- **stderr:** format=`json`

  | Property | Type | Required | Description |
  |---|---|---|---|
  | `code` | `string` | Yes |  |
  | `message` | `string` | Yes |  |
  | `details` | `Record<string, any>` | No |  |

  <details>
  <summary>JSON Schema</summary>

  ```json
  {
    "type": "object",
    "required": [
      "code",
      "message"
    ],
    "properties": {
      "code": {
        "type": "string"
      },
      "message": {
        "type": "string"
      },
      "details": {
        "type": "object",
        "additionalProperties": true
      }
    }
  }
  ```

  </details>

**Exit 9:** A contract file is out of sync (--check only).

- **stdout:** format=`yaml`

  | Property | Type | Required | Description |
  |---|---|---|---|
  | `packageVersion` | `string` | Yes | Version read from the package manifest. |
  | `checked` | `boolean` | Yes | True when --check was set, so no file was written. |
  | `inSync` | `boolean` | Yes | True when every contract file already declared this version. |
  | `files` | `object[]` | Yes |  |
  | `files[].file` | `string` | Yes | Contract file path. |
  | `files[].contractVersion` | `string` | Yes | info.version as found in the contract file. |
  | `files[].packageVersion` | `string` | Yes | Version read from the package manifest. |
  | `files[].status` | `"in-sync" \| "updated" \| "out-of-sync"` | Yes | in-sync when the versions already matched, updated when the file was rewritten, out-of-sync when --check found a difference. |

  <details>
  <summary>JSON Schema</summary>

  ```json
  {
    "type": "object",
    "required": [
      "packageVersion",
      "checked",
      "inSync",
      "files"
    ],
    "properties": {
      "packageVersion": {
        "type": "string",
        "description": "Version read from the package manifest."
      },
      "checked": {
        "type": "boolean",
        "description": "True when --check was set, so no file was written."
      },
      "inSync": {
        "type": "boolean",
        "description": "True when every contract file already declared this version."
      },
      "files": {
        "type": "array",
        "items": {
          "type": "object",
          "required": [
            "file",
            "contractVersion",
            "packageVersion",
            "status"
          ],
          "properties": {
            "file": {
              "type": "string",
              "description": "Contract file path."
            },
            "contractVersion": {
              "type": "string",
              "description": "info.version as found in the contract file."
            },
            "packageVersion": {
              "type": "string",
              "description": "Version read from the package manifest."
            },
            "status": {
              "type": "string",
              "enum": [
                "in-sync",
                "updated",
                "out-of-sync"
              ],
              "description": "in-sync when the versions already matched, updated when the file was rewritten, out-of-sync when --check found a difference."
            }
          }
        }
      }
    }
  }
  ```

  </details>

#### Extensions

```yaml
x-agent:
  riskLevel: low
  requiresConfirmation: false
  idempotent: true
  sideEffects:
    - file_write
  sideEffectNote: Rewrites the info.version line of each contract file. --check makes the command read-only.
  safeDryRunOption: check
```

---

### validate

Validate contract files.

Validates contract syntax, JSON Schema conformance, $ref resolution, duplicate command IDs, option aliases, exit codes, stream definitions, file schema references, and config generator settings.

**Usage:**

```
cli-contracts validate
```
```
cli-contracts validate --file cli-contract.yaml
```
```
cli-contracts validate --strict
```

#### Options

| Option | Aliases | Required | Default | Description |
|---|---|---|---|---|
| `--file` | -f | No |  | Contract file(s) to validate. Defaults to config input.files. |
| `--strict` |  | No | `false` | Treat warnings as errors. |
| `--resolve-refs`, `--no-resolve-refs` |  | No | `true` | Resolve and validate external $ref targets. |

#### Exit Codes

**Exit 0:** All contracts are valid.

- **stdout:** format=`yaml`

  | Property | Type | Required | Description |
  |---|---|---|---|
  | `valid` | `boolean` | Yes |  |
  | `error_count` | `integer (min: 0)` | Yes |  |
  | `warning_count` | `integer (min: 0)` | Yes |  |
  | `errors` | `object[]` | Yes |  |
  | `errors[].path` | `string` | Yes | JSON pointer to the problematic location (e.g. /commandSets/foo/commands/init). |
  | `errors[].message` | `string` | Yes |  |
  | `errors[].rule` | `string` | Yes | Validation rule ID (e.g. duplicate-command-id, invalid-exit-code). |
  | `errors[].severity` | `"error" \| "warning"` | No |  |
  | `warnings` | `object[]` | Yes |  |
  | `warnings[].path` | `string` | Yes | JSON pointer to the problematic location (e.g. /commandSets/foo/commands/init). |
  | `warnings[].message` | `string` | Yes |  |
  | `warnings[].rule` | `string` | Yes | Validation rule ID (e.g. duplicate-command-id, invalid-exit-code). |
  | `warnings[].severity` | `"error" \| "warning"` | No |  |

  <details>
  <summary>JSON Schema</summary>

  ```json
  {
    "type": "object",
    "required": [
      "valid",
      "error_count",
      "warning_count",
      "errors",
      "warnings"
    ],
    "properties": {
      "valid": {
        "type": "boolean"
      },
      "error_count": {
        "type": "integer",
        "minimum": 0
      },
      "warning_count": {
        "type": "integer",
        "minimum": 0
      },
      "errors": {
        "type": "array",
        "items": {
          "type": "object",
          "required": [
            "path",
            "message",
            "rule"
          ],
          "properties": {
            "path": {
              "type": "string",
              "description": "JSON pointer to the problematic location (e.g. /commandSets/foo/commands/init)."
            },
            "message": {
              "type": "string"
            },
            "rule": {
              "type": "string",
              "description": "Validation rule ID (e.g. duplicate-command-id, invalid-exit-code)."
            },
            "severity": {
              "type": "string",
              "enum": [
                "error",
                "warning"
              ]
            }
          }
        }
      },
      "warnings": {
        "type": "array",
        "items": {
          "type": "object",
          "required": [
            "path",
            "message",
            "rule"
          ],
          "properties": {
            "path": {
              "type": "string",
              "description": "JSON pointer to the problematic location (e.g. /commandSets/foo/commands/init)."
            },
            "message": {
              "type": "string"
            },
            "rule": {
              "type": "string",
              "description": "Validation rule ID (e.g. duplicate-command-id, invalid-exit-code)."
            },
            "severity": {
              "type": "string",
              "enum": [
                "error",
                "warning"
              ]
            }
          }
        }
      }
    }
  }
  ```

  </details>

**Exit 1:** Unexpected error.

- **stderr:** format=`json`

  | Property | Type | Required | Description |
  |---|---|---|---|
  | `code` | `string` | Yes |  |
  | `message` | `string` | Yes |  |
  | `details` | `Record<string, any>` | No |  |

  <details>
  <summary>JSON Schema</summary>

  ```json
  {
    "type": "object",
    "required": [
      "code",
      "message"
    ],
    "properties": {
      "code": {
        "type": "string"
      },
      "message": {
        "type": "string"
      },
      "details": {
        "type": "object",
        "additionalProperties": true
      }
    }
  }
  ```

  </details>

**Exit 2:** Invalid arguments.

- **stderr:** format=`json`

  | Property | Type | Required | Description |
  |---|---|---|---|
  | `code` | `string` | Yes |  |
  | `message` | `string` | Yes |  |
  | `details` | `Record<string, any>` | No |  |

  <details>
  <summary>JSON Schema</summary>

  ```json
  {
    "type": "object",
    "required": [
      "code",
      "message"
    ],
    "properties": {
      "code": {
        "type": "string"
      },
      "message": {
        "type": "string"
      },
      "details": {
        "type": "object",
        "additionalProperties": true
      }
    }
  }
  ```

  </details>

**Exit 9:** Validation completed but found errors in the contract.

- **stdout:** format=`yaml`

  | Property | Type | Required | Description |
  |---|---|---|---|
  | `valid` | `boolean` | Yes |  |
  | `error_count` | `integer (min: 0)` | Yes |  |
  | `warning_count` | `integer (min: 0)` | Yes |  |
  | `errors` | `object[]` | Yes |  |
  | `errors[].path` | `string` | Yes | JSON pointer to the problematic location (e.g. /commandSets/foo/commands/init). |
  | `errors[].message` | `string` | Yes |  |
  | `errors[].rule` | `string` | Yes | Validation rule ID (e.g. duplicate-command-id, invalid-exit-code). |
  | `errors[].severity` | `"error" \| "warning"` | No |  |
  | `warnings` | `object[]` | Yes |  |
  | `warnings[].path` | `string` | Yes | JSON pointer to the problematic location (e.g. /commandSets/foo/commands/init). |
  | `warnings[].message` | `string` | Yes |  |
  | `warnings[].rule` | `string` | Yes | Validation rule ID (e.g. duplicate-command-id, invalid-exit-code). |
  | `warnings[].severity` | `"error" \| "warning"` | No |  |

  <details>
  <summary>JSON Schema</summary>

  ```json
  {
    "type": "object",
    "required": [
      "valid",
      "error_count",
      "warning_count",
      "errors",
      "warnings"
    ],
    "properties": {
      "valid": {
        "type": "boolean"
      },
      "error_count": {
        "type": "integer",
        "minimum": 0
      },
      "warning_count": {
        "type": "integer",
        "minimum": 0
      },
      "errors": {
        "type": "array",
        "items": {
          "type": "object",
          "required": [
            "path",
            "message",
            "rule"
          ],
          "properties": {
            "path": {
              "type": "string",
              "description": "JSON pointer to the problematic location (e.g. /commandSets/foo/commands/init)."
            },
            "message": {
              "type": "string"
            },
            "rule": {
              "type": "string",
              "description": "Validation rule ID (e.g. duplicate-command-id, invalid-exit-code)."
            },
            "severity": {
              "type": "string",
              "enum": [
                "error",
                "warning"
              ]
            }
          }
        }
      },
      "warnings": {
        "type": "array",
        "items": {
          "type": "object",
          "required": [
            "path",
            "message",
            "rule"
          ],
          "properties": {
            "path": {
              "type": "string",
              "description": "JSON pointer to the problematic location (e.g. /commandSets/foo/commands/init)."
            },
            "message": {
              "type": "string"
            },
            "rule": {
              "type": "string",
              "description": "Validation rule ID (e.g. duplicate-command-id, invalid-exit-code)."
            },
            "severity": {
              "type": "string",
              "enum": [
                "error",
                "warning"
              ]
            }
          }
        }
      }
    }
  }
  ```

  </details>

- **stderr:** format=`json` *(optional)*

  | Property | Type | Required | Description |
  |---|---|---|---|
  | `code` | `string` | Yes |  |
  | `message` | `string` | Yes |  |
  | `details` | `Record<string, any>` | No |  |

  <details>
  <summary>JSON Schema</summary>

  ```json
  {
    "type": "object",
    "required": [
      "code",
      "message"
    ],
    "properties": {
      "code": {
        "type": "string"
      },
      "message": {
        "type": "string"
      },
      "details": {
        "type": "object",
        "additionalProperties": true
      }
    }
  }
  ```

  </details>

---

### resolve

Resolve extends chain and dump merged contract.

Loads a contract with optional extends field, resolves the base chain (including merge operators $append and $replace), and outputs the fully merged contract document.

**Usage:**

```
cli-contracts resolve
```
```
cli-contracts resolve --file overlay.yaml
```
```
cli-contracts resolve --file overlay.yaml --format json
```

#### Options

| Option | Aliases | Required | Default | Description |
|---|---|---|---|---|
| `--file` | -f | No |  | Contract file to resolve. Defaults to config input.files. |

#### Exit Codes

**Exit 0:** Contract resolved successfully.

- **stdout:** format=`{globalOptions.format}`


  <details>
  <summary>JSON Schema</summary>

  ```json
  {
    "type": "object",
    "description": "Fully resolved CLI Contracts document (extends field stripped)."
  }
  ```

  </details>

**Exit 1:** Unexpected error (circular extends, merge error, etc.).

- **stderr:** format=`json`

  | Property | Type | Required | Description |
  |---|---|---|---|
  | `code` | `string` | Yes |  |
  | `message` | `string` | Yes |  |
  | `details` | `Record<string, any>` | No |  |

  <details>
  <summary>JSON Schema</summary>

  ```json
  {
    "type": "object",
    "required": [
      "code",
      "message"
    ],
    "properties": {
      "code": {
        "type": "string"
      },
      "message": {
        "type": "string"
      },
      "details": {
        "type": "object",
        "additionalProperties": true
      }
    }
  }
  ```

  </details>

**Exit 2:** Invalid arguments.

- **stderr:** format=`json`

  | Property | Type | Required | Description |
  |---|---|---|---|
  | `code` | `string` | Yes |  |
  | `message` | `string` | Yes |  |
  | `details` | `Record<string, any>` | No |  |

  <details>
  <summary>JSON Schema</summary>

  ```json
  {
    "type": "object",
    "required": [
      "code",
      "message"
    ],
    "properties": {
      "code": {
        "type": "string"
      },
      "message": {
        "type": "string"
      },
      "details": {
        "type": "object",
        "additionalProperties": true
      }
    }
  }
  ```

  </details>

---

### generate

Run code generators.

Runs one or more generators defined in cli-contracts.config.yaml. If no generator name is given, all enabled generators are run.

**Usage:**

```
cli-contracts generate
```
```
cli-contracts generate typescript
```
```
cli-contracts generate rust
```
```
cli-contracts generate markdown
```
```
cli-contracts generate custom-go
```

#### Arguments

| Name | Required | Description |
|---|---|---|
| `generators` *(variadic)* | No | Generator name(s) to run. If omitted, all enabled generators run. |

#### Options

| Option | Aliases | Required | Default | Description |
|---|---|---|---|---|
| `--file` | -f | No |  | Contract file(s) to use as input. |
| `--output` | -o | No |  | Override output directory. |
| `--dry-run` | -n | No | `false` | Show what would be generated without writing files. |
| `--clean` |  | No | `false` | Remove output directory before generating. |

#### Exit Codes

**Exit 0:** Generation succeeded.

- **stdout:** format=`yaml`

  | Property | Type | Required | Description |
  |---|---|---|---|
  | `generators` | `object[]` | Yes |  |
  | `generators[].name` | `string` | Yes | Generator name (e.g. typescript, rust, markdown). |
  | `generators[].status` | `"success" \| "skipped" \| "failed"` | Yes |  |
  | `generators[].files` | `string[]` | Yes | List of generated file paths. |
  | `generators[].error` | `string` | No | Error message if status is failed. |

  <details>
  <summary>JSON Schema</summary>

  ```json
  {
    "type": "object",
    "required": [
      "generators"
    ],
    "properties": {
      "generators": {
        "type": "array",
        "items": {
          "type": "object",
          "required": [
            "name",
            "status",
            "files"
          ],
          "properties": {
            "name": {
              "type": "string",
              "description": "Generator name (e.g. typescript, rust, markdown)."
            },
            "status": {
              "type": "string",
              "enum": [
                "success",
                "skipped",
                "failed"
              ]
            },
            "files": {
              "type": "array",
              "items": {
                "type": "string"
              },
              "description": "List of generated file paths."
            },
            "error": {
              "type": "string",
              "description": "Error message if status is failed."
            }
          }
        }
      }
    }
  }
  ```

  </details>

- **Generated files:**
  - `{stdout.generators[*].files[*]}` *(optional)*

**Exit 1:** Unexpected error.

- **stderr:** format=`json`

  | Property | Type | Required | Description |
  |---|---|---|---|
  | `code` | `string` | Yes |  |
  | `message` | `string` | Yes |  |
  | `details` | `Record<string, any>` | No |  |

  <details>
  <summary>JSON Schema</summary>

  ```json
  {
    "type": "object",
    "required": [
      "code",
      "message"
    ],
    "properties": {
      "code": {
        "type": "string"
      },
      "message": {
        "type": "string"
      },
      "details": {
        "type": "object",
        "additionalProperties": true
      }
    }
  }
  ```

  </details>

**Exit 2:** Invalid arguments or unknown generator name.

- **stderr:** format=`json`

  | Property | Type | Required | Description |
  |---|---|---|---|
  | `code` | `string` | Yes |  |
  | `message` | `string` | Yes |  |
  | `details` | `Record<string, any>` | No |  |

  <details>
  <summary>JSON Schema</summary>

  ```json
  {
    "type": "object",
    "required": [
      "code",
      "message"
    ],
    "properties": {
      "code": {
        "type": "string"
      },
      "message": {
        "type": "string"
      },
      "details": {
        "type": "object",
        "additionalProperties": true
      }
    }
  }
  ```

  </details>

**Exit 3:** Contract validation failed (generation aborted).

- **stdout:** format=`yaml`

  | Property | Type | Required | Description |
  |---|---|---|---|
  | `valid` | `boolean` | Yes |  |
  | `error_count` | `integer (min: 0)` | Yes |  |
  | `warning_count` | `integer (min: 0)` | Yes |  |
  | `errors` | `object[]` | Yes |  |
  | `errors[].path` | `string` | Yes | JSON pointer to the problematic location (e.g. /commandSets/foo/commands/init). |
  | `errors[].message` | `string` | Yes |  |
  | `errors[].rule` | `string` | Yes | Validation rule ID (e.g. duplicate-command-id, invalid-exit-code). |
  | `errors[].severity` | `"error" \| "warning"` | No |  |
  | `warnings` | `object[]` | Yes |  |
  | `warnings[].path` | `string` | Yes | JSON pointer to the problematic location (e.g. /commandSets/foo/commands/init). |
  | `warnings[].message` | `string` | Yes |  |
  | `warnings[].rule` | `string` | Yes | Validation rule ID (e.g. duplicate-command-id, invalid-exit-code). |
  | `warnings[].severity` | `"error" \| "warning"` | No |  |

  <details>
  <summary>JSON Schema</summary>

  ```json
  {
    "type": "object",
    "required": [
      "valid",
      "error_count",
      "warning_count",
      "errors",
      "warnings"
    ],
    "properties": {
      "valid": {
        "type": "boolean"
      },
      "error_count": {
        "type": "integer",
        "minimum": 0
      },
      "warning_count": {
        "type": "integer",
        "minimum": 0
      },
      "errors": {
        "type": "array",
        "items": {
          "type": "object",
          "required": [
            "path",
            "message",
            "rule"
          ],
          "properties": {
            "path": {
              "type": "string",
              "description": "JSON pointer to the problematic location (e.g. /commandSets/foo/commands/init)."
            },
            "message": {
              "type": "string"
            },
            "rule": {
              "type": "string",
              "description": "Validation rule ID (e.g. duplicate-command-id, invalid-exit-code)."
            },
            "severity": {
              "type": "string",
              "enum": [
                "error",
                "warning"
              ]
            }
          }
        }
      },
      "warnings": {
        "type": "array",
        "items": {
          "type": "object",
          "required": [
            "path",
            "message",
            "rule"
          ],
          "properties": {
            "path": {
              "type": "string",
              "description": "JSON pointer to the problematic location (e.g. /commandSets/foo/commands/init)."
            },
            "message": {
              "type": "string"
            },
            "rule": {
              "type": "string",
              "description": "Validation rule ID (e.g. duplicate-command-id, invalid-exit-code)."
            },
            "severity": {
              "type": "string",
              "enum": [
                "error",
                "warning"
              ]
            }
          }
        }
      }
    }
  }
  ```

  </details>

**Exit 5:** Generation partially failed.

- **stdout:** format=`yaml`

  | Property | Type | Required | Description |
  |---|---|---|---|
  | `generators` | `object[]` | Yes |  |
  | `generators[].name` | `string` | Yes | Generator name (e.g. typescript, rust, markdown). |
  | `generators[].status` | `"success" \| "skipped" \| "failed"` | Yes |  |
  | `generators[].files` | `string[]` | Yes | List of generated file paths. |
  | `generators[].error` | `string` | No | Error message if status is failed. |

  <details>
  <summary>JSON Schema</summary>

  ```json
  {
    "type": "object",
    "required": [
      "generators"
    ],
    "properties": {
      "generators": {
        "type": "array",
        "items": {
          "type": "object",
          "required": [
            "name",
            "status",
            "files"
          ],
          "properties": {
            "name": {
              "type": "string",
              "description": "Generator name (e.g. typescript, rust, markdown)."
            },
            "status": {
              "type": "string",
              "enum": [
                "success",
                "skipped",
                "failed"
              ]
            },
            "files": {
              "type": "array",
              "items": {
                "type": "string"
              },
              "description": "List of generated file paths."
            },
            "error": {
              "type": "string",
              "description": "Error message if status is failed."
            }
          }
        }
      }
    }
  }
  ```

  </details>

- **stderr:** format=`json`

  | Property | Type | Required | Description |
  |---|---|---|---|
  | `code` | `string` | Yes |  |
  | `message` | `string` | Yes |  |
  | `details` | `Record<string, any>` | No |  |

  <details>
  <summary>JSON Schema</summary>

  ```json
  {
    "type": "object",
    "required": [
      "code",
      "message"
    ],
    "properties": {
      "code": {
        "type": "string"
      },
      "message": {
        "type": "string"
      },
      "details": {
        "type": "object",
        "additionalProperties": true
      }
    }
  }
  ```

  </details>

#### Extensions

```yaml
x-agent:
  recommended_before_use:
    - Run with --dry-run first to preview generated files
```

---

### docs

Generate Markdown documentation.

Generates Markdown CLI reference documentation from the contract. A simplified interface for the markdown generator; does not support --clean or generator selection. Use "cli-contracts generate markdown" for full control.

**Usage:**

```
cli-contracts docs
```
```
cli-contracts docs --output docs/cli.md
```
```
cli-contracts docs --dry-run
```

#### Options

| Option | Aliases | Required | Default | Description |
|---|---|---|---|---|
| `--file` | -f | No |  | Contract file(s) to use as input. |
| `--output` | -o | No |  | Output file path. |
| `--dry-run` | -n | No | `false` | Show what would be generated without writing files. |

#### Exit Codes

**Exit 0:** Documentation generated successfully.

- **stdout:** format=`yaml`

  | Property | Type | Required | Description |
  |---|---|---|---|
  | `generators` | `object[]` | Yes |  |
  | `generators[].name` | `string` | Yes | Generator name (e.g. typescript, rust, markdown). |
  | `generators[].status` | `"success" \| "skipped" \| "failed"` | Yes |  |
  | `generators[].files` | `string[]` | Yes | List of generated file paths. |
  | `generators[].error` | `string` | No | Error message if status is failed. |

  <details>
  <summary>JSON Schema</summary>

  ```json
  {
    "type": "object",
    "required": [
      "generators"
    ],
    "properties": {
      "generators": {
        "type": "array",
        "items": {
          "type": "object",
          "required": [
            "name",
            "status",
            "files"
          ],
          "properties": {
            "name": {
              "type": "string",
              "description": "Generator name (e.g. typescript, rust, markdown)."
            },
            "status": {
              "type": "string",
              "enum": [
                "success",
                "skipped",
                "failed"
              ]
            },
            "files": {
              "type": "array",
              "items": {
                "type": "string"
              },
              "description": "List of generated file paths."
            },
            "error": {
              "type": "string",
              "description": "Error message if status is failed."
            }
          }
        }
      }
    }
  }
  ```

  </details>

- **Generated files:**
  - `{stdout.generators[*].files[*]}` (text/markdown) *(optional)*

**Exit 1:** Unexpected error.

- **stderr:** format=`json`

  | Property | Type | Required | Description |
  |---|---|---|---|
  | `code` | `string` | Yes |  |
  | `message` | `string` | Yes |  |
  | `details` | `Record<string, any>` | No |  |

  <details>
  <summary>JSON Schema</summary>

  ```json
  {
    "type": "object",
    "required": [
      "code",
      "message"
    ],
    "properties": {
      "code": {
        "type": "string"
      },
      "message": {
        "type": "string"
      },
      "details": {
        "type": "object",
        "additionalProperties": true
      }
    }
  }
  ```

  </details>

**Exit 2:** Invalid arguments.

- **stderr:** format=`json`

  | Property | Type | Required | Description |
  |---|---|---|---|
  | `code` | `string` | Yes |  |
  | `message` | `string` | Yes |  |
  | `details` | `Record<string, any>` | No |  |

  <details>
  <summary>JSON Schema</summary>

  ```json
  {
    "type": "object",
    "required": [
      "code",
      "message"
    ],
    "properties": {
      "code": {
        "type": "string"
      },
      "message": {
        "type": "string"
      },
      "details": {
        "type": "object",
        "additionalProperties": true
      }
    }
  }
  ```

  </details>

**Exit 3:** Contract validation failed (generation aborted).

- **stdout:** format=`yaml`

  | Property | Type | Required | Description |
  |---|---|---|---|
  | `valid` | `boolean` | Yes |  |
  | `error_count` | `integer (min: 0)` | Yes |  |
  | `warning_count` | `integer (min: 0)` | Yes |  |
  | `errors` | `object[]` | Yes |  |
  | `errors[].path` | `string` | Yes | JSON pointer to the problematic location (e.g. /commandSets/foo/commands/init). |
  | `errors[].message` | `string` | Yes |  |
  | `errors[].rule` | `string` | Yes | Validation rule ID (e.g. duplicate-command-id, invalid-exit-code). |
  | `errors[].severity` | `"error" \| "warning"` | No |  |
  | `warnings` | `object[]` | Yes |  |
  | `warnings[].path` | `string` | Yes | JSON pointer to the problematic location (e.g. /commandSets/foo/commands/init). |
  | `warnings[].message` | `string` | Yes |  |
  | `warnings[].rule` | `string` | Yes | Validation rule ID (e.g. duplicate-command-id, invalid-exit-code). |
  | `warnings[].severity` | `"error" \| "warning"` | No |  |

  <details>
  <summary>JSON Schema</summary>

  ```json
  {
    "type": "object",
    "required": [
      "valid",
      "error_count",
      "warning_count",
      "errors",
      "warnings"
    ],
    "properties": {
      "valid": {
        "type": "boolean"
      },
      "error_count": {
        "type": "integer",
        "minimum": 0
      },
      "warning_count": {
        "type": "integer",
        "minimum": 0
      },
      "errors": {
        "type": "array",
        "items": {
          "type": "object",
          "required": [
            "path",
            "message",
            "rule"
          ],
          "properties": {
            "path": {
              "type": "string",
              "description": "JSON pointer to the problematic location (e.g. /commandSets/foo/commands/init)."
            },
            "message": {
              "type": "string"
            },
            "rule": {
              "type": "string",
              "description": "Validation rule ID (e.g. duplicate-command-id, invalid-exit-code)."
            },
            "severity": {
              "type": "string",
              "enum": [
                "error",
                "warning"
              ]
            }
          }
        }
      },
      "warnings": {
        "type": "array",
        "items": {
          "type": "object",
          "required": [
            "path",
            "message",
            "rule"
          ],
          "properties": {
            "path": {
              "type": "string",
              "description": "JSON pointer to the problematic location (e.g. /commandSets/foo/commands/init)."
            },
            "message": {
              "type": "string"
            },
            "rule": {
              "type": "string",
              "description": "Validation rule ID (e.g. duplicate-command-id, invalid-exit-code)."
            },
            "severity": {
              "type": "string",
              "enum": [
                "error",
                "warning"
              ]
            }
          }
        }
      }
    }
  }
  ```

  </details>

---

### test

Run contract tests.

Executes contract test cases against a real CLI implementation. Uses execution profiles from cli-contracts.config.yaml to invoke commands.

**Usage:**

```
cli-contracts test
```
```
cli-contracts test --profile local
```
```
cli-contracts test --case users.import.success
```

#### Options

| Option | Aliases | Required | Default | Description |
|---|---|---|---|---|
| `--profile` | -p | No |  | Execution profile to use. |
| `--case` |  | No |  | Run a specific test case by ID. |
| `--cases-dir` |  | No |  | Directory containing test case YAML files. |
| `--timeout` | -t | No | `30000` | Timeout per test case in milliseconds. |
| `--bail` |  | No | `false` | Stop on first failure. |

#### Exit Codes

**Exit 0:** All tests passed.

- **stdout:** format=`yaml`

  | Property | Type | Required | Description |
  |---|---|---|---|
  | `total` | `integer (min: 0)` | Yes |  |
  | `passed` | `integer (min: 0)` | Yes |  |
  | `failed` | `integer (min: 0)` | Yes |  |
  | `skipped` | `integer (min: 0)` | Yes |  |
  | `durationMs` | `integer (min: 0)` | No |  |
  | `cases` | `object[]` | Yes |  |
  | `cases[].id` | `string` | Yes | Test case ID. |
  | `cases[].status` | `"passed" \| "failed" \| "skipped"` | Yes |  |
  | `cases[].durationMs` | `integer (min: 0)` | No |  |
  | `cases[].violations` | `object[]` | No |  |
  | `cases[].violations[].type` | `enum(7 values)` | Yes |  |
  | `cases[].violations[].message` | `string` | Yes |  |
  | `cases[].violations[].expected` | `any` | No | Expected value or schema excerpt. |
  | `cases[].violations[].actual` | `any` | No | Actual value received. |

  <details>
  <summary>JSON Schema</summary>

  ```json
  {
    "type": "object",
    "required": [
      "total",
      "passed",
      "failed",
      "skipped",
      "cases"
    ],
    "properties": {
      "total": {
        "type": "integer",
        "minimum": 0
      },
      "passed": {
        "type": "integer",
        "minimum": 0
      },
      "failed": {
        "type": "integer",
        "minimum": 0
      },
      "skipped": {
        "type": "integer",
        "minimum": 0
      },
      "durationMs": {
        "type": "integer",
        "minimum": 0
      },
      "cases": {
        "type": "array",
        "items": {
          "type": "object",
          "required": [
            "id",
            "status"
          ],
          "properties": {
            "id": {
              "type": "string",
              "description": "Test case ID."
            },
            "status": {
              "type": "string",
              "enum": [
                "passed",
                "failed",
                "skipped"
              ]
            },
            "durationMs": {
              "type": "integer",
              "minimum": 0
            },
            "violations": {
              "type": "array",
              "items": {
                "type": "object",
                "required": [
                  "type",
                  "message"
                ],
                "properties": {
                  "type": {
                    "type": "string",
                    "enum": [
                      "exit_code_mismatch",
                      "stdout_schema_mismatch",
                      "stderr_schema_mismatch",
                      "stdout_format_mismatch",
                      "stderr_format_mismatch",
                      "file_missing",
                      "file_schema_mismatch"
                    ]
                  },
                  "message": {
                    "type": "string"
                  },
                  "expected": {
                    "description": "Expected value or schema excerpt."
                  },
                  "actual": {
                    "description": "Actual value received."
                  }
                }
              }
            }
          }
        }
      }
    }
  }
  ```

  </details>

**Exit 1:** Unexpected error.

- **stderr:** format=`json`

  | Property | Type | Required | Description |
  |---|---|---|---|
  | `code` | `string` | Yes |  |
  | `message` | `string` | Yes |  |
  | `details` | `Record<string, any>` | No |  |

  <details>
  <summary>JSON Schema</summary>

  ```json
  {
    "type": "object",
    "required": [
      "code",
      "message"
    ],
    "properties": {
      "code": {
        "type": "string"
      },
      "message": {
        "type": "string"
      },
      "details": {
        "type": "object",
        "additionalProperties": true
      }
    }
  }
  ```

  </details>

**Exit 2:** Invalid arguments or missing profile.

- **stderr:** format=`json`

  | Property | Type | Required | Description |
  |---|---|---|---|
  | `code` | `string` | Yes |  |
  | `message` | `string` | Yes |  |
  | `details` | `Record<string, any>` | No |  |

  <details>
  <summary>JSON Schema</summary>

  ```json
  {
    "type": "object",
    "required": [
      "code",
      "message"
    ],
    "properties": {
      "code": {
        "type": "string"
      },
      "message": {
        "type": "string"
      },
      "details": {
        "type": "object",
        "additionalProperties": true
      }
    }
  }
  ```

  </details>

**Exit 3:** Contract validation failed (tests aborted).

- **stdout:** format=`yaml`

  | Property | Type | Required | Description |
  |---|---|---|---|
  | `valid` | `boolean` | Yes |  |
  | `error_count` | `integer (min: 0)` | Yes |  |
  | `warning_count` | `integer (min: 0)` | Yes |  |
  | `errors` | `object[]` | Yes |  |
  | `errors[].path` | `string` | Yes | JSON pointer to the problematic location (e.g. /commandSets/foo/commands/init). |
  | `errors[].message` | `string` | Yes |  |
  | `errors[].rule` | `string` | Yes | Validation rule ID (e.g. duplicate-command-id, invalid-exit-code). |
  | `errors[].severity` | `"error" \| "warning"` | No |  |
  | `warnings` | `object[]` | Yes |  |
  | `warnings[].path` | `string` | Yes | JSON pointer to the problematic location (e.g. /commandSets/foo/commands/init). |
  | `warnings[].message` | `string` | Yes |  |
  | `warnings[].rule` | `string` | Yes | Validation rule ID (e.g. duplicate-command-id, invalid-exit-code). |
  | `warnings[].severity` | `"error" \| "warning"` | No |  |

  <details>
  <summary>JSON Schema</summary>

  ```json
  {
    "type": "object",
    "required": [
      "valid",
      "error_count",
      "warning_count",
      "errors",
      "warnings"
    ],
    "properties": {
      "valid": {
        "type": "boolean"
      },
      "error_count": {
        "type": "integer",
        "minimum": 0
      },
      "warning_count": {
        "type": "integer",
        "minimum": 0
      },
      "errors": {
        "type": "array",
        "items": {
          "type": "object",
          "required": [
            "path",
            "message",
            "rule"
          ],
          "properties": {
            "path": {
              "type": "string",
              "description": "JSON pointer to the problematic location (e.g. /commandSets/foo/commands/init)."
            },
            "message": {
              "type": "string"
            },
            "rule": {
              "type": "string",
              "description": "Validation rule ID (e.g. duplicate-command-id, invalid-exit-code)."
            },
            "severity": {
              "type": "string",
              "enum": [
                "error",
                "warning"
              ]
            }
          }
        }
      },
      "warnings": {
        "type": "array",
        "items": {
          "type": "object",
          "required": [
            "path",
            "message",
            "rule"
          ],
          "properties": {
            "path": {
              "type": "string",
              "description": "JSON pointer to the problematic location (e.g. /commandSets/foo/commands/init)."
            },
            "message": {
              "type": "string"
            },
            "rule": {
              "type": "string",
              "description": "Validation rule ID (e.g. duplicate-command-id, invalid-exit-code)."
            },
            "severity": {
              "type": "string",
              "enum": [
                "error",
                "warning"
              ]
            }
          }
        }
      }
    }
  }
  ```

  </details>

**Exit 6:** One or more tests failed. Uses a single failure exit code (no partial-success distinction) by design.

- **stdout:** format=`yaml`

  | Property | Type | Required | Description |
  |---|---|---|---|
  | `total` | `integer (min: 0)` | Yes |  |
  | `passed` | `integer (min: 0)` | Yes |  |
  | `failed` | `integer (min: 0)` | Yes |  |
  | `skipped` | `integer (min: 0)` | Yes |  |
  | `durationMs` | `integer (min: 0)` | No |  |
  | `cases` | `object[]` | Yes |  |
  | `cases[].id` | `string` | Yes | Test case ID. |
  | `cases[].status` | `"passed" \| "failed" \| "skipped"` | Yes |  |
  | `cases[].durationMs` | `integer (min: 0)` | No |  |
  | `cases[].violations` | `object[]` | No |  |
  | `cases[].violations[].type` | `enum(7 values)` | Yes |  |
  | `cases[].violations[].message` | `string` | Yes |  |
  | `cases[].violations[].expected` | `any` | No | Expected value or schema excerpt. |
  | `cases[].violations[].actual` | `any` | No | Actual value received. |

  <details>
  <summary>JSON Schema</summary>

  ```json
  {
    "type": "object",
    "required": [
      "total",
      "passed",
      "failed",
      "skipped",
      "cases"
    ],
    "properties": {
      "total": {
        "type": "integer",
        "minimum": 0
      },
      "passed": {
        "type": "integer",
        "minimum": 0
      },
      "failed": {
        "type": "integer",
        "minimum": 0
      },
      "skipped": {
        "type": "integer",
        "minimum": 0
      },
      "durationMs": {
        "type": "integer",
        "minimum": 0
      },
      "cases": {
        "type": "array",
        "items": {
          "type": "object",
          "required": [
            "id",
            "status"
          ],
          "properties": {
            "id": {
              "type": "string",
              "description": "Test case ID."
            },
            "status": {
              "type": "string",
              "enum": [
                "passed",
                "failed",
                "skipped"
              ]
            },
            "durationMs": {
              "type": "integer",
              "minimum": 0
            },
            "violations": {
              "type": "array",
              "items": {
                "type": "object",
                "required": [
                  "type",
                  "message"
                ],
                "properties": {
                  "type": {
                    "type": "string",
                    "enum": [
                      "exit_code_mismatch",
                      "stdout_schema_mismatch",
                      "stderr_schema_mismatch",
                      "stdout_format_mismatch",
                      "stderr_format_mismatch",
                      "file_missing",
                      "file_schema_mismatch"
                    ]
                  },
                  "message": {
                    "type": "string"
                  },
                  "expected": {
                    "description": "Expected value or schema excerpt."
                  },
                  "actual": {
                    "description": "Actual value received."
                  }
                }
              }
            }
          }
        }
      }
    }
  }
  ```

  </details>

---

### diff

Compare contract versions and detect breaking changes.

Compares two contract files (or git revisions) and reports additions, removals, modifications, and breaking changes. At least one input pair must be provided: either positional arguments (old new) or --base/--head options.

**Usage:**

```
cli-contracts diff old.yaml new.yaml
```
```
cli-contracts diff --base main --head HEAD --contract-path cli-contract.yaml
```

#### Arguments

| Name | Required | Description |
|---|---|---|
| `old` | No | Path to the old (base) contract file. Can be omitted when using --base/--head. |
| `new` | No | Path to the new (head) contract file. Can be omitted when using --base/--head. |

#### Options

| Option | Aliases | Required | Default | Description |
|---|---|---|---|---|
| `--base` |  | No |  | Git ref for the base version (e.g. main, v1.0.0). |
| `--head` |  | No |  | Git ref for the head version (e.g. HEAD, feature-branch). |
| `--contract-path` | -p | No | `"cli-contract.yaml"` | Contract file path within the repository (used with --base/--head). |
| `--breaking-only` |  | No | `false` | Only report breaking changes. |
| `--text` |  | No | `false` | Output human-readable text summary instead of structured data. When active, stdout is plain text and does not conform to the DiffResult schema. Agents should avoid this option for parsing. |

#### Exit Codes

**Exit 0:** No breaking changes detected (may include non-breaking changes).

- **stdout:** format=`{options.text ? "text" : globalOptions.format}`

  | Property | Type | Required | Description |
  |---|---|---|---|
  | `has_breaking_changes` | `boolean` | Yes |  |
  | `breaking_count` | `integer (min: 0)` | No |  |
  | `non_breaking_count` | `integer (min: 0)` | No |  |
  | `changes` | `object[]` | Yes |  |
  | `changes[].type` | `"added" \| "removed" \| "changed"` | Yes |  |
  | `changes[].path` | `string` | Yes | JSON pointer to the changed location. |
  | `changes[].breaking` | `boolean` | Yes |  |
  | `changes[].description` | `string` | Yes |  |

  <details>
  <summary>JSON Schema</summary>

  ```json
  {
    "type": "object",
    "required": [
      "has_breaking_changes",
      "changes"
    ],
    "properties": {
      "has_breaking_changes": {
        "type": "boolean"
      },
      "breaking_count": {
        "type": "integer",
        "minimum": 0
      },
      "non_breaking_count": {
        "type": "integer",
        "minimum": 0
      },
      "changes": {
        "type": "array",
        "items": {
          "type": "object",
          "required": [
            "type",
            "path",
            "breaking",
            "description"
          ],
          "properties": {
            "type": {
              "type": "string",
              "enum": [
                "added",
                "removed",
                "changed"
              ]
            },
            "path": {
              "type": "string",
              "description": "JSON pointer to the changed location."
            },
            "breaking": {
              "type": "boolean"
            },
            "description": {
              "type": "string"
            }
          }
        }
      }
    }
  }
  ```

  </details>

**Exit 1:** Unexpected error.

- **stderr:** format=`json`

  | Property | Type | Required | Description |
  |---|---|---|---|
  | `code` | `string` | Yes |  |
  | `message` | `string` | Yes |  |
  | `details` | `Record<string, any>` | No |  |

  <details>
  <summary>JSON Schema</summary>

  ```json
  {
    "type": "object",
    "required": [
      "code",
      "message"
    ],
    "properties": {
      "code": {
        "type": "string"
      },
      "message": {
        "type": "string"
      },
      "details": {
        "type": "object",
        "additionalProperties": true
      }
    }
  }
  ```

  </details>

**Exit 2:** Invalid arguments.

- **stderr:** format=`json`

  | Property | Type | Required | Description |
  |---|---|---|---|
  | `code` | `string` | Yes |  |
  | `message` | `string` | Yes |  |
  | `details` | `Record<string, any>` | No |  |

  <details>
  <summary>JSON Schema</summary>

  ```json
  {
    "type": "object",
    "required": [
      "code",
      "message"
    ],
    "properties": {
      "code": {
        "type": "string"
      },
      "message": {
        "type": "string"
      },
      "details": {
        "type": "object",
        "additionalProperties": true
      }
    }
  }
  ```

  </details>

**Exit 7:** Breaking changes detected.

- **stdout:** format=`{options.text ? "text" : globalOptions.format}`

  | Property | Type | Required | Description |
  |---|---|---|---|
  | `has_breaking_changes` | `boolean` | Yes |  |
  | `breaking_count` | `integer (min: 0)` | No |  |
  | `non_breaking_count` | `integer (min: 0)` | No |  |
  | `changes` | `object[]` | Yes |  |
  | `changes[].type` | `"added" \| "removed" \| "changed"` | Yes |  |
  | `changes[].path` | `string` | Yes | JSON pointer to the changed location. |
  | `changes[].breaking` | `boolean` | Yes |  |
  | `changes[].description` | `string` | Yes |  |

  <details>
  <summary>JSON Schema</summary>

  ```json
  {
    "type": "object",
    "required": [
      "has_breaking_changes",
      "changes"
    ],
    "properties": {
      "has_breaking_changes": {
        "type": "boolean"
      },
      "breaking_count": {
        "type": "integer",
        "minimum": 0
      },
      "non_breaking_count": {
        "type": "integer",
        "minimum": 0
      },
      "changes": {
        "type": "array",
        "items": {
          "type": "object",
          "required": [
            "type",
            "path",
            "breaking",
            "description"
          ],
          "properties": {
            "type": {
              "type": "string",
              "enum": [
                "added",
                "removed",
                "changed"
              ]
            },
            "path": {
              "type": "string",
              "description": "JSON pointer to the changed location."
            },
            "breaking": {
              "type": "boolean"
            },
            "description": {
              "type": "string"
            }
          }
        }
      }
    }
  }
  ```

  </details>

---

### propose-agent-policy

Detect missing or inconsistent x-agent policies via LLM.

Analyzes CLI contract commands and proposes x-agent execution policies (riskLevel, requiresConfirmation, sideEffects, etc.) for commands that lack them. Uses agent-contracts-runtime as an optional peer dependency for LLM integration. Overlaps with "audit --checks agent-policy"; prefer audit for comprehensive review, this command for focused policy generation.

**Usage:**

```
cli-contracts propose-agent-policy cli-contract.yaml
```
```
cli-contracts propose-agent-policy --file cli-contract.yaml --adapter mock --show-prompt
```
```
cli-contracts propose-agent-policy --file cli-contract.yaml --adapter gemini --format json
```

#### Arguments

| Name | Required | Description |
|---|---|---|
| `contract` | No | Contract file to analyze. Mutually exclusive with --file; positional argument takes precedence if both are provided. |

#### Options

| Option | Aliases | Required | Default | Description |
|---|---|---|---|---|
| `--file` | -f | No |  | Contract file to analyze (alternative to positional argument). |
| `--adapter` |  | No |  | LLM adapter to use. |
| `--model` |  | No |  | Model name to pass to the adapter. |
| `--show-prompt` |  | No | `false` | Output the constructed prompt without calling the LLM API. |
| `--fail-on` |  | No | `"error"` | Minimum severity that causes a non-zero exit. |
| `--output` | -o | No |  | Write result to a file instead of stdout. |
| `--report-format` |  | No | `"json"` | Output format for the audit report. |
| `--log-file` | -l | No |  | Write agent progress log to this file path. |

#### Constraints

| Rule | Members |
|---|---|
| Mutually exclusive | `contract`, `file` |

#### Exit Codes

**Exit 0:** Completed without blocking findings.

- **stdout:** format=`{options.report-format}`

  | Property | Type | Required | Description |
  |---|---|---|---|
  | `summary` | `string` | Yes |  |
  | `risk_level` | `"low" \| "medium" \| "high" \| "critical"` | Yes |  |
  | `findings` | `object[]` | Yes |  |
  | `findings[].id` | `string` | No | Unique finding identifier. |
  | `findings[].severity` | `"info" \| "warning" \| "error" \| "critical"` | Yes |  |
  | `findings[].category` | `string` | Yes | Finding category (e.g. missing-policy, inconsistent-risk). |
  | `findings[].target` | `string` | No | Target of the finding (command ID, schema path). |
  | `findings[].location` | `string` | No | Location within the target. |
  | `findings[].message` | `string` | Yes |  |
  | `findings[].recommendation` | `string` | No |  |
  | `findings[].confidence` | `number (min: 0, max: 1)` | No | Confidence score (0-1) for LLM-generated findings. |
  | `findings[].evidence` | `object[]` | No |  |
  | `findings[].evidence[].kind` | `enum(7 values)` | Yes |  |
  | `findings[].evidence[].target` | `string` | No | Target identifier (file path, command ID, schema name). |
  | `findings[].evidence[].location` | `string` | No | Location within the target (line number, JSON pointer). |
  | `findings[].evidence[].excerpt` | `string` | No | Relevant excerpt from the target. |
  | `findings[].details` | `Record<string, any>` | No |  |
  | `recommended_actions` | `object[]` | No |  |
  | `recommended_actions[].kind` | `enum(6 values)` | Yes |  |
  | `recommended_actions[].title` | `string` | Yes |  |
  | `recommended_actions[].command` | `string` | No | CLI command to run (for run_command kind). |
  | `recommended_actions[].target` | `string` | No | Target file or resource. |
  | `recommended_actions[].rationale` | `string` | No |  |
  | `metadata` | `object` | No |  |
  | `metadata.tool` | `string` | No |  |
  | `metadata.command` | `string` | No |  |
  | `metadata.version` | `string` | No |  |
  | `metadata.generated_at` | `string` | No |  |
  | `metadata.adapter` | `string` | No |  |
  | `metadata.model` | `string` | No |  |

  <details>
  <summary>JSON Schema</summary>

  ```json
  {
    "type": "object",
    "description": "Top-level result from an agent audit. Canonical schema for agent interoperability across toolchains.",
    "required": [
      "summary",
      "risk_level",
      "findings"
    ],
    "properties": {
      "summary": {
        "type": "string"
      },
      "risk_level": {
        "type": "string",
        "enum": [
          "low",
          "medium",
          "high",
          "critical"
        ]
      },
      "findings": {
        "type": "array",
        "items": {
          "type": "object",
          "description": "A single finding from an agent audit or analysis.",
          "required": [
            "severity",
            "category",
            "message"
          ],
          "properties": {
            "id": {
              "type": "string",
              "description": "Unique finding identifier."
            },
            "severity": {
              "type": "string",
              "enum": [
                "info",
                "warning",
                "error",
                "critical"
              ]
            },
            "category": {
              "type": "string",
              "description": "Finding category (e.g. missing-policy, inconsistent-risk)."
            },
            "target": {
              "type": "string",
              "description": "Target of the finding (command ID, schema path)."
            },
            "location": {
              "type": "string",
              "description": "Location within the target."
            },
            "message": {
              "type": "string"
            },
            "recommendation": {
              "type": "string"
            },
            "confidence": {
              "type": "number",
              "minimum": 0,
              "maximum": 1,
              "description": "Confidence score (0-1) for LLM-generated findings."
            },
            "evidence": {
              "type": "array",
              "items": {
                "type": "object",
                "description": "Evidence supporting an agent finding.",
                "required": [
                  "kind"
                ],
                "properties": {
                  "kind": {
                    "type": "string",
                    "enum": [
                      "file",
                      "command",
                      "schema",
                      "diff",
                      "stdout",
                      "stderr",
                      "text"
                    ]
                  },
                  "target": {
                    "type": "string",
                    "description": "Target identifier (file path, command ID, schema name)."
                  },
                  "location": {
                    "type": "string",
                    "description": "Location within the target (line number, JSON pointer)."
                  },
                  "excerpt": {
                    "type": "string",
                    "description": "Relevant excerpt from the target."
                  }
                }
              }
            },
            "details": {
              "type": "object",
              "additionalProperties": true
            }
          }
        }
      },
      "recommended_actions": {
        "type": "array",
        "items": {
          "type": "object",
          "description": "A recommended action from an agent audit.",
          "required": [
            "kind",
            "title"
          ],
          "properties": {
            "kind": {
              "type": "string",
              "enum": [
                "run_command",
                "edit_file",
                "review",
                "confirm",
                "block",
                "ignore"
              ]
            },
            "title": {
              "type": "string"
            },
            "command": {
              "type": "string",
              "description": "CLI command to run (for run_command kind)."
            },
            "target": {
              "type": "string",
              "description": "Target file or resource."
            },
            "rationale": {
              "type": "string"
            }
          }
        }
      },
      "metadata": {
        "type": "object",
        "properties": {
          "tool": {
            "type": "string"
          },
          "command": {
            "type": "string"
          },
          "version": {
            "type": "string"
          },
          "generated_at": {
            "type": "string"
          },
          "adapter": {
            "type": "string"
          },
          "model": {
            "type": "string"
          }
        }
      }
    }
  }
  ```

  </details>

**Exit 1:** Unexpected error.

- **stderr:** format=`json`

  | Property | Type | Required | Description |
  |---|---|---|---|
  | `code` | `string` | Yes |  |
  | `message` | `string` | Yes |  |
  | `details` | `Record<string, any>` | No |  |

  <details>
  <summary>JSON Schema</summary>

  ```json
  {
    "type": "object",
    "required": [
      "code",
      "message"
    ],
    "properties": {
      "code": {
        "type": "string"
      },
      "message": {
        "type": "string"
      },
      "details": {
        "type": "object",
        "additionalProperties": true
      }
    }
  }
  ```

  </details>

**Exit 2:** Invalid input or configuration.

- **stderr:** format=`json`

  | Property | Type | Required | Description |
  |---|---|---|---|
  | `code` | `string` | Yes |  |
  | `message` | `string` | Yes |  |
  | `details` | `Record<string, any>` | No |  |

  <details>
  <summary>JSON Schema</summary>

  ```json
  {
    "type": "object",
    "required": [
      "code",
      "message"
    ],
    "properties": {
      "code": {
        "type": "string"
      },
      "message": {
        "type": "string"
      },
      "details": {
        "type": "object",
        "additionalProperties": true
      }
    }
  }
  ```

  </details>

**Exit 3:** Contract validation/parse failed.

- **stderr:** format=`json`

  | Property | Type | Required | Description |
  |---|---|---|---|
  | `code` | `string` | Yes |  |
  | `message` | `string` | Yes |  |
  | `details` | `Record<string, any>` | No |  |

  <details>
  <summary>JSON Schema</summary>

  ```json
  {
    "type": "object",
    "required": [
      "code",
      "message"
    ],
    "properties": {
      "code": {
        "type": "string"
      },
      "message": {
        "type": "string"
      },
      "details": {
        "type": "object",
        "additionalProperties": true
      }
    }
  }
  ```

  </details>

**Exit 10:** Completed with blocking findings.

- **stdout:** format=`{options.report-format}`

  | Property | Type | Required | Description |
  |---|---|---|---|
  | `summary` | `string` | Yes |  |
  | `risk_level` | `"low" \| "medium" \| "high" \| "critical"` | Yes |  |
  | `findings` | `object[]` | Yes |  |
  | `findings[].id` | `string` | No | Unique finding identifier. |
  | `findings[].severity` | `"info" \| "warning" \| "error" \| "critical"` | Yes |  |
  | `findings[].category` | `string` | Yes | Finding category (e.g. missing-policy, inconsistent-risk). |
  | `findings[].target` | `string` | No | Target of the finding (command ID, schema path). |
  | `findings[].location` | `string` | No | Location within the target. |
  | `findings[].message` | `string` | Yes |  |
  | `findings[].recommendation` | `string` | No |  |
  | `findings[].confidence` | `number (min: 0, max: 1)` | No | Confidence score (0-1) for LLM-generated findings. |
  | `findings[].evidence` | `object[]` | No |  |
  | `findings[].evidence[].kind` | `enum(7 values)` | Yes |  |
  | `findings[].evidence[].target` | `string` | No | Target identifier (file path, command ID, schema name). |
  | `findings[].evidence[].location` | `string` | No | Location within the target (line number, JSON pointer). |
  | `findings[].evidence[].excerpt` | `string` | No | Relevant excerpt from the target. |
  | `findings[].details` | `Record<string, any>` | No |  |
  | `recommended_actions` | `object[]` | No |  |
  | `recommended_actions[].kind` | `enum(6 values)` | Yes |  |
  | `recommended_actions[].title` | `string` | Yes |  |
  | `recommended_actions[].command` | `string` | No | CLI command to run (for run_command kind). |
  | `recommended_actions[].target` | `string` | No | Target file or resource. |
  | `recommended_actions[].rationale` | `string` | No |  |
  | `metadata` | `object` | No |  |
  | `metadata.tool` | `string` | No |  |
  | `metadata.command` | `string` | No |  |
  | `metadata.version` | `string` | No |  |
  | `metadata.generated_at` | `string` | No |  |
  | `metadata.adapter` | `string` | No |  |
  | `metadata.model` | `string` | No |  |

  <details>
  <summary>JSON Schema</summary>

  ```json
  {
    "type": "object",
    "description": "Top-level result from an agent audit. Canonical schema for agent interoperability across toolchains.",
    "required": [
      "summary",
      "risk_level",
      "findings"
    ],
    "properties": {
      "summary": {
        "type": "string"
      },
      "risk_level": {
        "type": "string",
        "enum": [
          "low",
          "medium",
          "high",
          "critical"
        ]
      },
      "findings": {
        "type": "array",
        "items": {
          "type": "object",
          "description": "A single finding from an agent audit or analysis.",
          "required": [
            "severity",
            "category",
            "message"
          ],
          "properties": {
            "id": {
              "type": "string",
              "description": "Unique finding identifier."
            },
            "severity": {
              "type": "string",
              "enum": [
                "info",
                "warning",
                "error",
                "critical"
              ]
            },
            "category": {
              "type": "string",
              "description": "Finding category (e.g. missing-policy, inconsistent-risk)."
            },
            "target": {
              "type": "string",
              "description": "Target of the finding (command ID, schema path)."
            },
            "location": {
              "type": "string",
              "description": "Location within the target."
            },
            "message": {
              "type": "string"
            },
            "recommendation": {
              "type": "string"
            },
            "confidence": {
              "type": "number",
              "minimum": 0,
              "maximum": 1,
              "description": "Confidence score (0-1) for LLM-generated findings."
            },
            "evidence": {
              "type": "array",
              "items": {
                "type": "object",
                "description": "Evidence supporting an agent finding.",
                "required": [
                  "kind"
                ],
                "properties": {
                  "kind": {
                    "type": "string",
                    "enum": [
                      "file",
                      "command",
                      "schema",
                      "diff",
                      "stdout",
                      "stderr",
                      "text"
                    ]
                  },
                  "target": {
                    "type": "string",
                    "description": "Target identifier (file path, command ID, schema name)."
                  },
                  "location": {
                    "type": "string",
                    "description": "Location within the target (line number, JSON pointer)."
                  },
                  "excerpt": {
                    "type": "string",
                    "description": "Relevant excerpt from the target."
                  }
                }
              }
            },
            "details": {
              "type": "object",
              "additionalProperties": true
            }
          }
        }
      },
      "recommended_actions": {
        "type": "array",
        "items": {
          "type": "object",
          "description": "A recommended action from an agent audit.",
          "required": [
            "kind",
            "title"
          ],
          "properties": {
            "kind": {
              "type": "string",
              "enum": [
                "run_command",
                "edit_file",
                "review",
                "confirm",
                "block",
                "ignore"
              ]
            },
            "title": {
              "type": "string"
            },
            "command": {
              "type": "string",
              "description": "CLI command to run (for run_command kind)."
            },
            "target": {
              "type": "string",
              "description": "Target file or resource."
            },
            "rationale": {
              "type": "string"
            }
          }
        }
      },
      "metadata": {
        "type": "object",
        "properties": {
          "tool": {
            "type": "string"
          },
          "command": {
            "type": "string"
          },
          "version": {
            "type": "string"
          },
          "generated_at": {
            "type": "string"
          },
          "adapter": {
            "type": "string"
          },
          "model": {
            "type": "string"
          }
        }
      }
    }
  }
  ```

  </details>

**Exit 11:** Runtime dependency missing (agent-contracts-runtime).

- **stderr:** format=`json`

  | Property | Type | Required | Description |
  |---|---|---|---|
  | `code` | `string` | Yes |  |
  | `message` | `string` | Yes |  |
  | `details` | `Record<string, any>` | No |  |

  <details>
  <summary>JSON Schema</summary>

  ```json
  {
    "type": "object",
    "required": [
      "code",
      "message"
    ],
    "properties": {
      "code": {
        "type": "string"
      },
      "message": {
        "type": "string"
      },
      "details": {
        "type": "object",
        "additionalProperties": true
      }
    }
  }
  ```

  </details>

**Exit 12:** LLM provider or adapter error.

- **stderr:** format=`json`

  | Property | Type | Required | Description |
  |---|---|---|---|
  | `code` | `string` | Yes |  |
  | `message` | `string` | Yes |  |
  | `details` | `Record<string, any>` | No |  |

  <details>
  <summary>JSON Schema</summary>

  ```json
  {
    "type": "object",
    "required": [
      "code",
      "message"
    ],
    "properties": {
      "code": {
        "type": "string"
      },
      "message": {
        "type": "string"
      },
      "details": {
        "type": "object",
        "additionalProperties": true
      }
    }
  }
  ```

  </details>

#### Extensions

```yaml
x-agent:
  riskLevel: low
  requiresConfirmation: false
  idempotent: true
  sideEffects:
    - network
  sideEffectNote: Makes network calls to the configured LLM provider when adapter is not mock. Filesystem write only when --output is specified.
  safeDryRunOption: show-prompt
  expectedDurationMs: 120000
  retryableExitCodes:
    - 1
    - 12
```

---

### audit

Semantic audit of CLI contract design quality.

Performs a comprehensive audit of CLI contract design quality including responsibility boundaries, exit code consistency, output schema coverage, and AI-agent safety metadata. Uses agent-contracts-runtime as an optional peer dependency.

**Usage:**

```
cli-contracts audit cli-contract.yaml
```
```
cli-contracts audit --file cli-contract.yaml --checks agent-policy
```
```
cli-contracts audit --file cli-contract.yaml --adapter claude --show-prompt
```

#### Arguments

| Name | Required | Description |
|---|---|---|
| `contract` | No | Contract file to audit. Mutually exclusive with --file; positional argument takes precedence if both are provided. |

#### Options

| Option | Aliases | Required | Default | Description |
|---|---|---|---|---|
| `--file` | -f | No |  | Contract file to audit (alternative to positional argument). |
| `--checks` |  | No |  | Audit dimension(s) to run. |
| `--adapter` |  | No |  | LLM adapter to use. |
| `--model` |  | No |  | Model name to pass to the adapter. |
| `--show-prompt` |  | No | `false` | Output the constructed prompt without calling the LLM API. |
| `--fail-on` |  | No | `"error"` | Minimum severity that causes a non-zero exit. |
| `--output` | -o | No |  | Write result to a file instead of stdout. |
| `--report-format` |  | No | `"json"` | Output format for the audit report. |
| `--log-file` | -l | No |  | Write agent progress log to this file path. |

#### Constraints

| Rule | Members |
|---|---|
| Mutually exclusive | `contract`, `file` |

#### Exit Codes

**Exit 0:** Completed without blocking findings.

- **stdout:** format=`{options.report-format}`

  | Property | Type | Required | Description |
  |---|---|---|---|
  | `summary` | `string` | Yes |  |
  | `risk_level` | `"low" \| "medium" \| "high" \| "critical"` | Yes |  |
  | `findings` | `object[]` | Yes |  |
  | `findings[].id` | `string` | No | Unique finding identifier. |
  | `findings[].severity` | `"info" \| "warning" \| "error" \| "critical"` | Yes |  |
  | `findings[].category` | `string` | Yes | Finding category (e.g. missing-policy, inconsistent-risk). |
  | `findings[].target` | `string` | No | Target of the finding (command ID, schema path). |
  | `findings[].location` | `string` | No | Location within the target. |
  | `findings[].message` | `string` | Yes |  |
  | `findings[].recommendation` | `string` | No |  |
  | `findings[].confidence` | `number (min: 0, max: 1)` | No | Confidence score (0-1) for LLM-generated findings. |
  | `findings[].evidence` | `object[]` | No |  |
  | `findings[].evidence[].kind` | `enum(7 values)` | Yes |  |
  | `findings[].evidence[].target` | `string` | No | Target identifier (file path, command ID, schema name). |
  | `findings[].evidence[].location` | `string` | No | Location within the target (line number, JSON pointer). |
  | `findings[].evidence[].excerpt` | `string` | No | Relevant excerpt from the target. |
  | `findings[].details` | `Record<string, any>` | No |  |
  | `recommended_actions` | `object[]` | No |  |
  | `recommended_actions[].kind` | `enum(6 values)` | Yes |  |
  | `recommended_actions[].title` | `string` | Yes |  |
  | `recommended_actions[].command` | `string` | No | CLI command to run (for run_command kind). |
  | `recommended_actions[].target` | `string` | No | Target file or resource. |
  | `recommended_actions[].rationale` | `string` | No |  |
  | `metadata` | `object` | No |  |
  | `metadata.tool` | `string` | No |  |
  | `metadata.command` | `string` | No |  |
  | `metadata.version` | `string` | No |  |
  | `metadata.generated_at` | `string` | No |  |
  | `metadata.adapter` | `string` | No |  |
  | `metadata.model` | `string` | No |  |

  <details>
  <summary>JSON Schema</summary>

  ```json
  {
    "type": "object",
    "description": "Top-level result from an agent audit. Canonical schema for agent interoperability across toolchains.",
    "required": [
      "summary",
      "risk_level",
      "findings"
    ],
    "properties": {
      "summary": {
        "type": "string"
      },
      "risk_level": {
        "type": "string",
        "enum": [
          "low",
          "medium",
          "high",
          "critical"
        ]
      },
      "findings": {
        "type": "array",
        "items": {
          "type": "object",
          "description": "A single finding from an agent audit or analysis.",
          "required": [
            "severity",
            "category",
            "message"
          ],
          "properties": {
            "id": {
              "type": "string",
              "description": "Unique finding identifier."
            },
            "severity": {
              "type": "string",
              "enum": [
                "info",
                "warning",
                "error",
                "critical"
              ]
            },
            "category": {
              "type": "string",
              "description": "Finding category (e.g. missing-policy, inconsistent-risk)."
            },
            "target": {
              "type": "string",
              "description": "Target of the finding (command ID, schema path)."
            },
            "location": {
              "type": "string",
              "description": "Location within the target."
            },
            "message": {
              "type": "string"
            },
            "recommendation": {
              "type": "string"
            },
            "confidence": {
              "type": "number",
              "minimum": 0,
              "maximum": 1,
              "description": "Confidence score (0-1) for LLM-generated findings."
            },
            "evidence": {
              "type": "array",
              "items": {
                "type": "object",
                "description": "Evidence supporting an agent finding.",
                "required": [
                  "kind"
                ],
                "properties": {
                  "kind": {
                    "type": "string",
                    "enum": [
                      "file",
                      "command",
                      "schema",
                      "diff",
                      "stdout",
                      "stderr",
                      "text"
                    ]
                  },
                  "target": {
                    "type": "string",
                    "description": "Target identifier (file path, command ID, schema name)."
                  },
                  "location": {
                    "type": "string",
                    "description": "Location within the target (line number, JSON pointer)."
                  },
                  "excerpt": {
                    "type": "string",
                    "description": "Relevant excerpt from the target."
                  }
                }
              }
            },
            "details": {
              "type": "object",
              "additionalProperties": true
            }
          }
        }
      },
      "recommended_actions": {
        "type": "array",
        "items": {
          "type": "object",
          "description": "A recommended action from an agent audit.",
          "required": [
            "kind",
            "title"
          ],
          "properties": {
            "kind": {
              "type": "string",
              "enum": [
                "run_command",
                "edit_file",
                "review",
                "confirm",
                "block",
                "ignore"
              ]
            },
            "title": {
              "type": "string"
            },
            "command": {
              "type": "string",
              "description": "CLI command to run (for run_command kind)."
            },
            "target": {
              "type": "string",
              "description": "Target file or resource."
            },
            "rationale": {
              "type": "string"
            }
          }
        }
      },
      "metadata": {
        "type": "object",
        "properties": {
          "tool": {
            "type": "string"
          },
          "command": {
            "type": "string"
          },
          "version": {
            "type": "string"
          },
          "generated_at": {
            "type": "string"
          },
          "adapter": {
            "type": "string"
          },
          "model": {
            "type": "string"
          }
        }
      }
    }
  }
  ```

  </details>

**Exit 1:** Unexpected error.

- **stderr:** format=`json`

  | Property | Type | Required | Description |
  |---|---|---|---|
  | `code` | `string` | Yes |  |
  | `message` | `string` | Yes |  |
  | `details` | `Record<string, any>` | No |  |

  <details>
  <summary>JSON Schema</summary>

  ```json
  {
    "type": "object",
    "required": [
      "code",
      "message"
    ],
    "properties": {
      "code": {
        "type": "string"
      },
      "message": {
        "type": "string"
      },
      "details": {
        "type": "object",
        "additionalProperties": true
      }
    }
  }
  ```

  </details>

**Exit 2:** Invalid input or configuration.

- **stderr:** format=`json`

  | Property | Type | Required | Description |
  |---|---|---|---|
  | `code` | `string` | Yes |  |
  | `message` | `string` | Yes |  |
  | `details` | `Record<string, any>` | No |  |

  <details>
  <summary>JSON Schema</summary>

  ```json
  {
    "type": "object",
    "required": [
      "code",
      "message"
    ],
    "properties": {
      "code": {
        "type": "string"
      },
      "message": {
        "type": "string"
      },
      "details": {
        "type": "object",
        "additionalProperties": true
      }
    }
  }
  ```

  </details>

**Exit 3:** Contract validation/parse failed.

- **stderr:** format=`json`

  | Property | Type | Required | Description |
  |---|---|---|---|
  | `code` | `string` | Yes |  |
  | `message` | `string` | Yes |  |
  | `details` | `Record<string, any>` | No |  |

  <details>
  <summary>JSON Schema</summary>

  ```json
  {
    "type": "object",
    "required": [
      "code",
      "message"
    ],
    "properties": {
      "code": {
        "type": "string"
      },
      "message": {
        "type": "string"
      },
      "details": {
        "type": "object",
        "additionalProperties": true
      }
    }
  }
  ```

  </details>

**Exit 10:** Completed with blocking findings.

- **stdout:** format=`{options.report-format}`

  | Property | Type | Required | Description |
  |---|---|---|---|
  | `summary` | `string` | Yes |  |
  | `risk_level` | `"low" \| "medium" \| "high" \| "critical"` | Yes |  |
  | `findings` | `object[]` | Yes |  |
  | `findings[].id` | `string` | No | Unique finding identifier. |
  | `findings[].severity` | `"info" \| "warning" \| "error" \| "critical"` | Yes |  |
  | `findings[].category` | `string` | Yes | Finding category (e.g. missing-policy, inconsistent-risk). |
  | `findings[].target` | `string` | No | Target of the finding (command ID, schema path). |
  | `findings[].location` | `string` | No | Location within the target. |
  | `findings[].message` | `string` | Yes |  |
  | `findings[].recommendation` | `string` | No |  |
  | `findings[].confidence` | `number (min: 0, max: 1)` | No | Confidence score (0-1) for LLM-generated findings. |
  | `findings[].evidence` | `object[]` | No |  |
  | `findings[].evidence[].kind` | `enum(7 values)` | Yes |  |
  | `findings[].evidence[].target` | `string` | No | Target identifier (file path, command ID, schema name). |
  | `findings[].evidence[].location` | `string` | No | Location within the target (line number, JSON pointer). |
  | `findings[].evidence[].excerpt` | `string` | No | Relevant excerpt from the target. |
  | `findings[].details` | `Record<string, any>` | No |  |
  | `recommended_actions` | `object[]` | No |  |
  | `recommended_actions[].kind` | `enum(6 values)` | Yes |  |
  | `recommended_actions[].title` | `string` | Yes |  |
  | `recommended_actions[].command` | `string` | No | CLI command to run (for run_command kind). |
  | `recommended_actions[].target` | `string` | No | Target file or resource. |
  | `recommended_actions[].rationale` | `string` | No |  |
  | `metadata` | `object` | No |  |
  | `metadata.tool` | `string` | No |  |
  | `metadata.command` | `string` | No |  |
  | `metadata.version` | `string` | No |  |
  | `metadata.generated_at` | `string` | No |  |
  | `metadata.adapter` | `string` | No |  |
  | `metadata.model` | `string` | No |  |

  <details>
  <summary>JSON Schema</summary>

  ```json
  {
    "type": "object",
    "description": "Top-level result from an agent audit. Canonical schema for agent interoperability across toolchains.",
    "required": [
      "summary",
      "risk_level",
      "findings"
    ],
    "properties": {
      "summary": {
        "type": "string"
      },
      "risk_level": {
        "type": "string",
        "enum": [
          "low",
          "medium",
          "high",
          "critical"
        ]
      },
      "findings": {
        "type": "array",
        "items": {
          "type": "object",
          "description": "A single finding from an agent audit or analysis.",
          "required": [
            "severity",
            "category",
            "message"
          ],
          "properties": {
            "id": {
              "type": "string",
              "description": "Unique finding identifier."
            },
            "severity": {
              "type": "string",
              "enum": [
                "info",
                "warning",
                "error",
                "critical"
              ]
            },
            "category": {
              "type": "string",
              "description": "Finding category (e.g. missing-policy, inconsistent-risk)."
            },
            "target": {
              "type": "string",
              "description": "Target of the finding (command ID, schema path)."
            },
            "location": {
              "type": "string",
              "description": "Location within the target."
            },
            "message": {
              "type": "string"
            },
            "recommendation": {
              "type": "string"
            },
            "confidence": {
              "type": "number",
              "minimum": 0,
              "maximum": 1,
              "description": "Confidence score (0-1) for LLM-generated findings."
            },
            "evidence": {
              "type": "array",
              "items": {
                "type": "object",
                "description": "Evidence supporting an agent finding.",
                "required": [
                  "kind"
                ],
                "properties": {
                  "kind": {
                    "type": "string",
                    "enum": [
                      "file",
                      "command",
                      "schema",
                      "diff",
                      "stdout",
                      "stderr",
                      "text"
                    ]
                  },
                  "target": {
                    "type": "string",
                    "description": "Target identifier (file path, command ID, schema name)."
                  },
                  "location": {
                    "type": "string",
                    "description": "Location within the target (line number, JSON pointer)."
                  },
                  "excerpt": {
                    "type": "string",
                    "description": "Relevant excerpt from the target."
                  }
                }
              }
            },
            "details": {
              "type": "object",
              "additionalProperties": true
            }
          }
        }
      },
      "recommended_actions": {
        "type": "array",
        "items": {
          "type": "object",
          "description": "A recommended action from an agent audit.",
          "required": [
            "kind",
            "title"
          ],
          "properties": {
            "kind": {
              "type": "string",
              "enum": [
                "run_command",
                "edit_file",
                "review",
                "confirm",
                "block",
                "ignore"
              ]
            },
            "title": {
              "type": "string"
            },
            "command": {
              "type": "string",
              "description": "CLI command to run (for run_command kind)."
            },
            "target": {
              "type": "string",
              "description": "Target file or resource."
            },
            "rationale": {
              "type": "string"
            }
          }
        }
      },
      "metadata": {
        "type": "object",
        "properties": {
          "tool": {
            "type": "string"
          },
          "command": {
            "type": "string"
          },
          "version": {
            "type": "string"
          },
          "generated_at": {
            "type": "string"
          },
          "adapter": {
            "type": "string"
          },
          "model": {
            "type": "string"
          }
        }
      }
    }
  }
  ```

  </details>

**Exit 11:** Runtime dependency missing (agent-contracts-runtime).

- **stderr:** format=`json`

  | Property | Type | Required | Description |
  |---|---|---|---|
  | `code` | `string` | Yes |  |
  | `message` | `string` | Yes |  |
  | `details` | `Record<string, any>` | No |  |

  <details>
  <summary>JSON Schema</summary>

  ```json
  {
    "type": "object",
    "required": [
      "code",
      "message"
    ],
    "properties": {
      "code": {
        "type": "string"
      },
      "message": {
        "type": "string"
      },
      "details": {
        "type": "object",
        "additionalProperties": true
      }
    }
  }
  ```

  </details>

**Exit 12:** LLM provider or adapter error.

- **stderr:** format=`json`

  | Property | Type | Required | Description |
  |---|---|---|---|
  | `code` | `string` | Yes |  |
  | `message` | `string` | Yes |  |
  | `details` | `Record<string, any>` | No |  |

  <details>
  <summary>JSON Schema</summary>

  ```json
  {
    "type": "object",
    "required": [
      "code",
      "message"
    ],
    "properties": {
      "code": {
        "type": "string"
      },
      "message": {
        "type": "string"
      },
      "details": {
        "type": "object",
        "additionalProperties": true
      }
    }
  }
  ```

  </details>

#### Extensions

```yaml
x-agent:
  riskLevel: low
  requiresConfirmation: false
  idempotent: true
  sideEffects:
    - network
  sideEffectNote: Makes network calls to the configured LLM provider when adapter is not mock. Filesystem write only when --output is specified.
  safeDryRunOption: show-prompt
  expectedDurationMs: 120000
  retryableExitCodes:
    - 1
    - 12
```

---

### extract

Extract a subset of the contract for specific commands.

Extracts one or more commands from a contract file, resolving all $ref references inline. Useful for feeding a focused contract subset to AI agents or external tooling.

**Usage:**

```
cli-contracts extract init validate
```
```
cli-contracts extract --file cli-contract.yaml init
```
```
cli-contracts extract --all
```

#### Arguments

| Name | Required | Description |
|---|---|---|
| `commands` *(variadic)* | No | Command ID(s) to extract. Use dot notation for nested commands (e.g. users.import). If omitted, --all must be specified. |

#### Options

| Option | Aliases | Required | Default | Description |
|---|---|---|---|---|
| `--file` | -f | No |  | Contract file to extract from. Defaults to config input.files. |
| `--all` | -a | No | `false` | Extract all commands. |
| `--include-meta`, `--no-include-meta` |  | No | `true` | Include extraction metadata (source, timestamp, etc.). |

#### Exit Codes

**Exit 0:** Extraction succeeded.

- **stdout:** format=`yaml`

  | Property | Type | Required | Description |
  |---|---|---|---|
  | `_meta` | `object` | No |  |
  | `_meta.source` | `string` | Yes | Path to the source contract file. |
  | `_meta.type` | `string` | Yes |  |
  | `_meta.extractedAt` | `string (format: date-time)` | Yes | ISO 8601 timestamp of extraction. |
  | `_meta.specVersion` | `string` | No | CLI Contracts spec version from the source. |
  | `_meta.commands` | `string[]` | Yes | List of command IDs that were extracted. |
  | `cli_contracts` | `string` | Yes | Spec version from the source contract. |
  | `info` | `object` | Yes | Info block from the source contract. |
  | `command_sets` | `object` | Yes | Subset of command sets containing only the requested commands. |
  | `components` | `object` | No | Only the schemas referenced by extracted commands. |

  <details>
  <summary>JSON Schema</summary>

  ```json
  {
    "type": "object",
    "required": [
      "cli_contracts",
      "info",
      "command_sets"
    ],
    "description": "A self-contained contract subset with all $ref resolved inline. When --include-meta is true, a _meta property is included.",
    "properties": {
      "_meta": {
        "type": "object",
        "required": [
          "source",
          "type",
          "extractedAt",
          "commands"
        ],
        "properties": {
          "source": {
            "type": "string",
            "description": "Path to the source contract file."
          },
          "type": {
            "type": "string",
            "const": "cli-contracts/extract"
          },
          "extractedAt": {
            "type": "string",
            "format": "date-time",
            "description": "ISO 8601 timestamp of extraction."
          },
          "specVersion": {
            "type": "string",
            "description": "CLI Contracts spec version from the source."
          },
          "commands": {
            "type": "array",
            "items": {
              "type": "string"
            },
            "description": "List of command IDs that were extracted."
          }
        }
      },
      "cli_contracts": {
        "type": "string",
        "description": "Spec version from the source contract."
      },
      "info": {
        "type": "object",
        "description": "Info block from the source contract."
      },
      "command_sets": {
        "type": "object",
        "description": "Subset of command sets containing only the requested commands."
      },
      "components": {
        "type": "object",
        "description": "Only the schemas referenced by extracted commands."
      }
    }
  }
  ```

  </details>

**Exit 1:** Unexpected error.

- **stderr:** format=`json`

  | Property | Type | Required | Description |
  |---|---|---|---|
  | `code` | `string` | Yes |  |
  | `message` | `string` | Yes |  |
  | `details` | `Record<string, any>` | No |  |

  <details>
  <summary>JSON Schema</summary>

  ```json
  {
    "type": "object",
    "required": [
      "code",
      "message"
    ],
    "properties": {
      "code": {
        "type": "string"
      },
      "message": {
        "type": "string"
      },
      "details": {
        "type": "object",
        "additionalProperties": true
      }
    }
  }
  ```

  </details>

**Exit 2:** Invalid arguments (no commands specified and --all not set).

- **stderr:** format=`json`

  | Property | Type | Required | Description |
  |---|---|---|---|
  | `code` | `string` | Yes |  |
  | `message` | `string` | Yes |  |
  | `details` | `Record<string, any>` | No |  |

  <details>
  <summary>JSON Schema</summary>

  ```json
  {
    "type": "object",
    "required": [
      "code",
      "message"
    ],
    "properties": {
      "code": {
        "type": "string"
      },
      "message": {
        "type": "string"
      },
      "details": {
        "type": "object",
        "additionalProperties": true
      }
    }
  }
  ```

  </details>

**Exit 3:** Contract validation failed.

- **stdout:** format=`yaml`

  | Property | Type | Required | Description |
  |---|---|---|---|
  | `valid` | `boolean` | Yes |  |
  | `error_count` | `integer (min: 0)` | Yes |  |
  | `warning_count` | `integer (min: 0)` | Yes |  |
  | `errors` | `object[]` | Yes |  |
  | `errors[].path` | `string` | Yes | JSON pointer to the problematic location (e.g. /commandSets/foo/commands/init). |
  | `errors[].message` | `string` | Yes |  |
  | `errors[].rule` | `string` | Yes | Validation rule ID (e.g. duplicate-command-id, invalid-exit-code). |
  | `errors[].severity` | `"error" \| "warning"` | No |  |
  | `warnings` | `object[]` | Yes |  |
  | `warnings[].path` | `string` | Yes | JSON pointer to the problematic location (e.g. /commandSets/foo/commands/init). |
  | `warnings[].message` | `string` | Yes |  |
  | `warnings[].rule` | `string` | Yes | Validation rule ID (e.g. duplicate-command-id, invalid-exit-code). |
  | `warnings[].severity` | `"error" \| "warning"` | No |  |

  <details>
  <summary>JSON Schema</summary>

  ```json
  {
    "type": "object",
    "required": [
      "valid",
      "error_count",
      "warning_count",
      "errors",
      "warnings"
    ],
    "properties": {
      "valid": {
        "type": "boolean"
      },
      "error_count": {
        "type": "integer",
        "minimum": 0
      },
      "warning_count": {
        "type": "integer",
        "minimum": 0
      },
      "errors": {
        "type": "array",
        "items": {
          "type": "object",
          "required": [
            "path",
            "message",
            "rule"
          ],
          "properties": {
            "path": {
              "type": "string",
              "description": "JSON pointer to the problematic location (e.g. /commandSets/foo/commands/init)."
            },
            "message": {
              "type": "string"
            },
            "rule": {
              "type": "string",
              "description": "Validation rule ID (e.g. duplicate-command-id, invalid-exit-code)."
            },
            "severity": {
              "type": "string",
              "enum": [
                "error",
                "warning"
              ]
            }
          }
        }
      },
      "warnings": {
        "type": "array",
        "items": {
          "type": "object",
          "required": [
            "path",
            "message",
            "rule"
          ],
          "properties": {
            "path": {
              "type": "string",
              "description": "JSON pointer to the problematic location (e.g. /commandSets/foo/commands/init)."
            },
            "message": {
              "type": "string"
            },
            "rule": {
              "type": "string",
              "description": "Validation rule ID (e.g. duplicate-command-id, invalid-exit-code)."
            },
            "severity": {
              "type": "string",
              "enum": [
                "error",
                "warning"
              ]
            }
          }
        }
      }
    }
  }
  ```

  </details>

**Exit 8:** One or more requested commands not found.

- **stdout:** format=`yaml`

  | Property | Type | Required | Description |
  |---|---|---|---|
  | `_meta` | `object` | No |  |
  | `_meta.source` | `string` | Yes | Path to the source contract file. |
  | `_meta.type` | `string` | Yes |  |
  | `_meta.extractedAt` | `string (format: date-time)` | Yes | ISO 8601 timestamp of extraction. |
  | `_meta.specVersion` | `string` | No | CLI Contracts spec version from the source. |
  | `_meta.commands` | `string[]` | Yes | List of command IDs that were extracted. |
  | `cli_contracts` | `string` | Yes | Spec version from the source contract. |
  | `info` | `object` | Yes | Info block from the source contract. |
  | `command_sets` | `object` | Yes | Subset of command sets containing only the requested commands. |
  | `components` | `object` | No | Only the schemas referenced by extracted commands. |

  <details>
  <summary>JSON Schema</summary>

  ```json
  {
    "type": "object",
    "required": [
      "cli_contracts",
      "info",
      "command_sets"
    ],
    "description": "A self-contained contract subset with all $ref resolved inline. When --include-meta is true, a _meta property is included.",
    "properties": {
      "_meta": {
        "type": "object",
        "required": [
          "source",
          "type",
          "extractedAt",
          "commands"
        ],
        "properties": {
          "source": {
            "type": "string",
            "description": "Path to the source contract file."
          },
          "type": {
            "type": "string",
            "const": "cli-contracts/extract"
          },
          "extractedAt": {
            "type": "string",
            "format": "date-time",
            "description": "ISO 8601 timestamp of extraction."
          },
          "specVersion": {
            "type": "string",
            "description": "CLI Contracts spec version from the source."
          },
          "commands": {
            "type": "array",
            "items": {
              "type": "string"
            },
            "description": "List of command IDs that were extracted."
          }
        }
      },
      "cli_contracts": {
        "type": "string",
        "description": "Spec version from the source contract."
      },
      "info": {
        "type": "object",
        "description": "Info block from the source contract."
      },
      "command_sets": {
        "type": "object",
        "description": "Subset of command sets containing only the requested commands."
      },
      "components": {
        "type": "object",
        "description": "Only the schemas referenced by extracted commands."
      }
    }
  }
  ```

  </details>

- **stderr:** format=`json`

  | Property | Type | Required | Description |
  |---|---|---|---|
  | `code` | `string` | Yes |  |
  | `message` | `string` | Yes |  |
  | `details` | `Record<string, any>` | No |  |

  <details>
  <summary>JSON Schema</summary>

  ```json
  {
    "type": "object",
    "required": [
      "code",
      "message"
    ],
    "properties": {
      "code": {
        "type": "string"
      },
      "message": {
        "type": "string"
      },
      "details": {
        "type": "object",
        "additionalProperties": true
      }
    }
  }
  ```

  </details>

---

### propose-tests

Propose contract test cases via LLM analysis.

Analyzes CLI contract definitions and proposes test cases covering normal, error, edge, and safety scenarios. Generates test case YAML drafts or an AgentAuditResult with coverage-oriented findings.

**Usage:**

```
cli-contracts propose-tests cli-contract.yaml
```
```
cli-contracts propose-tests --file cli-contract.yaml --adapter gemini
```
```
cli-contracts propose-tests --file cli-contract.yaml --show-prompt
```

#### Arguments

| Name | Required | Description |
|---|---|---|
| `contract` | No | Contract file to analyze. Mutually exclusive with --file; positional argument takes precedence if both are provided. |

#### Options

| Option | Aliases | Required | Default | Description |
|---|---|---|---|---|
| `--file` | -f | No |  | Contract file to analyze (alternative to positional argument). |
| `--adapter` |  | No |  | LLM adapter to use. |
| `--model` |  | No |  | Model name to pass to the adapter. |
| `--show-prompt` |  | No | `false` | Output the constructed prompt without calling the LLM API. |
| `--fail-on` |  | No | `"error"` | Minimum severity that causes a non-zero exit. |
| `--output` | -o | No |  | Write result to a file instead of stdout. |
| `--report-format` |  | No | `"json"` | Output format for the audit report. |
| `--log-file` | -l | No |  | Write agent progress log to this file path. |

#### Constraints

| Rule | Members |
|---|---|
| Mutually exclusive | `contract`, `file` |

#### Exit Codes

**Exit 0:** Completed without blocking findings.

- **stdout:** format=`{options.report-format}`

  | Property | Type | Required | Description |
  |---|---|---|---|
  | `summary` | `string` | Yes |  |
  | `risk_level` | `"low" \| "medium" \| "high" \| "critical"` | Yes |  |
  | `findings` | `object[]` | Yes |  |
  | `findings[].id` | `string` | No | Unique finding identifier. |
  | `findings[].severity` | `"info" \| "warning" \| "error" \| "critical"` | Yes |  |
  | `findings[].category` | `string` | Yes | Finding category (e.g. missing-policy, inconsistent-risk). |
  | `findings[].target` | `string` | No | Target of the finding (command ID, schema path). |
  | `findings[].location` | `string` | No | Location within the target. |
  | `findings[].message` | `string` | Yes |  |
  | `findings[].recommendation` | `string` | No |  |
  | `findings[].confidence` | `number (min: 0, max: 1)` | No | Confidence score (0-1) for LLM-generated findings. |
  | `findings[].evidence` | `object[]` | No |  |
  | `findings[].evidence[].kind` | `enum(7 values)` | Yes |  |
  | `findings[].evidence[].target` | `string` | No | Target identifier (file path, command ID, schema name). |
  | `findings[].evidence[].location` | `string` | No | Location within the target (line number, JSON pointer). |
  | `findings[].evidence[].excerpt` | `string` | No | Relevant excerpt from the target. |
  | `findings[].details` | `Record<string, any>` | No |  |
  | `recommended_actions` | `object[]` | No |  |
  | `recommended_actions[].kind` | `enum(6 values)` | Yes |  |
  | `recommended_actions[].title` | `string` | Yes |  |
  | `recommended_actions[].command` | `string` | No | CLI command to run (for run_command kind). |
  | `recommended_actions[].target` | `string` | No | Target file or resource. |
  | `recommended_actions[].rationale` | `string` | No |  |
  | `metadata` | `object` | No |  |
  | `metadata.tool` | `string` | No |  |
  | `metadata.command` | `string` | No |  |
  | `metadata.version` | `string` | No |  |
  | `metadata.generated_at` | `string` | No |  |
  | `metadata.adapter` | `string` | No |  |
  | `metadata.model` | `string` | No |  |

  <details>
  <summary>JSON Schema</summary>

  ```json
  {
    "type": "object",
    "description": "Top-level result from an agent audit. Canonical schema for agent interoperability across toolchains.",
    "required": [
      "summary",
      "risk_level",
      "findings"
    ],
    "properties": {
      "summary": {
        "type": "string"
      },
      "risk_level": {
        "type": "string",
        "enum": [
          "low",
          "medium",
          "high",
          "critical"
        ]
      },
      "findings": {
        "type": "array",
        "items": {
          "type": "object",
          "description": "A single finding from an agent audit or analysis.",
          "required": [
            "severity",
            "category",
            "message"
          ],
          "properties": {
            "id": {
              "type": "string",
              "description": "Unique finding identifier."
            },
            "severity": {
              "type": "string",
              "enum": [
                "info",
                "warning",
                "error",
                "critical"
              ]
            },
            "category": {
              "type": "string",
              "description": "Finding category (e.g. missing-policy, inconsistent-risk)."
            },
            "target": {
              "type": "string",
              "description": "Target of the finding (command ID, schema path)."
            },
            "location": {
              "type": "string",
              "description": "Location within the target."
            },
            "message": {
              "type": "string"
            },
            "recommendation": {
              "type": "string"
            },
            "confidence": {
              "type": "number",
              "minimum": 0,
              "maximum": 1,
              "description": "Confidence score (0-1) for LLM-generated findings."
            },
            "evidence": {
              "type": "array",
              "items": {
                "type": "object",
                "description": "Evidence supporting an agent finding.",
                "required": [
                  "kind"
                ],
                "properties": {
                  "kind": {
                    "type": "string",
                    "enum": [
                      "file",
                      "command",
                      "schema",
                      "diff",
                      "stdout",
                      "stderr",
                      "text"
                    ]
                  },
                  "target": {
                    "type": "string",
                    "description": "Target identifier (file path, command ID, schema name)."
                  },
                  "location": {
                    "type": "string",
                    "description": "Location within the target (line number, JSON pointer)."
                  },
                  "excerpt": {
                    "type": "string",
                    "description": "Relevant excerpt from the target."
                  }
                }
              }
            },
            "details": {
              "type": "object",
              "additionalProperties": true
            }
          }
        }
      },
      "recommended_actions": {
        "type": "array",
        "items": {
          "type": "object",
          "description": "A recommended action from an agent audit.",
          "required": [
            "kind",
            "title"
          ],
          "properties": {
            "kind": {
              "type": "string",
              "enum": [
                "run_command",
                "edit_file",
                "review",
                "confirm",
                "block",
                "ignore"
              ]
            },
            "title": {
              "type": "string"
            },
            "command": {
              "type": "string",
              "description": "CLI command to run (for run_command kind)."
            },
            "target": {
              "type": "string",
              "description": "Target file or resource."
            },
            "rationale": {
              "type": "string"
            }
          }
        }
      },
      "metadata": {
        "type": "object",
        "properties": {
          "tool": {
            "type": "string"
          },
          "command": {
            "type": "string"
          },
          "version": {
            "type": "string"
          },
          "generated_at": {
            "type": "string"
          },
          "adapter": {
            "type": "string"
          },
          "model": {
            "type": "string"
          }
        }
      }
    }
  }
  ```

  </details>

**Exit 1:** Unexpected error.

- **stderr:** format=`json`

  | Property | Type | Required | Description |
  |---|---|---|---|
  | `code` | `string` | Yes |  |
  | `message` | `string` | Yes |  |
  | `details` | `Record<string, any>` | No |  |

  <details>
  <summary>JSON Schema</summary>

  ```json
  {
    "type": "object",
    "required": [
      "code",
      "message"
    ],
    "properties": {
      "code": {
        "type": "string"
      },
      "message": {
        "type": "string"
      },
      "details": {
        "type": "object",
        "additionalProperties": true
      }
    }
  }
  ```

  </details>

**Exit 2:** Invalid input or configuration.

- **stderr:** format=`json`

  | Property | Type | Required | Description |
  |---|---|---|---|
  | `code` | `string` | Yes |  |
  | `message` | `string` | Yes |  |
  | `details` | `Record<string, any>` | No |  |

  <details>
  <summary>JSON Schema</summary>

  ```json
  {
    "type": "object",
    "required": [
      "code",
      "message"
    ],
    "properties": {
      "code": {
        "type": "string"
      },
      "message": {
        "type": "string"
      },
      "details": {
        "type": "object",
        "additionalProperties": true
      }
    }
  }
  ```

  </details>

**Exit 3:** Contract validation/parse failed.

- **stderr:** format=`json`

  | Property | Type | Required | Description |
  |---|---|---|---|
  | `code` | `string` | Yes |  |
  | `message` | `string` | Yes |  |
  | `details` | `Record<string, any>` | No |  |

  <details>
  <summary>JSON Schema</summary>

  ```json
  {
    "type": "object",
    "required": [
      "code",
      "message"
    ],
    "properties": {
      "code": {
        "type": "string"
      },
      "message": {
        "type": "string"
      },
      "details": {
        "type": "object",
        "additionalProperties": true
      }
    }
  }
  ```

  </details>

**Exit 10:** Completed with blocking findings.

- **stdout:** format=`{options.report-format}`

  | Property | Type | Required | Description |
  |---|---|---|---|
  | `summary` | `string` | Yes |  |
  | `risk_level` | `"low" \| "medium" \| "high" \| "critical"` | Yes |  |
  | `findings` | `object[]` | Yes |  |
  | `findings[].id` | `string` | No | Unique finding identifier. |
  | `findings[].severity` | `"info" \| "warning" \| "error" \| "critical"` | Yes |  |
  | `findings[].category` | `string` | Yes | Finding category (e.g. missing-policy, inconsistent-risk). |
  | `findings[].target` | `string` | No | Target of the finding (command ID, schema path). |
  | `findings[].location` | `string` | No | Location within the target. |
  | `findings[].message` | `string` | Yes |  |
  | `findings[].recommendation` | `string` | No |  |
  | `findings[].confidence` | `number (min: 0, max: 1)` | No | Confidence score (0-1) for LLM-generated findings. |
  | `findings[].evidence` | `object[]` | No |  |
  | `findings[].evidence[].kind` | `enum(7 values)` | Yes |  |
  | `findings[].evidence[].target` | `string` | No | Target identifier (file path, command ID, schema name). |
  | `findings[].evidence[].location` | `string` | No | Location within the target (line number, JSON pointer). |
  | `findings[].evidence[].excerpt` | `string` | No | Relevant excerpt from the target. |
  | `findings[].details` | `Record<string, any>` | No |  |
  | `recommended_actions` | `object[]` | No |  |
  | `recommended_actions[].kind` | `enum(6 values)` | Yes |  |
  | `recommended_actions[].title` | `string` | Yes |  |
  | `recommended_actions[].command` | `string` | No | CLI command to run (for run_command kind). |
  | `recommended_actions[].target` | `string` | No | Target file or resource. |
  | `recommended_actions[].rationale` | `string` | No |  |
  | `metadata` | `object` | No |  |
  | `metadata.tool` | `string` | No |  |
  | `metadata.command` | `string` | No |  |
  | `metadata.version` | `string` | No |  |
  | `metadata.generated_at` | `string` | No |  |
  | `metadata.adapter` | `string` | No |  |
  | `metadata.model` | `string` | No |  |

  <details>
  <summary>JSON Schema</summary>

  ```json
  {
    "type": "object",
    "description": "Top-level result from an agent audit. Canonical schema for agent interoperability across toolchains.",
    "required": [
      "summary",
      "risk_level",
      "findings"
    ],
    "properties": {
      "summary": {
        "type": "string"
      },
      "risk_level": {
        "type": "string",
        "enum": [
          "low",
          "medium",
          "high",
          "critical"
        ]
      },
      "findings": {
        "type": "array",
        "items": {
          "type": "object",
          "description": "A single finding from an agent audit or analysis.",
          "required": [
            "severity",
            "category",
            "message"
          ],
          "properties": {
            "id": {
              "type": "string",
              "description": "Unique finding identifier."
            },
            "severity": {
              "type": "string",
              "enum": [
                "info",
                "warning",
                "error",
                "critical"
              ]
            },
            "category": {
              "type": "string",
              "description": "Finding category (e.g. missing-policy, inconsistent-risk)."
            },
            "target": {
              "type": "string",
              "description": "Target of the finding (command ID, schema path)."
            },
            "location": {
              "type": "string",
              "description": "Location within the target."
            },
            "message": {
              "type": "string"
            },
            "recommendation": {
              "type": "string"
            },
            "confidence": {
              "type": "number",
              "minimum": 0,
              "maximum": 1,
              "description": "Confidence score (0-1) for LLM-generated findings."
            },
            "evidence": {
              "type": "array",
              "items": {
                "type": "object",
                "description": "Evidence supporting an agent finding.",
                "required": [
                  "kind"
                ],
                "properties": {
                  "kind": {
                    "type": "string",
                    "enum": [
                      "file",
                      "command",
                      "schema",
                      "diff",
                      "stdout",
                      "stderr",
                      "text"
                    ]
                  },
                  "target": {
                    "type": "string",
                    "description": "Target identifier (file path, command ID, schema name)."
                  },
                  "location": {
                    "type": "string",
                    "description": "Location within the target (line number, JSON pointer)."
                  },
                  "excerpt": {
                    "type": "string",
                    "description": "Relevant excerpt from the target."
                  }
                }
              }
            },
            "details": {
              "type": "object",
              "additionalProperties": true
            }
          }
        }
      },
      "recommended_actions": {
        "type": "array",
        "items": {
          "type": "object",
          "description": "A recommended action from an agent audit.",
          "required": [
            "kind",
            "title"
          ],
          "properties": {
            "kind": {
              "type": "string",
              "enum": [
                "run_command",
                "edit_file",
                "review",
                "confirm",
                "block",
                "ignore"
              ]
            },
            "title": {
              "type": "string"
            },
            "command": {
              "type": "string",
              "description": "CLI command to run (for run_command kind)."
            },
            "target": {
              "type": "string",
              "description": "Target file or resource."
            },
            "rationale": {
              "type": "string"
            }
          }
        }
      },
      "metadata": {
        "type": "object",
        "properties": {
          "tool": {
            "type": "string"
          },
          "command": {
            "type": "string"
          },
          "version": {
            "type": "string"
          },
          "generated_at": {
            "type": "string"
          },
          "adapter": {
            "type": "string"
          },
          "model": {
            "type": "string"
          }
        }
      }
    }
  }
  ```

  </details>

**Exit 11:** Runtime dependency missing (agent-contracts-runtime).

- **stderr:** format=`json`

  | Property | Type | Required | Description |
  |---|---|---|---|
  | `code` | `string` | Yes |  |
  | `message` | `string` | Yes |  |
  | `details` | `Record<string, any>` | No |  |

  <details>
  <summary>JSON Schema</summary>

  ```json
  {
    "type": "object",
    "required": [
      "code",
      "message"
    ],
    "properties": {
      "code": {
        "type": "string"
      },
      "message": {
        "type": "string"
      },
      "details": {
        "type": "object",
        "additionalProperties": true
      }
    }
  }
  ```

  </details>

**Exit 12:** LLM provider or adapter error.

- **stderr:** format=`json`

  | Property | Type | Required | Description |
  |---|---|---|---|
  | `code` | `string` | Yes |  |
  | `message` | `string` | Yes |  |
  | `details` | `Record<string, any>` | No |  |

  <details>
  <summary>JSON Schema</summary>

  ```json
  {
    "type": "object",
    "required": [
      "code",
      "message"
    ],
    "properties": {
      "code": {
        "type": "string"
      },
      "message": {
        "type": "string"
      },
      "details": {
        "type": "object",
        "additionalProperties": true
      }
    }
  }
  ```

  </details>

#### Extensions

```yaml
x-agent:
  riskLevel: low
  requiresConfirmation: false
  idempotent: true
  sideEffects:
    - network
  sideEffectNote: Makes network calls to the configured LLM provider when adapter is not mock. Filesystem write only when --output is specified.
  safeDryRunOption: show-prompt
  expectedDurationMs: 120000
  retryableExitCodes:
    - 1
    - 12
```

---

### explain-diff

Explain contract diff in human- and agent-readable form.

Takes a diff result (from cli-contracts diff) and generates human-friendly explanations including breaking change impact, migration notes, semver suggestions, and release note drafts. At least one input pair must be provided: either positional arguments (old new) or --base/--head options.

**Usage:**

```
cli-contracts explain-diff old.yaml new.yaml
```
```
cli-contracts explain-diff --base main --head HEAD --adapter gemini
```
```
cli-contracts explain-diff old.yaml new.yaml --show-prompt
```

#### Arguments

| Name | Required | Description |
|---|---|---|
| `old` | No | Path to the old (base) contract file. |
| `new` | No | Path to the new (head) contract file. |

#### Options

| Option | Aliases | Required | Default | Description |
|---|---|---|---|---|
| `--base` |  | No |  | Git ref for the base version. |
| `--head` |  | No |  | Git ref for the head version. |
| `--contract-path` | -p | No | `"cli-contract.yaml"` | Contract file path within the repository (used with --base/--head). |
| `--adapter` |  | No |  | LLM adapter to use. |
| `--model` |  | No |  | Model name to pass to the adapter. |
| `--show-prompt` |  | No | `false` | Output the constructed prompt without calling the LLM API. |
| `--fail-on` |  | No | `"error"` | Minimum severity that causes a non-zero exit. |
| `--output` | -o | No |  | Write result to a file instead of stdout. |
| `--report-format` |  | No | `"json"` | Output format for the audit report. |
| `--log-file` | -l | No |  | Write agent progress log to this file path. |

#### Exit Codes

**Exit 0:** Completed without blocking findings.

- **stdout:** format=`{options.report-format}`

  | Property | Type | Required | Description |
  |---|---|---|---|
  | `summary` | `string` | Yes |  |
  | `risk_level` | `"low" \| "medium" \| "high" \| "critical"` | Yes |  |
  | `findings` | `object[]` | Yes |  |
  | `findings[].id` | `string` | No | Unique finding identifier. |
  | `findings[].severity` | `"info" \| "warning" \| "error" \| "critical"` | Yes |  |
  | `findings[].category` | `string` | Yes | Finding category (e.g. missing-policy, inconsistent-risk). |
  | `findings[].target` | `string` | No | Target of the finding (command ID, schema path). |
  | `findings[].location` | `string` | No | Location within the target. |
  | `findings[].message` | `string` | Yes |  |
  | `findings[].recommendation` | `string` | No |  |
  | `findings[].confidence` | `number (min: 0, max: 1)` | No | Confidence score (0-1) for LLM-generated findings. |
  | `findings[].evidence` | `object[]` | No |  |
  | `findings[].evidence[].kind` | `enum(7 values)` | Yes |  |
  | `findings[].evidence[].target` | `string` | No | Target identifier (file path, command ID, schema name). |
  | `findings[].evidence[].location` | `string` | No | Location within the target (line number, JSON pointer). |
  | `findings[].evidence[].excerpt` | `string` | No | Relevant excerpt from the target. |
  | `findings[].details` | `Record<string, any>` | No |  |
  | `recommended_actions` | `object[]` | No |  |
  | `recommended_actions[].kind` | `enum(6 values)` | Yes |  |
  | `recommended_actions[].title` | `string` | Yes |  |
  | `recommended_actions[].command` | `string` | No | CLI command to run (for run_command kind). |
  | `recommended_actions[].target` | `string` | No | Target file or resource. |
  | `recommended_actions[].rationale` | `string` | No |  |
  | `metadata` | `object` | No |  |
  | `metadata.tool` | `string` | No |  |
  | `metadata.command` | `string` | No |  |
  | `metadata.version` | `string` | No |  |
  | `metadata.generated_at` | `string` | No |  |
  | `metadata.adapter` | `string` | No |  |
  | `metadata.model` | `string` | No |  |

  <details>
  <summary>JSON Schema</summary>

  ```json
  {
    "type": "object",
    "description": "Top-level result from an agent audit. Canonical schema for agent interoperability across toolchains.",
    "required": [
      "summary",
      "risk_level",
      "findings"
    ],
    "properties": {
      "summary": {
        "type": "string"
      },
      "risk_level": {
        "type": "string",
        "enum": [
          "low",
          "medium",
          "high",
          "critical"
        ]
      },
      "findings": {
        "type": "array",
        "items": {
          "type": "object",
          "description": "A single finding from an agent audit or analysis.",
          "required": [
            "severity",
            "category",
            "message"
          ],
          "properties": {
            "id": {
              "type": "string",
              "description": "Unique finding identifier."
            },
            "severity": {
              "type": "string",
              "enum": [
                "info",
                "warning",
                "error",
                "critical"
              ]
            },
            "category": {
              "type": "string",
              "description": "Finding category (e.g. missing-policy, inconsistent-risk)."
            },
            "target": {
              "type": "string",
              "description": "Target of the finding (command ID, schema path)."
            },
            "location": {
              "type": "string",
              "description": "Location within the target."
            },
            "message": {
              "type": "string"
            },
            "recommendation": {
              "type": "string"
            },
            "confidence": {
              "type": "number",
              "minimum": 0,
              "maximum": 1,
              "description": "Confidence score (0-1) for LLM-generated findings."
            },
            "evidence": {
              "type": "array",
              "items": {
                "type": "object",
                "description": "Evidence supporting an agent finding.",
                "required": [
                  "kind"
                ],
                "properties": {
                  "kind": {
                    "type": "string",
                    "enum": [
                      "file",
                      "command",
                      "schema",
                      "diff",
                      "stdout",
                      "stderr",
                      "text"
                    ]
                  },
                  "target": {
                    "type": "string",
                    "description": "Target identifier (file path, command ID, schema name)."
                  },
                  "location": {
                    "type": "string",
                    "description": "Location within the target (line number, JSON pointer)."
                  },
                  "excerpt": {
                    "type": "string",
                    "description": "Relevant excerpt from the target."
                  }
                }
              }
            },
            "details": {
              "type": "object",
              "additionalProperties": true
            }
          }
        }
      },
      "recommended_actions": {
        "type": "array",
        "items": {
          "type": "object",
          "description": "A recommended action from an agent audit.",
          "required": [
            "kind",
            "title"
          ],
          "properties": {
            "kind": {
              "type": "string",
              "enum": [
                "run_command",
                "edit_file",
                "review",
                "confirm",
                "block",
                "ignore"
              ]
            },
            "title": {
              "type": "string"
            },
            "command": {
              "type": "string",
              "description": "CLI command to run (for run_command kind)."
            },
            "target": {
              "type": "string",
              "description": "Target file or resource."
            },
            "rationale": {
              "type": "string"
            }
          }
        }
      },
      "metadata": {
        "type": "object",
        "properties": {
          "tool": {
            "type": "string"
          },
          "command": {
            "type": "string"
          },
          "version": {
            "type": "string"
          },
          "generated_at": {
            "type": "string"
          },
          "adapter": {
            "type": "string"
          },
          "model": {
            "type": "string"
          }
        }
      }
    }
  }
  ```

  </details>

**Exit 1:** Unexpected error.

- **stderr:** format=`json`

  | Property | Type | Required | Description |
  |---|---|---|---|
  | `code` | `string` | Yes |  |
  | `message` | `string` | Yes |  |
  | `details` | `Record<string, any>` | No |  |

  <details>
  <summary>JSON Schema</summary>

  ```json
  {
    "type": "object",
    "required": [
      "code",
      "message"
    ],
    "properties": {
      "code": {
        "type": "string"
      },
      "message": {
        "type": "string"
      },
      "details": {
        "type": "object",
        "additionalProperties": true
      }
    }
  }
  ```

  </details>

**Exit 2:** Invalid input or configuration.

- **stderr:** format=`json`

  | Property | Type | Required | Description |
  |---|---|---|---|
  | `code` | `string` | Yes |  |
  | `message` | `string` | Yes |  |
  | `details` | `Record<string, any>` | No |  |

  <details>
  <summary>JSON Schema</summary>

  ```json
  {
    "type": "object",
    "required": [
      "code",
      "message"
    ],
    "properties": {
      "code": {
        "type": "string"
      },
      "message": {
        "type": "string"
      },
      "details": {
        "type": "object",
        "additionalProperties": true
      }
    }
  }
  ```

  </details>

**Exit 3:** Contract validation/parse failed.

- **stderr:** format=`json`

  | Property | Type | Required | Description |
  |---|---|---|---|
  | `code` | `string` | Yes |  |
  | `message` | `string` | Yes |  |
  | `details` | `Record<string, any>` | No |  |

  <details>
  <summary>JSON Schema</summary>

  ```json
  {
    "type": "object",
    "required": [
      "code",
      "message"
    ],
    "properties": {
      "code": {
        "type": "string"
      },
      "message": {
        "type": "string"
      },
      "details": {
        "type": "object",
        "additionalProperties": true
      }
    }
  }
  ```

  </details>

**Exit 10:** Completed with blocking findings.

- **stdout:** format=`{options.report-format}`

  | Property | Type | Required | Description |
  |---|---|---|---|
  | `summary` | `string` | Yes |  |
  | `risk_level` | `"low" \| "medium" \| "high" \| "critical"` | Yes |  |
  | `findings` | `object[]` | Yes |  |
  | `findings[].id` | `string` | No | Unique finding identifier. |
  | `findings[].severity` | `"info" \| "warning" \| "error" \| "critical"` | Yes |  |
  | `findings[].category` | `string` | Yes | Finding category (e.g. missing-policy, inconsistent-risk). |
  | `findings[].target` | `string` | No | Target of the finding (command ID, schema path). |
  | `findings[].location` | `string` | No | Location within the target. |
  | `findings[].message` | `string` | Yes |  |
  | `findings[].recommendation` | `string` | No |  |
  | `findings[].confidence` | `number (min: 0, max: 1)` | No | Confidence score (0-1) for LLM-generated findings. |
  | `findings[].evidence` | `object[]` | No |  |
  | `findings[].evidence[].kind` | `enum(7 values)` | Yes |  |
  | `findings[].evidence[].target` | `string` | No | Target identifier (file path, command ID, schema name). |
  | `findings[].evidence[].location` | `string` | No | Location within the target (line number, JSON pointer). |
  | `findings[].evidence[].excerpt` | `string` | No | Relevant excerpt from the target. |
  | `findings[].details` | `Record<string, any>` | No |  |
  | `recommended_actions` | `object[]` | No |  |
  | `recommended_actions[].kind` | `enum(6 values)` | Yes |  |
  | `recommended_actions[].title` | `string` | Yes |  |
  | `recommended_actions[].command` | `string` | No | CLI command to run (for run_command kind). |
  | `recommended_actions[].target` | `string` | No | Target file or resource. |
  | `recommended_actions[].rationale` | `string` | No |  |
  | `metadata` | `object` | No |  |
  | `metadata.tool` | `string` | No |  |
  | `metadata.command` | `string` | No |  |
  | `metadata.version` | `string` | No |  |
  | `metadata.generated_at` | `string` | No |  |
  | `metadata.adapter` | `string` | No |  |
  | `metadata.model` | `string` | No |  |

  <details>
  <summary>JSON Schema</summary>

  ```json
  {
    "type": "object",
    "description": "Top-level result from an agent audit. Canonical schema for agent interoperability across toolchains.",
    "required": [
      "summary",
      "risk_level",
      "findings"
    ],
    "properties": {
      "summary": {
        "type": "string"
      },
      "risk_level": {
        "type": "string",
        "enum": [
          "low",
          "medium",
          "high",
          "critical"
        ]
      },
      "findings": {
        "type": "array",
        "items": {
          "type": "object",
          "description": "A single finding from an agent audit or analysis.",
          "required": [
            "severity",
            "category",
            "message"
          ],
          "properties": {
            "id": {
              "type": "string",
              "description": "Unique finding identifier."
            },
            "severity": {
              "type": "string",
              "enum": [
                "info",
                "warning",
                "error",
                "critical"
              ]
            },
            "category": {
              "type": "string",
              "description": "Finding category (e.g. missing-policy, inconsistent-risk)."
            },
            "target": {
              "type": "string",
              "description": "Target of the finding (command ID, schema path)."
            },
            "location": {
              "type": "string",
              "description": "Location within the target."
            },
            "message": {
              "type": "string"
            },
            "recommendation": {
              "type": "string"
            },
            "confidence": {
              "type": "number",
              "minimum": 0,
              "maximum": 1,
              "description": "Confidence score (0-1) for LLM-generated findings."
            },
            "evidence": {
              "type": "array",
              "items": {
                "type": "object",
                "description": "Evidence supporting an agent finding.",
                "required": [
                  "kind"
                ],
                "properties": {
                  "kind": {
                    "type": "string",
                    "enum": [
                      "file",
                      "command",
                      "schema",
                      "diff",
                      "stdout",
                      "stderr",
                      "text"
                    ]
                  },
                  "target": {
                    "type": "string",
                    "description": "Target identifier (file path, command ID, schema name)."
                  },
                  "location": {
                    "type": "string",
                    "description": "Location within the target (line number, JSON pointer)."
                  },
                  "excerpt": {
                    "type": "string",
                    "description": "Relevant excerpt from the target."
                  }
                }
              }
            },
            "details": {
              "type": "object",
              "additionalProperties": true
            }
          }
        }
      },
      "recommended_actions": {
        "type": "array",
        "items": {
          "type": "object",
          "description": "A recommended action from an agent audit.",
          "required": [
            "kind",
            "title"
          ],
          "properties": {
            "kind": {
              "type": "string",
              "enum": [
                "run_command",
                "edit_file",
                "review",
                "confirm",
                "block",
                "ignore"
              ]
            },
            "title": {
              "type": "string"
            },
            "command": {
              "type": "string",
              "description": "CLI command to run (for run_command kind)."
            },
            "target": {
              "type": "string",
              "description": "Target file or resource."
            },
            "rationale": {
              "type": "string"
            }
          }
        }
      },
      "metadata": {
        "type": "object",
        "properties": {
          "tool": {
            "type": "string"
          },
          "command": {
            "type": "string"
          },
          "version": {
            "type": "string"
          },
          "generated_at": {
            "type": "string"
          },
          "adapter": {
            "type": "string"
          },
          "model": {
            "type": "string"
          }
        }
      }
    }
  }
  ```

  </details>

**Exit 11:** Runtime dependency missing (agent-contracts-runtime).

- **stderr:** format=`json`

  | Property | Type | Required | Description |
  |---|---|---|---|
  | `code` | `string` | Yes |  |
  | `message` | `string` | Yes |  |
  | `details` | `Record<string, any>` | No |  |

  <details>
  <summary>JSON Schema</summary>

  ```json
  {
    "type": "object",
    "required": [
      "code",
      "message"
    ],
    "properties": {
      "code": {
        "type": "string"
      },
      "message": {
        "type": "string"
      },
      "details": {
        "type": "object",
        "additionalProperties": true
      }
    }
  }
  ```

  </details>

**Exit 12:** LLM provider or adapter error.

- **stderr:** format=`json`

  | Property | Type | Required | Description |
  |---|---|---|---|
  | `code` | `string` | Yes |  |
  | `message` | `string` | Yes |  |
  | `details` | `Record<string, any>` | No |  |

  <details>
  <summary>JSON Schema</summary>

  ```json
  {
    "type": "object",
    "required": [
      "code",
      "message"
    ],
    "properties": {
      "code": {
        "type": "string"
      },
      "message": {
        "type": "string"
      },
      "details": {
        "type": "object",
        "additionalProperties": true
      }
    }
  }
  ```

  </details>

#### Extensions

```yaml
x-agent:
  riskLevel: low
  requiresConfirmation: false
  idempotent: true
  sideEffects:
    - network
  sideEffectNote: Makes network calls to the configured LLM provider when adapter is not mock. Filesystem write only when --output is specified.
  safeDryRunOption: show-prompt
  expectedDurationMs: 120000
  retryableExitCodes:
    - 1
    - 12
```

---

### check-reference

Check LLM command conformance against the reference specification.

Verifies whether LLM-powered commands in a target cli-contract.yaml conform to the cli-contracts reference specification. Checks standard option sets, exit codes, x-agent metadata, output schema conformance to the agent-contracts canonical audit result schema (via $ref or compatible inline definition), and agent-evidence base properties. Performs deterministic pre-analysis and uses LLM for semantic evaluation of overall conformance quality.

**Usage:**

```
cli-contracts check-reference path/to/cli-contract.yaml
```
```
cli-contracts check-reference --file path/to/cli-contract.yaml --adapter openai
```
```
cli-contracts check-reference --file path/to/cli-contract.yaml --show-prompt
```

#### Arguments

| Name | Required | Description |
|---|---|---|
| `contract` | No | Contract file to check. Mutually exclusive with --file; positional argument takes precedence if both are provided. |

#### Options

| Option | Aliases | Required | Default | Description |
|---|---|---|---|---|
| `--file` | -f | No |  | Contract file to check (alternative to positional argument). |
| `--adapter` |  | No |  | LLM adapter to use. |
| `--model` |  | No |  | Model name to pass to the adapter. |
| `--show-prompt` |  | No | `false` | Output the constructed prompt without calling the LLM API. |
| `--fail-on` |  | No | `"error"` | Minimum severity that causes a non-zero exit. |
| `--output` | -o | No |  | Write result to a file instead of stdout. |
| `--scope` |  | No | `"contract"` | What to check. "contract" checks the contract definition against the reference spec (default). "implementation" checks that source code conforms to the contract. "all" checks both. |
| `--report-format` |  | No | `"json"` | Output format for the conformance report. |
| `--log-file` | -l | No |  | Write agent progress log to this file path. |

#### Constraints

| Rule | Members |
|---|---|
| Mutually exclusive | `contract`, `file` |

#### Exit Codes

**Exit 0:** All LLM commands conform to the reference specification.

- **stdout:** format=`{options.report-format}`

  | Property | Type | Required | Description |
  |---|---|---|---|
  | `summary` | `string` | Yes |  |
  | `risk_level` | `"low" \| "medium" \| "high" \| "critical"` | Yes |  |
  | `findings` | `object[]` | Yes |  |
  | `findings[].id` | `string` | No | Unique finding identifier. |
  | `findings[].severity` | `"info" \| "warning" \| "error" \| "critical"` | Yes |  |
  | `findings[].category` | `string` | Yes | Finding category (e.g. missing-policy, inconsistent-risk). |
  | `findings[].target` | `string` | No | Target of the finding (command ID, schema path). |
  | `findings[].location` | `string` | No | Location within the target. |
  | `findings[].message` | `string` | Yes |  |
  | `findings[].recommendation` | `string` | No |  |
  | `findings[].confidence` | `number (min: 0, max: 1)` | No | Confidence score (0-1) for LLM-generated findings. |
  | `findings[].evidence` | `object[]` | No |  |
  | `findings[].evidence[].kind` | `enum(7 values)` | Yes |  |
  | `findings[].evidence[].target` | `string` | No | Target identifier (file path, command ID, schema name). |
  | `findings[].evidence[].location` | `string` | No | Location within the target (line number, JSON pointer). |
  | `findings[].evidence[].excerpt` | `string` | No | Relevant excerpt from the target. |
  | `findings[].details` | `Record<string, any>` | No |  |
  | `recommended_actions` | `object[]` | No |  |
  | `recommended_actions[].kind` | `enum(6 values)` | Yes |  |
  | `recommended_actions[].title` | `string` | Yes |  |
  | `recommended_actions[].command` | `string` | No | CLI command to run (for run_command kind). |
  | `recommended_actions[].target` | `string` | No | Target file or resource. |
  | `recommended_actions[].rationale` | `string` | No |  |
  | `metadata` | `object` | No |  |
  | `metadata.tool` | `string` | No |  |
  | `metadata.command` | `string` | No |  |
  | `metadata.version` | `string` | No |  |
  | `metadata.generated_at` | `string` | No |  |
  | `metadata.adapter` | `string` | No |  |
  | `metadata.model` | `string` | No |  |

  <details>
  <summary>JSON Schema</summary>

  ```json
  {
    "type": "object",
    "description": "Top-level result from an agent audit. Canonical schema for agent interoperability across toolchains.",
    "required": [
      "summary",
      "risk_level",
      "findings"
    ],
    "properties": {
      "summary": {
        "type": "string"
      },
      "risk_level": {
        "type": "string",
        "enum": [
          "low",
          "medium",
          "high",
          "critical"
        ]
      },
      "findings": {
        "type": "array",
        "items": {
          "type": "object",
          "description": "A single finding from an agent audit or analysis.",
          "required": [
            "severity",
            "category",
            "message"
          ],
          "properties": {
            "id": {
              "type": "string",
              "description": "Unique finding identifier."
            },
            "severity": {
              "type": "string",
              "enum": [
                "info",
                "warning",
                "error",
                "critical"
              ]
            },
            "category": {
              "type": "string",
              "description": "Finding category (e.g. missing-policy, inconsistent-risk)."
            },
            "target": {
              "type": "string",
              "description": "Target of the finding (command ID, schema path)."
            },
            "location": {
              "type": "string",
              "description": "Location within the target."
            },
            "message": {
              "type": "string"
            },
            "recommendation": {
              "type": "string"
            },
            "confidence": {
              "type": "number",
              "minimum": 0,
              "maximum": 1,
              "description": "Confidence score (0-1) for LLM-generated findings."
            },
            "evidence": {
              "type": "array",
              "items": {
                "type": "object",
                "description": "Evidence supporting an agent finding.",
                "required": [
                  "kind"
                ],
                "properties": {
                  "kind": {
                    "type": "string",
                    "enum": [
                      "file",
                      "command",
                      "schema",
                      "diff",
                      "stdout",
                      "stderr",
                      "text"
                    ]
                  },
                  "target": {
                    "type": "string",
                    "description": "Target identifier (file path, command ID, schema name)."
                  },
                  "location": {
                    "type": "string",
                    "description": "Location within the target (line number, JSON pointer)."
                  },
                  "excerpt": {
                    "type": "string",
                    "description": "Relevant excerpt from the target."
                  }
                }
              }
            },
            "details": {
              "type": "object",
              "additionalProperties": true
            }
          }
        }
      },
      "recommended_actions": {
        "type": "array",
        "items": {
          "type": "object",
          "description": "A recommended action from an agent audit.",
          "required": [
            "kind",
            "title"
          ],
          "properties": {
            "kind": {
              "type": "string",
              "enum": [
                "run_command",
                "edit_file",
                "review",
                "confirm",
                "block",
                "ignore"
              ]
            },
            "title": {
              "type": "string"
            },
            "command": {
              "type": "string",
              "description": "CLI command to run (for run_command kind)."
            },
            "target": {
              "type": "string",
              "description": "Target file or resource."
            },
            "rationale": {
              "type": "string"
            }
          }
        }
      },
      "metadata": {
        "type": "object",
        "properties": {
          "tool": {
            "type": "string"
          },
          "command": {
            "type": "string"
          },
          "version": {
            "type": "string"
          },
          "generated_at": {
            "type": "string"
          },
          "adapter": {
            "type": "string"
          },
          "model": {
            "type": "string"
          }
        }
      }
    }
  }
  ```

  </details>

**Exit 1:** Unexpected error.

- **stderr:** format=`json`

  | Property | Type | Required | Description |
  |---|---|---|---|
  | `code` | `string` | Yes |  |
  | `message` | `string` | Yes |  |
  | `details` | `Record<string, any>` | No |  |

  <details>
  <summary>JSON Schema</summary>

  ```json
  {
    "type": "object",
    "required": [
      "code",
      "message"
    ],
    "properties": {
      "code": {
        "type": "string"
      },
      "message": {
        "type": "string"
      },
      "details": {
        "type": "object",
        "additionalProperties": true
      }
    }
  }
  ```

  </details>

**Exit 2:** Invalid input or configuration.

- **stderr:** format=`json`

  | Property | Type | Required | Description |
  |---|---|---|---|
  | `code` | `string` | Yes |  |
  | `message` | `string` | Yes |  |
  | `details` | `Record<string, any>` | No |  |

  <details>
  <summary>JSON Schema</summary>

  ```json
  {
    "type": "object",
    "required": [
      "code",
      "message"
    ],
    "properties": {
      "code": {
        "type": "string"
      },
      "message": {
        "type": "string"
      },
      "details": {
        "type": "object",
        "additionalProperties": true
      }
    }
  }
  ```

  </details>

**Exit 3:** Contract validation/parse failed.

- **stderr:** format=`json`

  | Property | Type | Required | Description |
  |---|---|---|---|
  | `code` | `string` | Yes |  |
  | `message` | `string` | Yes |  |
  | `details` | `Record<string, any>` | No |  |

  <details>
  <summary>JSON Schema</summary>

  ```json
  {
    "type": "object",
    "required": [
      "code",
      "message"
    ],
    "properties": {
      "code": {
        "type": "string"
      },
      "message": {
        "type": "string"
      },
      "details": {
        "type": "object",
        "additionalProperties": true
      }
    }
  }
  ```

  </details>

**Exit 10:** Conformance issues found above --fail-on threshold.

- **stdout:** format=`{options.report-format}`

  | Property | Type | Required | Description |
  |---|---|---|---|
  | `summary` | `string` | Yes |  |
  | `risk_level` | `"low" \| "medium" \| "high" \| "critical"` | Yes |  |
  | `findings` | `object[]` | Yes |  |
  | `findings[].id` | `string` | No | Unique finding identifier. |
  | `findings[].severity` | `"info" \| "warning" \| "error" \| "critical"` | Yes |  |
  | `findings[].category` | `string` | Yes | Finding category (e.g. missing-policy, inconsistent-risk). |
  | `findings[].target` | `string` | No | Target of the finding (command ID, schema path). |
  | `findings[].location` | `string` | No | Location within the target. |
  | `findings[].message` | `string` | Yes |  |
  | `findings[].recommendation` | `string` | No |  |
  | `findings[].confidence` | `number (min: 0, max: 1)` | No | Confidence score (0-1) for LLM-generated findings. |
  | `findings[].evidence` | `object[]` | No |  |
  | `findings[].evidence[].kind` | `enum(7 values)` | Yes |  |
  | `findings[].evidence[].target` | `string` | No | Target identifier (file path, command ID, schema name). |
  | `findings[].evidence[].location` | `string` | No | Location within the target (line number, JSON pointer). |
  | `findings[].evidence[].excerpt` | `string` | No | Relevant excerpt from the target. |
  | `findings[].details` | `Record<string, any>` | No |  |
  | `recommended_actions` | `object[]` | No |  |
  | `recommended_actions[].kind` | `enum(6 values)` | Yes |  |
  | `recommended_actions[].title` | `string` | Yes |  |
  | `recommended_actions[].command` | `string` | No | CLI command to run (for run_command kind). |
  | `recommended_actions[].target` | `string` | No | Target file or resource. |
  | `recommended_actions[].rationale` | `string` | No |  |
  | `metadata` | `object` | No |  |
  | `metadata.tool` | `string` | No |  |
  | `metadata.command` | `string` | No |  |
  | `metadata.version` | `string` | No |  |
  | `metadata.generated_at` | `string` | No |  |
  | `metadata.adapter` | `string` | No |  |
  | `metadata.model` | `string` | No |  |

  <details>
  <summary>JSON Schema</summary>

  ```json
  {
    "type": "object",
    "description": "Top-level result from an agent audit. Canonical schema for agent interoperability across toolchains.",
    "required": [
      "summary",
      "risk_level",
      "findings"
    ],
    "properties": {
      "summary": {
        "type": "string"
      },
      "risk_level": {
        "type": "string",
        "enum": [
          "low",
          "medium",
          "high",
          "critical"
        ]
      },
      "findings": {
        "type": "array",
        "items": {
          "type": "object",
          "description": "A single finding from an agent audit or analysis.",
          "required": [
            "severity",
            "category",
            "message"
          ],
          "properties": {
            "id": {
              "type": "string",
              "description": "Unique finding identifier."
            },
            "severity": {
              "type": "string",
              "enum": [
                "info",
                "warning",
                "error",
                "critical"
              ]
            },
            "category": {
              "type": "string",
              "description": "Finding category (e.g. missing-policy, inconsistent-risk)."
            },
            "target": {
              "type": "string",
              "description": "Target of the finding (command ID, schema path)."
            },
            "location": {
              "type": "string",
              "description": "Location within the target."
            },
            "message": {
              "type": "string"
            },
            "recommendation": {
              "type": "string"
            },
            "confidence": {
              "type": "number",
              "minimum": 0,
              "maximum": 1,
              "description": "Confidence score (0-1) for LLM-generated findings."
            },
            "evidence": {
              "type": "array",
              "items": {
                "type": "object",
                "description": "Evidence supporting an agent finding.",
                "required": [
                  "kind"
                ],
                "properties": {
                  "kind": {
                    "type": "string",
                    "enum": [
                      "file",
                      "command",
                      "schema",
                      "diff",
                      "stdout",
                      "stderr",
                      "text"
                    ]
                  },
                  "target": {
                    "type": "string",
                    "description": "Target identifier (file path, command ID, schema name)."
                  },
                  "location": {
                    "type": "string",
                    "description": "Location within the target (line number, JSON pointer)."
                  },
                  "excerpt": {
                    "type": "string",
                    "description": "Relevant excerpt from the target."
                  }
                }
              }
            },
            "details": {
              "type": "object",
              "additionalProperties": true
            }
          }
        }
      },
      "recommended_actions": {
        "type": "array",
        "items": {
          "type": "object",
          "description": "A recommended action from an agent audit.",
          "required": [
            "kind",
            "title"
          ],
          "properties": {
            "kind": {
              "type": "string",
              "enum": [
                "run_command",
                "edit_file",
                "review",
                "confirm",
                "block",
                "ignore"
              ]
            },
            "title": {
              "type": "string"
            },
            "command": {
              "type": "string",
              "description": "CLI command to run (for run_command kind)."
            },
            "target": {
              "type": "string",
              "description": "Target file or resource."
            },
            "rationale": {
              "type": "string"
            }
          }
        }
      },
      "metadata": {
        "type": "object",
        "properties": {
          "tool": {
            "type": "string"
          },
          "command": {
            "type": "string"
          },
          "version": {
            "type": "string"
          },
          "generated_at": {
            "type": "string"
          },
          "adapter": {
            "type": "string"
          },
          "model": {
            "type": "string"
          }
        }
      }
    }
  }
  ```

  </details>

**Exit 11:** Runtime dependency missing (agent-contracts-runtime).

- **stderr:** format=`json`

  | Property | Type | Required | Description |
  |---|---|---|---|
  | `code` | `string` | Yes |  |
  | `message` | `string` | Yes |  |
  | `details` | `Record<string, any>` | No |  |

  <details>
  <summary>JSON Schema</summary>

  ```json
  {
    "type": "object",
    "required": [
      "code",
      "message"
    ],
    "properties": {
      "code": {
        "type": "string"
      },
      "message": {
        "type": "string"
      },
      "details": {
        "type": "object",
        "additionalProperties": true
      }
    }
  }
  ```

  </details>

**Exit 12:** LLM provider or adapter error.

- **stderr:** format=`json`

  | Property | Type | Required | Description |
  |---|---|---|---|
  | `code` | `string` | Yes |  |
  | `message` | `string` | Yes |  |
  | `details` | `Record<string, any>` | No |  |

  <details>
  <summary>JSON Schema</summary>

  ```json
  {
    "type": "object",
    "required": [
      "code",
      "message"
    ],
    "properties": {
      "code": {
        "type": "string"
      },
      "message": {
        "type": "string"
      },
      "details": {
        "type": "object",
        "additionalProperties": true
      }
    }
  }
  ```

  </details>

#### Extensions

```yaml
x-agent:
  riskLevel: low
  requiresConfirmation: false
  idempotent: true
  sideEffects:
    - network
  sideEffectNote: Makes network calls to the configured LLM provider when adapter is not mock. Filesystem write only when --output is specified.
  safeDryRunOption: show-prompt
  expectedDurationMs: 120000
  retryableExitCodes:
    - 1
    - 12
```

---

### suggest

Generate a contract draft from existing CLI sources.

Generates a cli-contract.yaml draft from existing CLI sources such as README, --help output, or source code. Results require human review before adoption. At least one --from-* option must be provided.

**Usage:**

```
cli-contracts suggest --from-readme README.md
```
```
cli-contracts suggest --from-help help.txt
```
```
cli-contracts suggest --from-source src/cli.ts
```
```
cli-contracts suggest --from-readme README.md --adapter gemini
```

#### Options

| Option | Aliases | Required | Default | Description |
|---|---|---|---|---|
| `--from-readme` |  | No |  | Path to a README file to extract CLI information from. |
| `--from-help` |  | No |  | Path to a file containing --help output. |
| `--from-source` |  | No |  | Path to CLI source code file. |
| `--adapter` |  | No |  | LLM adapter to use. |
| `--model` |  | No |  | Model name to pass to the adapter. |
| `--show-prompt` |  | No | `false` | Output the constructed prompt without calling the LLM API. |
| `--fail-on` |  | No | `"error"` | Minimum severity that causes a non-zero exit. |
| `--output` | -o | No |  | Write result to a file instead of stdout. |
| `--report-format` |  | No | `"json"` | Output format for the suggestion report. |
| `--log-file` | -l | No |  | Write agent progress log to this file path. |

#### Constraints

| Rule | Members |
|---|---|
| Required one of | `from-readme`, `from-help`, `from-source` |

#### Exit Codes

**Exit 0:** Suggestion generated successfully.

- **stdout:** format=`{options.report-format}`

  | Property | Type | Required | Description |
  |---|---|---|---|
  | `summary` | `string` | Yes |  |
  | `risk_level` | `"low" \| "medium" \| "high" \| "critical"` | Yes |  |
  | `findings` | `object[]` | Yes |  |
  | `findings[].id` | `string` | No | Unique finding identifier. |
  | `findings[].severity` | `"info" \| "warning" \| "error" \| "critical"` | Yes |  |
  | `findings[].category` | `string` | Yes | Finding category (e.g. missing-policy, inconsistent-risk). |
  | `findings[].target` | `string` | No | Target of the finding (command ID, schema path). |
  | `findings[].location` | `string` | No | Location within the target. |
  | `findings[].message` | `string` | Yes |  |
  | `findings[].recommendation` | `string` | No |  |
  | `findings[].confidence` | `number (min: 0, max: 1)` | No | Confidence score (0-1) for LLM-generated findings. |
  | `findings[].evidence` | `object[]` | No |  |
  | `findings[].evidence[].kind` | `enum(7 values)` | Yes |  |
  | `findings[].evidence[].target` | `string` | No | Target identifier (file path, command ID, schema name). |
  | `findings[].evidence[].location` | `string` | No | Location within the target (line number, JSON pointer). |
  | `findings[].evidence[].excerpt` | `string` | No | Relevant excerpt from the target. |
  | `findings[].details` | `Record<string, any>` | No |  |
  | `recommended_actions` | `object[]` | No |  |
  | `recommended_actions[].kind` | `enum(6 values)` | Yes |  |
  | `recommended_actions[].title` | `string` | Yes |  |
  | `recommended_actions[].command` | `string` | No | CLI command to run (for run_command kind). |
  | `recommended_actions[].target` | `string` | No | Target file or resource. |
  | `recommended_actions[].rationale` | `string` | No |  |
  | `metadata` | `object` | No |  |
  | `metadata.tool` | `string` | No |  |
  | `metadata.command` | `string` | No |  |
  | `metadata.version` | `string` | No |  |
  | `metadata.generated_at` | `string` | No |  |
  | `metadata.adapter` | `string` | No |  |
  | `metadata.model` | `string` | No |  |

  <details>
  <summary>JSON Schema</summary>

  ```json
  {
    "type": "object",
    "description": "Top-level result from an agent audit. Canonical schema for agent interoperability across toolchains.",
    "required": [
      "summary",
      "risk_level",
      "findings"
    ],
    "properties": {
      "summary": {
        "type": "string"
      },
      "risk_level": {
        "type": "string",
        "enum": [
          "low",
          "medium",
          "high",
          "critical"
        ]
      },
      "findings": {
        "type": "array",
        "items": {
          "type": "object",
          "description": "A single finding from an agent audit or analysis.",
          "required": [
            "severity",
            "category",
            "message"
          ],
          "properties": {
            "id": {
              "type": "string",
              "description": "Unique finding identifier."
            },
            "severity": {
              "type": "string",
              "enum": [
                "info",
                "warning",
                "error",
                "critical"
              ]
            },
            "category": {
              "type": "string",
              "description": "Finding category (e.g. missing-policy, inconsistent-risk)."
            },
            "target": {
              "type": "string",
              "description": "Target of the finding (command ID, schema path)."
            },
            "location": {
              "type": "string",
              "description": "Location within the target."
            },
            "message": {
              "type": "string"
            },
            "recommendation": {
              "type": "string"
            },
            "confidence": {
              "type": "number",
              "minimum": 0,
              "maximum": 1,
              "description": "Confidence score (0-1) for LLM-generated findings."
            },
            "evidence": {
              "type": "array",
              "items": {
                "type": "object",
                "description": "Evidence supporting an agent finding.",
                "required": [
                  "kind"
                ],
                "properties": {
                  "kind": {
                    "type": "string",
                    "enum": [
                      "file",
                      "command",
                      "schema",
                      "diff",
                      "stdout",
                      "stderr",
                      "text"
                    ]
                  },
                  "target": {
                    "type": "string",
                    "description": "Target identifier (file path, command ID, schema name)."
                  },
                  "location": {
                    "type": "string",
                    "description": "Location within the target (line number, JSON pointer)."
                  },
                  "excerpt": {
                    "type": "string",
                    "description": "Relevant excerpt from the target."
                  }
                }
              }
            },
            "details": {
              "type": "object",
              "additionalProperties": true
            }
          }
        }
      },
      "recommended_actions": {
        "type": "array",
        "items": {
          "type": "object",
          "description": "A recommended action from an agent audit.",
          "required": [
            "kind",
            "title"
          ],
          "properties": {
            "kind": {
              "type": "string",
              "enum": [
                "run_command",
                "edit_file",
                "review",
                "confirm",
                "block",
                "ignore"
              ]
            },
            "title": {
              "type": "string"
            },
            "command": {
              "type": "string",
              "description": "CLI command to run (for run_command kind)."
            },
            "target": {
              "type": "string",
              "description": "Target file or resource."
            },
            "rationale": {
              "type": "string"
            }
          }
        }
      },
      "metadata": {
        "type": "object",
        "properties": {
          "tool": {
            "type": "string"
          },
          "command": {
            "type": "string"
          },
          "version": {
            "type": "string"
          },
          "generated_at": {
            "type": "string"
          },
          "adapter": {
            "type": "string"
          },
          "model": {
            "type": "string"
          }
        }
      }
    }
  }
  ```

  </details>

**Exit 1:** Unexpected error.

- **stderr:** format=`json`

  | Property | Type | Required | Description |
  |---|---|---|---|
  | `code` | `string` | Yes |  |
  | `message` | `string` | Yes |  |
  | `details` | `Record<string, any>` | No |  |

  <details>
  <summary>JSON Schema</summary>

  ```json
  {
    "type": "object",
    "required": [
      "code",
      "message"
    ],
    "properties": {
      "code": {
        "type": "string"
      },
      "message": {
        "type": "string"
      },
      "details": {
        "type": "object",
        "additionalProperties": true
      }
    }
  }
  ```

  </details>

**Exit 2:** Invalid input or no source specified.

- **stderr:** format=`json`

  | Property | Type | Required | Description |
  |---|---|---|---|
  | `code` | `string` | Yes |  |
  | `message` | `string` | Yes |  |
  | `details` | `Record<string, any>` | No |  |

  <details>
  <summary>JSON Schema</summary>

  ```json
  {
    "type": "object",
    "required": [
      "code",
      "message"
    ],
    "properties": {
      "code": {
        "type": "string"
      },
      "message": {
        "type": "string"
      },
      "details": {
        "type": "object",
        "additionalProperties": true
      }
    }
  }
  ```

  </details>

**Exit 3:** Contract validation/parse failed.

- **stderr:** format=`json`

  | Property | Type | Required | Description |
  |---|---|---|---|
  | `code` | `string` | Yes |  |
  | `message` | `string` | Yes |  |
  | `details` | `Record<string, any>` | No |  |

  <details>
  <summary>JSON Schema</summary>

  ```json
  {
    "type": "object",
    "required": [
      "code",
      "message"
    ],
    "properties": {
      "code": {
        "type": "string"
      },
      "message": {
        "type": "string"
      },
      "details": {
        "type": "object",
        "additionalProperties": true
      }
    }
  }
  ```

  </details>

**Exit 10:** Suggestion generated with blocking issues.

- **stdout:** format=`{options.report-format}`

  | Property | Type | Required | Description |
  |---|---|---|---|
  | `summary` | `string` | Yes |  |
  | `risk_level` | `"low" \| "medium" \| "high" \| "critical"` | Yes |  |
  | `findings` | `object[]` | Yes |  |
  | `findings[].id` | `string` | No | Unique finding identifier. |
  | `findings[].severity` | `"info" \| "warning" \| "error" \| "critical"` | Yes |  |
  | `findings[].category` | `string` | Yes | Finding category (e.g. missing-policy, inconsistent-risk). |
  | `findings[].target` | `string` | No | Target of the finding (command ID, schema path). |
  | `findings[].location` | `string` | No | Location within the target. |
  | `findings[].message` | `string` | Yes |  |
  | `findings[].recommendation` | `string` | No |  |
  | `findings[].confidence` | `number (min: 0, max: 1)` | No | Confidence score (0-1) for LLM-generated findings. |
  | `findings[].evidence` | `object[]` | No |  |
  | `findings[].evidence[].kind` | `enum(7 values)` | Yes |  |
  | `findings[].evidence[].target` | `string` | No | Target identifier (file path, command ID, schema name). |
  | `findings[].evidence[].location` | `string` | No | Location within the target (line number, JSON pointer). |
  | `findings[].evidence[].excerpt` | `string` | No | Relevant excerpt from the target. |
  | `findings[].details` | `Record<string, any>` | No |  |
  | `recommended_actions` | `object[]` | No |  |
  | `recommended_actions[].kind` | `enum(6 values)` | Yes |  |
  | `recommended_actions[].title` | `string` | Yes |  |
  | `recommended_actions[].command` | `string` | No | CLI command to run (for run_command kind). |
  | `recommended_actions[].target` | `string` | No | Target file or resource. |
  | `recommended_actions[].rationale` | `string` | No |  |
  | `metadata` | `object` | No |  |
  | `metadata.tool` | `string` | No |  |
  | `metadata.command` | `string` | No |  |
  | `metadata.version` | `string` | No |  |
  | `metadata.generated_at` | `string` | No |  |
  | `metadata.adapter` | `string` | No |  |
  | `metadata.model` | `string` | No |  |

  <details>
  <summary>JSON Schema</summary>

  ```json
  {
    "type": "object",
    "description": "Top-level result from an agent audit. Canonical schema for agent interoperability across toolchains.",
    "required": [
      "summary",
      "risk_level",
      "findings"
    ],
    "properties": {
      "summary": {
        "type": "string"
      },
      "risk_level": {
        "type": "string",
        "enum": [
          "low",
          "medium",
          "high",
          "critical"
        ]
      },
      "findings": {
        "type": "array",
        "items": {
          "type": "object",
          "description": "A single finding from an agent audit or analysis.",
          "required": [
            "severity",
            "category",
            "message"
          ],
          "properties": {
            "id": {
              "type": "string",
              "description": "Unique finding identifier."
            },
            "severity": {
              "type": "string",
              "enum": [
                "info",
                "warning",
                "error",
                "critical"
              ]
            },
            "category": {
              "type": "string",
              "description": "Finding category (e.g. missing-policy, inconsistent-risk)."
            },
            "target": {
              "type": "string",
              "description": "Target of the finding (command ID, schema path)."
            },
            "location": {
              "type": "string",
              "description": "Location within the target."
            },
            "message": {
              "type": "string"
            },
            "recommendation": {
              "type": "string"
            },
            "confidence": {
              "type": "number",
              "minimum": 0,
              "maximum": 1,
              "description": "Confidence score (0-1) for LLM-generated findings."
            },
            "evidence": {
              "type": "array",
              "items": {
                "type": "object",
                "description": "Evidence supporting an agent finding.",
                "required": [
                  "kind"
                ],
                "properties": {
                  "kind": {
                    "type": "string",
                    "enum": [
                      "file",
                      "command",
                      "schema",
                      "diff",
                      "stdout",
                      "stderr",
                      "text"
                    ]
                  },
                  "target": {
                    "type": "string",
                    "description": "Target identifier (file path, command ID, schema name)."
                  },
                  "location": {
                    "type": "string",
                    "description": "Location within the target (line number, JSON pointer)."
                  },
                  "excerpt": {
                    "type": "string",
                    "description": "Relevant excerpt from the target."
                  }
                }
              }
            },
            "details": {
              "type": "object",
              "additionalProperties": true
            }
          }
        }
      },
      "recommended_actions": {
        "type": "array",
        "items": {
          "type": "object",
          "description": "A recommended action from an agent audit.",
          "required": [
            "kind",
            "title"
          ],
          "properties": {
            "kind": {
              "type": "string",
              "enum": [
                "run_command",
                "edit_file",
                "review",
                "confirm",
                "block",
                "ignore"
              ]
            },
            "title": {
              "type": "string"
            },
            "command": {
              "type": "string",
              "description": "CLI command to run (for run_command kind)."
            },
            "target": {
              "type": "string",
              "description": "Target file or resource."
            },
            "rationale": {
              "type": "string"
            }
          }
        }
      },
      "metadata": {
        "type": "object",
        "properties": {
          "tool": {
            "type": "string"
          },
          "command": {
            "type": "string"
          },
          "version": {
            "type": "string"
          },
          "generated_at": {
            "type": "string"
          },
          "adapter": {
            "type": "string"
          },
          "model": {
            "type": "string"
          }
        }
      }
    }
  }
  ```

  </details>

**Exit 11:** Runtime dependency missing (agent-contracts-runtime).

- **stderr:** format=`json`

  | Property | Type | Required | Description |
  |---|---|---|---|
  | `code` | `string` | Yes |  |
  | `message` | `string` | Yes |  |
  | `details` | `Record<string, any>` | No |  |

  <details>
  <summary>JSON Schema</summary>

  ```json
  {
    "type": "object",
    "required": [
      "code",
      "message"
    ],
    "properties": {
      "code": {
        "type": "string"
      },
      "message": {
        "type": "string"
      },
      "details": {
        "type": "object",
        "additionalProperties": true
      }
    }
  }
  ```

  </details>

**Exit 12:** LLM provider or adapter error.

- **stderr:** format=`json`

  | Property | Type | Required | Description |
  |---|---|---|---|
  | `code` | `string` | Yes |  |
  | `message` | `string` | Yes |  |
  | `details` | `Record<string, any>` | No |  |

  <details>
  <summary>JSON Schema</summary>

  ```json
  {
    "type": "object",
    "required": [
      "code",
      "message"
    ],
    "properties": {
      "code": {
        "type": "string"
      },
      "message": {
        "type": "string"
      },
      "details": {
        "type": "object",
        "additionalProperties": true
      }
    }
  }
  ```

  </details>

#### Extensions

```yaml
x-agent:
  riskLevel: low
  requiresConfirmation: false
  idempotent: true
  sideEffects:
    - network
  sideEffectNote: Makes network calls to the configured LLM provider when adapter is not mock. Filesystem write only when --output is specified.
  safeDryRunOption: show-prompt
  expectedDurationMs: 120000
  retryableExitCodes:
    - 1
    - 12
```

---

### bundle

Generate esbuild bundle config for a cli-contracts project via LLM.

Analyzes a cli-contracts project structure (entry point, dependencies, dynamic imports, version handling) and generates a tailored esbuild.bundle.mjs build script. The LLM identifies patterns that require custom esbuild plugins (obfuscated agent-contracts-runtime imports, build-time version inlining, policy-runtime embedding) and produces a ready-to-use single-file bundle configuration. Results require human review before adoption.

**Usage:**

```
cli-contracts bundle
```
```
cli-contracts bundle --project-dir ./my-cli --show-prompt
```
```
cli-contracts bundle --adapter claude --output esbuild.bundle.mjs
```

#### Options

| Option | Aliases | Required | Default | Description |
|---|---|---|---|---|
| `--project-dir` | -d | No | `"."` | Project directory to analyze. Must contain package.json and cli-contract.yaml. Defaults to the current working directory. |
| `--adapter` |  | No |  | LLM adapter to use. |
| `--model` |  | No |  | Model name to pass to the adapter. |
| `--show-prompt` |  | No | `false` | Output the constructed prompt without calling the LLM API. |
| `--fail-on` |  | No | `"error"` | Minimum severity that causes a non-zero exit. |
| `--output` | -o | No |  | Write result to a file instead of stdout. |
| `--report-format` |  | No | `"json"` | Output format for the bundle analysis report. |
| `--log-file` | -l | No |  | Write agent progress log to this file path. |

#### Exit Codes

**Exit 0:** Bundle configuration generated successfully.

- **stdout:** format=`{options.report-format}`

  | Property | Type | Required | Description |
  |---|---|---|---|
  | `summary` | `string` | Yes |  |
  | `risk_level` | `"low" \| "medium" \| "high" \| "critical"` | Yes |  |
  | `findings` | `object[]` | Yes |  |
  | `findings[].id` | `string` | No | Unique finding identifier. |
  | `findings[].severity` | `"info" \| "warning" \| "error" \| "critical"` | Yes |  |
  | `findings[].category` | `string` | Yes | Finding category (e.g. missing-policy, inconsistent-risk). |
  | `findings[].target` | `string` | No | Target of the finding (command ID, schema path). |
  | `findings[].location` | `string` | No | Location within the target. |
  | `findings[].message` | `string` | Yes |  |
  | `findings[].recommendation` | `string` | No |  |
  | `findings[].confidence` | `number (min: 0, max: 1)` | No | Confidence score (0-1) for LLM-generated findings. |
  | `findings[].evidence` | `object[]` | No |  |
  | `findings[].evidence[].kind` | `enum(7 values)` | Yes |  |
  | `findings[].evidence[].target` | `string` | No | Target identifier (file path, command ID, schema name). |
  | `findings[].evidence[].location` | `string` | No | Location within the target (line number, JSON pointer). |
  | `findings[].evidence[].excerpt` | `string` | No | Relevant excerpt from the target. |
  | `findings[].details` | `Record<string, any>` | No |  |
  | `recommended_actions` | `object[]` | No |  |
  | `recommended_actions[].kind` | `enum(6 values)` | Yes |  |
  | `recommended_actions[].title` | `string` | Yes |  |
  | `recommended_actions[].command` | `string` | No | CLI command to run (for run_command kind). |
  | `recommended_actions[].target` | `string` | No | Target file or resource. |
  | `recommended_actions[].rationale` | `string` | No |  |
  | `metadata` | `object` | No |  |
  | `metadata.tool` | `string` | No |  |
  | `metadata.command` | `string` | No |  |
  | `metadata.version` | `string` | No |  |
  | `metadata.generated_at` | `string` | No |  |
  | `metadata.adapter` | `string` | No |  |
  | `metadata.model` | `string` | No |  |

  <details>
  <summary>JSON Schema</summary>

  ```json
  {
    "type": "object",
    "description": "Top-level result from an agent audit. Canonical schema for agent interoperability across toolchains.",
    "required": [
      "summary",
      "risk_level",
      "findings"
    ],
    "properties": {
      "summary": {
        "type": "string"
      },
      "risk_level": {
        "type": "string",
        "enum": [
          "low",
          "medium",
          "high",
          "critical"
        ]
      },
      "findings": {
        "type": "array",
        "items": {
          "type": "object",
          "description": "A single finding from an agent audit or analysis.",
          "required": [
            "severity",
            "category",
            "message"
          ],
          "properties": {
            "id": {
              "type": "string",
              "description": "Unique finding identifier."
            },
            "severity": {
              "type": "string",
              "enum": [
                "info",
                "warning",
                "error",
                "critical"
              ]
            },
            "category": {
              "type": "string",
              "description": "Finding category (e.g. missing-policy, inconsistent-risk)."
            },
            "target": {
              "type": "string",
              "description": "Target of the finding (command ID, schema path)."
            },
            "location": {
              "type": "string",
              "description": "Location within the target."
            },
            "message": {
              "type": "string"
            },
            "recommendation": {
              "type": "string"
            },
            "confidence": {
              "type": "number",
              "minimum": 0,
              "maximum": 1,
              "description": "Confidence score (0-1) for LLM-generated findings."
            },
            "evidence": {
              "type": "array",
              "items": {
                "type": "object",
                "description": "Evidence supporting an agent finding.",
                "required": [
                  "kind"
                ],
                "properties": {
                  "kind": {
                    "type": "string",
                    "enum": [
                      "file",
                      "command",
                      "schema",
                      "diff",
                      "stdout",
                      "stderr",
                      "text"
                    ]
                  },
                  "target": {
                    "type": "string",
                    "description": "Target identifier (file path, command ID, schema name)."
                  },
                  "location": {
                    "type": "string",
                    "description": "Location within the target (line number, JSON pointer)."
                  },
                  "excerpt": {
                    "type": "string",
                    "description": "Relevant excerpt from the target."
                  }
                }
              }
            },
            "details": {
              "type": "object",
              "additionalProperties": true
            }
          }
        }
      },
      "recommended_actions": {
        "type": "array",
        "items": {
          "type": "object",
          "description": "A recommended action from an agent audit.",
          "required": [
            "kind",
            "title"
          ],
          "properties": {
            "kind": {
              "type": "string",
              "enum": [
                "run_command",
                "edit_file",
                "review",
                "confirm",
                "block",
                "ignore"
              ]
            },
            "title": {
              "type": "string"
            },
            "command": {
              "type": "string",
              "description": "CLI command to run (for run_command kind)."
            },
            "target": {
              "type": "string",
              "description": "Target file or resource."
            },
            "rationale": {
              "type": "string"
            }
          }
        }
      },
      "metadata": {
        "type": "object",
        "properties": {
          "tool": {
            "type": "string"
          },
          "command": {
            "type": "string"
          },
          "version": {
            "type": "string"
          },
          "generated_at": {
            "type": "string"
          },
          "adapter": {
            "type": "string"
          },
          "model": {
            "type": "string"
          }
        }
      }
    }
  }
  ```

  </details>

**Exit 1:** Unexpected error.

- **stderr:** format=`json`

  | Property | Type | Required | Description |
  |---|---|---|---|
  | `code` | `string` | Yes |  |
  | `message` | `string` | Yes |  |
  | `details` | `Record<string, any>` | No |  |

  <details>
  <summary>JSON Schema</summary>

  ```json
  {
    "type": "object",
    "required": [
      "code",
      "message"
    ],
    "properties": {
      "code": {
        "type": "string"
      },
      "message": {
        "type": "string"
      },
      "details": {
        "type": "object",
        "additionalProperties": true
      }
    }
  }
  ```

  </details>

**Exit 2:** Invalid project directory or missing entry point.

- **stderr:** format=`json`

  | Property | Type | Required | Description |
  |---|---|---|---|
  | `code` | `string` | Yes |  |
  | `message` | `string` | Yes |  |
  | `details` | `Record<string, any>` | No |  |

  <details>
  <summary>JSON Schema</summary>

  ```json
  {
    "type": "object",
    "required": [
      "code",
      "message"
    ],
    "properties": {
      "code": {
        "type": "string"
      },
      "message": {
        "type": "string"
      },
      "details": {
        "type": "object",
        "additionalProperties": true
      }
    }
  }
  ```

  </details>

**Exit 10:** Bundle config generated with blocking issues.

- **stdout:** format=`{options.report-format}`

  | Property | Type | Required | Description |
  |---|---|---|---|
  | `summary` | `string` | Yes |  |
  | `risk_level` | `"low" \| "medium" \| "high" \| "critical"` | Yes |  |
  | `findings` | `object[]` | Yes |  |
  | `findings[].id` | `string` | No | Unique finding identifier. |
  | `findings[].severity` | `"info" \| "warning" \| "error" \| "critical"` | Yes |  |
  | `findings[].category` | `string` | Yes | Finding category (e.g. missing-policy, inconsistent-risk). |
  | `findings[].target` | `string` | No | Target of the finding (command ID, schema path). |
  | `findings[].location` | `string` | No | Location within the target. |
  | `findings[].message` | `string` | Yes |  |
  | `findings[].recommendation` | `string` | No |  |
  | `findings[].confidence` | `number (min: 0, max: 1)` | No | Confidence score (0-1) for LLM-generated findings. |
  | `findings[].evidence` | `object[]` | No |  |
  | `findings[].evidence[].kind` | `enum(7 values)` | Yes |  |
  | `findings[].evidence[].target` | `string` | No | Target identifier (file path, command ID, schema name). |
  | `findings[].evidence[].location` | `string` | No | Location within the target (line number, JSON pointer). |
  | `findings[].evidence[].excerpt` | `string` | No | Relevant excerpt from the target. |
  | `findings[].details` | `Record<string, any>` | No |  |
  | `recommended_actions` | `object[]` | No |  |
  | `recommended_actions[].kind` | `enum(6 values)` | Yes |  |
  | `recommended_actions[].title` | `string` | Yes |  |
  | `recommended_actions[].command` | `string` | No | CLI command to run (for run_command kind). |
  | `recommended_actions[].target` | `string` | No | Target file or resource. |
  | `recommended_actions[].rationale` | `string` | No |  |
  | `metadata` | `object` | No |  |
  | `metadata.tool` | `string` | No |  |
  | `metadata.command` | `string` | No |  |
  | `metadata.version` | `string` | No |  |
  | `metadata.generated_at` | `string` | No |  |
  | `metadata.adapter` | `string` | No |  |
  | `metadata.model` | `string` | No |  |

  <details>
  <summary>JSON Schema</summary>

  ```json
  {
    "type": "object",
    "description": "Top-level result from an agent audit. Canonical schema for agent interoperability across toolchains.",
    "required": [
      "summary",
      "risk_level",
      "findings"
    ],
    "properties": {
      "summary": {
        "type": "string"
      },
      "risk_level": {
        "type": "string",
        "enum": [
          "low",
          "medium",
          "high",
          "critical"
        ]
      },
      "findings": {
        "type": "array",
        "items": {
          "type": "object",
          "description": "A single finding from an agent audit or analysis.",
          "required": [
            "severity",
            "category",
            "message"
          ],
          "properties": {
            "id": {
              "type": "string",
              "description": "Unique finding identifier."
            },
            "severity": {
              "type": "string",
              "enum": [
                "info",
                "warning",
                "error",
                "critical"
              ]
            },
            "category": {
              "type": "string",
              "description": "Finding category (e.g. missing-policy, inconsistent-risk)."
            },
            "target": {
              "type": "string",
              "description": "Target of the finding (command ID, schema path)."
            },
            "location": {
              "type": "string",
              "description": "Location within the target."
            },
            "message": {
              "type": "string"
            },
            "recommendation": {
              "type": "string"
            },
            "confidence": {
              "type": "number",
              "minimum": 0,
              "maximum": 1,
              "description": "Confidence score (0-1) for LLM-generated findings."
            },
            "evidence": {
              "type": "array",
              "items": {
                "type": "object",
                "description": "Evidence supporting an agent finding.",
                "required": [
                  "kind"
                ],
                "properties": {
                  "kind": {
                    "type": "string",
                    "enum": [
                      "file",
                      "command",
                      "schema",
                      "diff",
                      "stdout",
                      "stderr",
                      "text"
                    ]
                  },
                  "target": {
                    "type": "string",
                    "description": "Target identifier (file path, command ID, schema name)."
                  },
                  "location": {
                    "type": "string",
                    "description": "Location within the target (line number, JSON pointer)."
                  },
                  "excerpt": {
                    "type": "string",
                    "description": "Relevant excerpt from the target."
                  }
                }
              }
            },
            "details": {
              "type": "object",
              "additionalProperties": true
            }
          }
        }
      },
      "recommended_actions": {
        "type": "array",
        "items": {
          "type": "object",
          "description": "A recommended action from an agent audit.",
          "required": [
            "kind",
            "title"
          ],
          "properties": {
            "kind": {
              "type": "string",
              "enum": [
                "run_command",
                "edit_file",
                "review",
                "confirm",
                "block",
                "ignore"
              ]
            },
            "title": {
              "type": "string"
            },
            "command": {
              "type": "string",
              "description": "CLI command to run (for run_command kind)."
            },
            "target": {
              "type": "string",
              "description": "Target file or resource."
            },
            "rationale": {
              "type": "string"
            }
          }
        }
      },
      "metadata": {
        "type": "object",
        "properties": {
          "tool": {
            "type": "string"
          },
          "command": {
            "type": "string"
          },
          "version": {
            "type": "string"
          },
          "generated_at": {
            "type": "string"
          },
          "adapter": {
            "type": "string"
          },
          "model": {
            "type": "string"
          }
        }
      }
    }
  }
  ```

  </details>

**Exit 11:** Runtime dependency missing (agent-contracts-runtime).

- **stderr:** format=`json`

  | Property | Type | Required | Description |
  |---|---|---|---|
  | `code` | `string` | Yes |  |
  | `message` | `string` | Yes |  |
  | `details` | `Record<string, any>` | No |  |

  <details>
  <summary>JSON Schema</summary>

  ```json
  {
    "type": "object",
    "required": [
      "code",
      "message"
    ],
    "properties": {
      "code": {
        "type": "string"
      },
      "message": {
        "type": "string"
      },
      "details": {
        "type": "object",
        "additionalProperties": true
      }
    }
  }
  ```

  </details>

**Exit 12:** LLM provider or adapter error.

- **stderr:** format=`json`

  | Property | Type | Required | Description |
  |---|---|---|---|
  | `code` | `string` | Yes |  |
  | `message` | `string` | Yes |  |
  | `details` | `Record<string, any>` | No |  |

  <details>
  <summary>JSON Schema</summary>

  ```json
  {
    "type": "object",
    "required": [
      "code",
      "message"
    ],
    "properties": {
      "code": {
        "type": "string"
      },
      "message": {
        "type": "string"
      },
      "details": {
        "type": "object",
        "additionalProperties": true
      }
    }
  }
  ```

  </details>

#### Extensions

```yaml
x-agent:
  riskLevel: low
  requiresConfirmation: false
  idempotent: true
  sideEffects:
    - network
  sideEffectNote: Makes network calls to the configured LLM provider when adapter is not mock. Filesystem write only when --output is specified.
  safeDryRunOption: show-prompt
  expectedDurationMs: 120000
  retryableExitCodes:
    - 1
    - 12
```

---

### agents

Output the full resolved agent DSL as structured data.

Outputs the complete resolved agent-contracts DSL (agents, tasks, workflows, handoff_types) embedded in this CLI binary. Useful for debugging, external tooling integration, and DSL inspection.

**Usage:**

```
cli-contracts agents
```

#### Exit Codes

**Exit 0:** DSL output successfully.

- **stdout:** format=`text`

**Exit 1:** Failed to load embedded DSL.

- **stderr:** format=`text`

**Exit 2:** Invalid arguments.

- **stderr:** format=`json`

  | Property | Type | Required | Description |
  |---|---|---|---|
  | `code` | `string` | Yes |  |
  | `message` | `string` | Yes |  |
  | `details` | `Record<string, any>` | No |  |

  <details>
  <summary>JSON Schema</summary>

  ```json
  {
    "type": "object",
    "required": [
      "code",
      "message"
    ],
    "properties": {
      "code": {
        "type": "string"
      },
      "message": {
        "type": "string"
      },
      "details": {
        "type": "object",
        "additionalProperties": true
      }
    }
  }
  ```

  </details>

#### Extensions

```yaml
x-agent:
  riskLevel: low
  requiresConfirmation: false
  idempotent: true
  sideEffects:

```

---

---

## Schemas

### Error

Type: `object`

| Property | Type | Required | Description |
|---|---|---|---|
| `code` | `string` | Yes |  |
| `message` | `string` | Yes |  |
| `details` | `Record<string, any>` | No |  |

<details>
<summary>JSON Schema</summary>

```json
{
  "type": "object",
  "required": [
    "code",
    "message"
  ],
  "properties": {
    "code": {
      "type": "string"
    },
    "message": {
      "type": "string"
    },
    "details": {
      "type": "object",
      "additionalProperties": true
    }
  }
}
```

</details>

### InitResult

Type: `object`

| Property | Type | Required | Description |
|---|---|---|---|
| `contractFile` | `string` | Yes | Path to the generated cli-contract.yaml. |
| `configFile` | `string` | No | Path to the generated cli-contracts.config.yaml (if --with-config). |

<details>
<summary>JSON Schema</summary>

```json
{
  "type": "object",
  "required": [
    "contractFile"
  ],
  "properties": {
    "contractFile": {
      "type": "string",
      "description": "Path to the generated cli-contract.yaml."
    },
    "configFile": {
      "type": "string",
      "description": "Path to the generated cli-contracts.config.yaml (if --with-config)."
    }
  }
}
```

</details>

### VersionSyncResult

Type: `object`

| Property | Type | Required | Description |
|---|---|---|---|
| `packageVersion` | `string` | Yes | Version read from the package manifest. |
| `checked` | `boolean` | Yes | True when --check was set, so no file was written. |
| `inSync` | `boolean` | Yes | True when every contract file already declared this version. |
| `files` | `object[]` | Yes |  |
| `files[].file` | `string` | Yes | Contract file path. |
| `files[].contractVersion` | `string` | Yes | info.version as found in the contract file. |
| `files[].packageVersion` | `string` | Yes | Version read from the package manifest. |
| `files[].status` | `"in-sync" \| "updated" \| "out-of-sync"` | Yes | in-sync when the versions already matched, updated when the file was rewritten, out-of-sync when --check found a difference. |

<details>
<summary>JSON Schema</summary>

```json
{
  "type": "object",
  "required": [
    "packageVersion",
    "checked",
    "inSync",
    "files"
  ],
  "properties": {
    "packageVersion": {
      "type": "string",
      "description": "Version read from the package manifest."
    },
    "checked": {
      "type": "boolean",
      "description": "True when --check was set, so no file was written."
    },
    "inSync": {
      "type": "boolean",
      "description": "True when every contract file already declared this version."
    },
    "files": {
      "type": "array",
      "items": {
        "type": "object",
        "required": [
          "file",
          "contractVersion",
          "packageVersion",
          "status"
        ],
        "properties": {
          "file": {
            "type": "string",
            "description": "Contract file path."
          },
          "contractVersion": {
            "type": "string",
            "description": "info.version as found in the contract file."
          },
          "packageVersion": {
            "type": "string",
            "description": "Version read from the package manifest."
          },
          "status": {
            "type": "string",
            "enum": [
              "in-sync",
              "updated",
              "out-of-sync"
            ],
            "description": "in-sync when the versions already matched, updated when the file was rewritten, out-of-sync when --check found a difference."
          }
        }
      }
    }
  }
}
```

</details>

### VersionSyncFile

Type: `object`

| Property | Type | Required | Description |
|---|---|---|---|
| `file` | `string` | Yes | Contract file path. |
| `contractVersion` | `string` | Yes | info.version as found in the contract file. |
| `packageVersion` | `string` | Yes | Version read from the package manifest. |
| `status` | `"in-sync" \| "updated" \| "out-of-sync"` | Yes | in-sync when the versions already matched, updated when the file was rewritten, out-of-sync when --check found a difference. |

<details>
<summary>JSON Schema</summary>

```json
{
  "type": "object",
  "required": [
    "file",
    "contractVersion",
    "packageVersion",
    "status"
  ],
  "properties": {
    "file": {
      "type": "string",
      "description": "Contract file path."
    },
    "contractVersion": {
      "type": "string",
      "description": "info.version as found in the contract file."
    },
    "packageVersion": {
      "type": "string",
      "description": "Version read from the package manifest."
    },
    "status": {
      "type": "string",
      "enum": [
        "in-sync",
        "updated",
        "out-of-sync"
      ],
      "description": "in-sync when the versions already matched, updated when the file was rewritten, out-of-sync when --check found a difference."
    }
  }
}
```

</details>

### ValidateResult

Type: `object`

| Property | Type | Required | Description |
|---|---|---|---|
| `valid` | `boolean` | Yes |  |
| `error_count` | `integer (min: 0)` | Yes |  |
| `warning_count` | `integer (min: 0)` | Yes |  |
| `errors` | `object[]` | Yes |  |
| `errors[].path` | `string` | Yes | JSON pointer to the problematic location (e.g. /commandSets/foo/commands/init). |
| `errors[].message` | `string` | Yes |  |
| `errors[].rule` | `string` | Yes | Validation rule ID (e.g. duplicate-command-id, invalid-exit-code). |
| `errors[].severity` | `"error" \| "warning"` | No |  |
| `warnings` | `object[]` | Yes |  |
| `warnings[].path` | `string` | Yes | JSON pointer to the problematic location (e.g. /commandSets/foo/commands/init). |
| `warnings[].message` | `string` | Yes |  |
| `warnings[].rule` | `string` | Yes | Validation rule ID (e.g. duplicate-command-id, invalid-exit-code). |
| `warnings[].severity` | `"error" \| "warning"` | No |  |

<details>
<summary>JSON Schema</summary>

```json
{
  "type": "object",
  "required": [
    "valid",
    "error_count",
    "warning_count",
    "errors",
    "warnings"
  ],
  "properties": {
    "valid": {
      "type": "boolean"
    },
    "error_count": {
      "type": "integer",
      "minimum": 0
    },
    "warning_count": {
      "type": "integer",
      "minimum": 0
    },
    "errors": {
      "type": "array",
      "items": {
        "type": "object",
        "required": [
          "path",
          "message",
          "rule"
        ],
        "properties": {
          "path": {
            "type": "string",
            "description": "JSON pointer to the problematic location (e.g. /commandSets/foo/commands/init)."
          },
          "message": {
            "type": "string"
          },
          "rule": {
            "type": "string",
            "description": "Validation rule ID (e.g. duplicate-command-id, invalid-exit-code)."
          },
          "severity": {
            "type": "string",
            "enum": [
              "error",
              "warning"
            ]
          }
        }
      }
    },
    "warnings": {
      "type": "array",
      "items": {
        "type": "object",
        "required": [
          "path",
          "message",
          "rule"
        ],
        "properties": {
          "path": {
            "type": "string",
            "description": "JSON pointer to the problematic location (e.g. /commandSets/foo/commands/init)."
          },
          "message": {
            "type": "string"
          },
          "rule": {
            "type": "string",
            "description": "Validation rule ID (e.g. duplicate-command-id, invalid-exit-code)."
          },
          "severity": {
            "type": "string",
            "enum": [
              "error",
              "warning"
            ]
          }
        }
      }
    }
  }
}
```

</details>

### Diagnostic

Type: `object`

| Property | Type | Required | Description |
|---|---|---|---|
| `path` | `string` | Yes | JSON pointer to the problematic location (e.g. /commandSets/foo/commands/init). |
| `message` | `string` | Yes |  |
| `rule` | `string` | Yes | Validation rule ID (e.g. duplicate-command-id, invalid-exit-code). |
| `severity` | `"error" \| "warning"` | No |  |

<details>
<summary>JSON Schema</summary>

```json
{
  "type": "object",
  "required": [
    "path",
    "message",
    "rule"
  ],
  "properties": {
    "path": {
      "type": "string",
      "description": "JSON pointer to the problematic location (e.g. /commandSets/foo/commands/init)."
    },
    "message": {
      "type": "string"
    },
    "rule": {
      "type": "string",
      "description": "Validation rule ID (e.g. duplicate-command-id, invalid-exit-code)."
    },
    "severity": {
      "type": "string",
      "enum": [
        "error",
        "warning"
      ]
    }
  }
}
```

</details>

### GenerateResult

Type: `object`

| Property | Type | Required | Description |
|---|---|---|---|
| `generators` | `object[]` | Yes |  |
| `generators[].name` | `string` | Yes | Generator name (e.g. typescript, rust, markdown). |
| `generators[].status` | `"success" \| "skipped" \| "failed"` | Yes |  |
| `generators[].files` | `string[]` | Yes | List of generated file paths. |
| `generators[].error` | `string` | No | Error message if status is failed. |

<details>
<summary>JSON Schema</summary>

```json
{
  "type": "object",
  "required": [
    "generators"
  ],
  "properties": {
    "generators": {
      "type": "array",
      "items": {
        "type": "object",
        "required": [
          "name",
          "status",
          "files"
        ],
        "properties": {
          "name": {
            "type": "string",
            "description": "Generator name (e.g. typescript, rust, markdown)."
          },
          "status": {
            "type": "string",
            "enum": [
              "success",
              "skipped",
              "failed"
            ]
          },
          "files": {
            "type": "array",
            "items": {
              "type": "string"
            },
            "description": "List of generated file paths."
          },
          "error": {
            "type": "string",
            "description": "Error message if status is failed."
          }
        }
      }
    }
  }
}
```

</details>

### GeneratorOutput

Type: `object`

| Property | Type | Required | Description |
|---|---|---|---|
| `name` | `string` | Yes | Generator name (e.g. typescript, rust, markdown). |
| `status` | `"success" \| "skipped" \| "failed"` | Yes |  |
| `files` | `string[]` | Yes | List of generated file paths. |
| `error` | `string` | No | Error message if status is failed. |

<details>
<summary>JSON Schema</summary>

```json
{
  "type": "object",
  "required": [
    "name",
    "status",
    "files"
  ],
  "properties": {
    "name": {
      "type": "string",
      "description": "Generator name (e.g. typescript, rust, markdown)."
    },
    "status": {
      "type": "string",
      "enum": [
        "success",
        "skipped",
        "failed"
      ]
    },
    "files": {
      "type": "array",
      "items": {
        "type": "string"
      },
      "description": "List of generated file paths."
    },
    "error": {
      "type": "string",
      "description": "Error message if status is failed."
    }
  }
}
```

</details>

### TestResult

Type: `object`

| Property | Type | Required | Description |
|---|---|---|---|
| `total` | `integer (min: 0)` | Yes |  |
| `passed` | `integer (min: 0)` | Yes |  |
| `failed` | `integer (min: 0)` | Yes |  |
| `skipped` | `integer (min: 0)` | Yes |  |
| `durationMs` | `integer (min: 0)` | No |  |
| `cases` | `object[]` | Yes |  |
| `cases[].id` | `string` | Yes | Test case ID. |
| `cases[].status` | `"passed" \| "failed" \| "skipped"` | Yes |  |
| `cases[].durationMs` | `integer (min: 0)` | No |  |
| `cases[].violations` | `object[]` | No |  |
| `cases[].violations[].type` | `enum(7 values)` | Yes |  |
| `cases[].violations[].message` | `string` | Yes |  |
| `cases[].violations[].expected` | `any` | No | Expected value or schema excerpt. |
| `cases[].violations[].actual` | `any` | No | Actual value received. |

<details>
<summary>JSON Schema</summary>

```json
{
  "type": "object",
  "required": [
    "total",
    "passed",
    "failed",
    "skipped",
    "cases"
  ],
  "properties": {
    "total": {
      "type": "integer",
      "minimum": 0
    },
    "passed": {
      "type": "integer",
      "minimum": 0
    },
    "failed": {
      "type": "integer",
      "minimum": 0
    },
    "skipped": {
      "type": "integer",
      "minimum": 0
    },
    "durationMs": {
      "type": "integer",
      "minimum": 0
    },
    "cases": {
      "type": "array",
      "items": {
        "type": "object",
        "required": [
          "id",
          "status"
        ],
        "properties": {
          "id": {
            "type": "string",
            "description": "Test case ID."
          },
          "status": {
            "type": "string",
            "enum": [
              "passed",
              "failed",
              "skipped"
            ]
          },
          "durationMs": {
            "type": "integer",
            "minimum": 0
          },
          "violations": {
            "type": "array",
            "items": {
              "type": "object",
              "required": [
                "type",
                "message"
              ],
              "properties": {
                "type": {
                  "type": "string",
                  "enum": [
                    "exit_code_mismatch",
                    "stdout_schema_mismatch",
                    "stderr_schema_mismatch",
                    "stdout_format_mismatch",
                    "stderr_format_mismatch",
                    "file_missing",
                    "file_schema_mismatch"
                  ]
                },
                "message": {
                  "type": "string"
                },
                "expected": {
                  "description": "Expected value or schema excerpt."
                },
                "actual": {
                  "description": "Actual value received."
                }
              }
            }
          }
        }
      }
    }
  }
}
```

</details>

### TestCaseResult

Type: `object`

| Property | Type | Required | Description |
|---|---|---|---|
| `id` | `string` | Yes | Test case ID. |
| `status` | `"passed" \| "failed" \| "skipped"` | Yes |  |
| `durationMs` | `integer (min: 0)` | No |  |
| `violations` | `object[]` | No |  |
| `violations[].type` | `enum(7 values)` | Yes |  |
| `violations[].message` | `string` | Yes |  |
| `violations[].expected` | `any` | No | Expected value or schema excerpt. |
| `violations[].actual` | `any` | No | Actual value received. |

<details>
<summary>JSON Schema</summary>

```json
{
  "type": "object",
  "required": [
    "id",
    "status"
  ],
  "properties": {
    "id": {
      "type": "string",
      "description": "Test case ID."
    },
    "status": {
      "type": "string",
      "enum": [
        "passed",
        "failed",
        "skipped"
      ]
    },
    "durationMs": {
      "type": "integer",
      "minimum": 0
    },
    "violations": {
      "type": "array",
      "items": {
        "type": "object",
        "required": [
          "type",
          "message"
        ],
        "properties": {
          "type": {
            "type": "string",
            "enum": [
              "exit_code_mismatch",
              "stdout_schema_mismatch",
              "stderr_schema_mismatch",
              "stdout_format_mismatch",
              "stderr_format_mismatch",
              "file_missing",
              "file_schema_mismatch"
            ]
          },
          "message": {
            "type": "string"
          },
          "expected": {
            "description": "Expected value or schema excerpt."
          },
          "actual": {
            "description": "Actual value received."
          }
        }
      }
    }
  }
}
```

</details>

### ContractViolation

Type: `object`

| Property | Type | Required | Description |
|---|---|---|---|
| `type` | `enum(7 values)` | Yes |  |
| `message` | `string` | Yes |  |
| `expected` | `any` | No | Expected value or schema excerpt. |
| `actual` | `any` | No | Actual value received. |

<details>
<summary>JSON Schema</summary>

```json
{
  "type": "object",
  "required": [
    "type",
    "message"
  ],
  "properties": {
    "type": {
      "type": "string",
      "enum": [
        "exit_code_mismatch",
        "stdout_schema_mismatch",
        "stderr_schema_mismatch",
        "stdout_format_mismatch",
        "stderr_format_mismatch",
        "file_missing",
        "file_schema_mismatch"
      ]
    },
    "message": {
      "type": "string"
    },
    "expected": {
      "description": "Expected value or schema excerpt."
    },
    "actual": {
      "description": "Actual value received."
    }
  }
}
```

</details>

### ExtractResult

A self-contained contract subset with all $ref resolved inline. When --include-meta is true, a _meta property is included.

Type: `object`

| Property | Type | Required | Description |
|---|---|---|---|
| `_meta` | `object` | No |  |
| `_meta.source` | `string` | Yes | Path to the source contract file. |
| `_meta.type` | `string` | Yes |  |
| `_meta.extractedAt` | `string (format: date-time)` | Yes | ISO 8601 timestamp of extraction. |
| `_meta.specVersion` | `string` | No | CLI Contracts spec version from the source. |
| `_meta.commands` | `string[]` | Yes | List of command IDs that were extracted. |
| `cli_contracts` | `string` | Yes | Spec version from the source contract. |
| `info` | `object` | Yes | Info block from the source contract. |
| `command_sets` | `object` | Yes | Subset of command sets containing only the requested commands. |
| `components` | `object` | No | Only the schemas referenced by extracted commands. |

<details>
<summary>JSON Schema</summary>

```json
{
  "type": "object",
  "required": [
    "cli_contracts",
    "info",
    "command_sets"
  ],
  "description": "A self-contained contract subset with all $ref resolved inline. When --include-meta is true, a _meta property is included.",
  "properties": {
    "_meta": {
      "type": "object",
      "required": [
        "source",
        "type",
        "extractedAt",
        "commands"
      ],
      "properties": {
        "source": {
          "type": "string",
          "description": "Path to the source contract file."
        },
        "type": {
          "type": "string",
          "const": "cli-contracts/extract"
        },
        "extractedAt": {
          "type": "string",
          "format": "date-time",
          "description": "ISO 8601 timestamp of extraction."
        },
        "specVersion": {
          "type": "string",
          "description": "CLI Contracts spec version from the source."
        },
        "commands": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "List of command IDs that were extracted."
        }
      }
    },
    "cli_contracts": {
      "type": "string",
      "description": "Spec version from the source contract."
    },
    "info": {
      "type": "object",
      "description": "Info block from the source contract."
    },
    "command_sets": {
      "type": "object",
      "description": "Subset of command sets containing only the requested commands."
    },
    "components": {
      "type": "object",
      "description": "Only the schemas referenced by extracted commands."
    }
  }
}
```

</details>

### ExtractMeta

Type: `object`

| Property | Type | Required | Description |
|---|---|---|---|
| `source` | `string` | Yes | Path to the source contract file. |
| `type` | `string` | Yes |  |
| `extractedAt` | `string (format: date-time)` | Yes | ISO 8601 timestamp of extraction. |
| `specVersion` | `string` | No | CLI Contracts spec version from the source. |
| `commands` | `string[]` | Yes | List of command IDs that were extracted. |

<details>
<summary>JSON Schema</summary>

```json
{
  "type": "object",
  "required": [
    "source",
    "type",
    "extractedAt",
    "commands"
  ],
  "properties": {
    "source": {
      "type": "string",
      "description": "Path to the source contract file."
    },
    "type": {
      "type": "string",
      "const": "cli-contracts/extract"
    },
    "extractedAt": {
      "type": "string",
      "format": "date-time",
      "description": "ISO 8601 timestamp of extraction."
    },
    "specVersion": {
      "type": "string",
      "description": "CLI Contracts spec version from the source."
    },
    "commands": {
      "type": "array",
      "items": {
        "type": "string"
      },
      "description": "List of command IDs that were extracted."
    }
  }
}
```

</details>

### DiffResult

Type: `object`

| Property | Type | Required | Description |
|---|---|---|---|
| `has_breaking_changes` | `boolean` | Yes |  |
| `breaking_count` | `integer (min: 0)` | No |  |
| `non_breaking_count` | `integer (min: 0)` | No |  |
| `changes` | `object[]` | Yes |  |
| `changes[].type` | `"added" \| "removed" \| "changed"` | Yes |  |
| `changes[].path` | `string` | Yes | JSON pointer to the changed location. |
| `changes[].breaking` | `boolean` | Yes |  |
| `changes[].description` | `string` | Yes |  |

<details>
<summary>JSON Schema</summary>

```json
{
  "type": "object",
  "required": [
    "has_breaking_changes",
    "changes"
  ],
  "properties": {
    "has_breaking_changes": {
      "type": "boolean"
    },
    "breaking_count": {
      "type": "integer",
      "minimum": 0
    },
    "non_breaking_count": {
      "type": "integer",
      "minimum": 0
    },
    "changes": {
      "type": "array",
      "items": {
        "type": "object",
        "required": [
          "type",
          "path",
          "breaking",
          "description"
        ],
        "properties": {
          "type": {
            "type": "string",
            "enum": [
              "added",
              "removed",
              "changed"
            ]
          },
          "path": {
            "type": "string",
            "description": "JSON pointer to the changed location."
          },
          "breaking": {
            "type": "boolean"
          },
          "description": {
            "type": "string"
          }
        }
      }
    }
  }
}
```

</details>

### DiffChange

Type: `object`

| Property | Type | Required | Description |
|---|---|---|---|
| `type` | `"added" \| "removed" \| "changed"` | Yes |  |
| `path` | `string` | Yes | JSON pointer to the changed location. |
| `breaking` | `boolean` | Yes |  |
| `description` | `string` | Yes |  |

<details>
<summary>JSON Schema</summary>

```json
{
  "type": "object",
  "required": [
    "type",
    "path",
    "breaking",
    "description"
  ],
  "properties": {
    "type": {
      "type": "string",
      "enum": [
        "added",
        "removed",
        "changed"
      ]
    },
    "path": {
      "type": "string",
      "description": "JSON pointer to the changed location."
    },
    "breaking": {
      "type": "boolean"
    },
    "description": {
      "type": "string"
    }
  }
}
```

</details>

### Argument

Type: `object`

| Property | Type | Required | Description |
|---|---|---|---|
| `name` | `string` | Yes |  |
| `index` | `integer (min: 0, max: 9007199254740991)` | No |  |
| `required` | `boolean` | No |  |
| `description` | `string` | No |  |
| `schema` | `object` | No |  |
| `file` | `object` | No |  |
| `file.mode` | `"read" \| "write" \| "append" \| "readWrite"` | Yes |  |
| `file.exists` | `boolean` | No |  |
| `file.media_type` | `string` | No |  |
| `file.encoding` | `string` | No |  |
| `file.schema` | `object` | No |  |
| `file.csv` | `object` | No |  |
| `file.csv.delimiter` | `string` | No |  |
| `file.csv.quote_char` | `string` | No |  |
| `file.csv.header_rows` | `integer (min: -9007199254740991, max: 9007199254740991)` | No |  |
| `file.csv.footer_rows` | `integer (min: -9007199254740991, max: 9007199254740991)` | No |  |
| `variadic` | `boolean` | No |  |

<details>
<summary>JSON Schema</summary>

```json
{
  "type": "object",
  "properties": {
    "name": {
      "type": "string",
      "minLength": 1
    },
    "index": {
      "type": "integer",
      "minimum": 0,
      "maximum": 9007199254740991
    },
    "required": {
      "type": "boolean"
    },
    "description": {
      "type": "string"
    },
    "schema": {
      "type": "object"
    },
    "file": {
      "type": "object",
      "properties": {
        "mode": {
          "type": "string",
          "enum": [
            "read",
            "write",
            "append",
            "readWrite"
          ]
        },
        "exists": {
          "type": "boolean"
        },
        "media_type": {
          "type": "string"
        },
        "encoding": {
          "type": "string"
        },
        "schema": {
          "type": "object"
        },
        "csv": {
          "type": "object",
          "properties": {
            "delimiter": {
              "type": "string"
            },
            "quote_char": {
              "type": "string"
            },
            "header_rows": {
              "type": "integer",
              "minimum": -9007199254740991,
              "maximum": 9007199254740991
            },
            "footer_rows": {
              "type": "integer",
              "minimum": -9007199254740991,
              "maximum": 9007199254740991
            }
          }
        }
      },
      "required": [
        "mode"
      ]
    },
    "variadic": {
      "type": "boolean"
    }
  },
  "required": [
    "name"
  ]
}
```

</details>

### ArtifactSlot

Type: `object`

| Property | Type | Required | Description |
|---|---|---|---|
| `description` | `string` | No |  |
| `direction` | `"read" \| "write" \| "readwrite"` | Yes |  |

<details>
<summary>JSON Schema</summary>

```json
{
  "type": "object",
  "properties": {
    "description": {
      "type": "string"
    },
    "direction": {
      "type": "string",
      "enum": [
        "read",
        "write",
        "readwrite"
      ]
    }
  },
  "required": [
    "direction"
  ]
}
```

</details>

### CliContractsDocument

Type: `object`

| Property | Type | Required | Description |
|---|---|---|---|
| `cli_contracts` | `string` | Yes |  |
| `info` | `object` | Yes |  |
| `info.title` | `string` | Yes |  |
| `info.version` | `string` | Yes |  |
| `info.description` | `string` | No |  |
| `info.license` | `object` | No |  |
| `info.license.name` | `string` | Yes |  |
| `info.contact` | `object` | No |  |
| `info.contact.name` | `string` | No |  |
| `info.contact.url` | `string` | No |  |
| `artifact_slots` | `Record<string, any>` | No |  |
| `command_sets` | `Record<string, any>` | Yes |  |
| `components` | `object` | No |  |
| `components.schemas` | `Record<string, any>` | No |  |
| `components.examples` | `object` | No |  |
| `components.exits` | `Record<string, any>` | No |  |
| `components.stream_items` | `object` | No |  |
| `components.file_schemas` | `object` | No |  |

<details>
<summary>JSON Schema</summary>

```json
{
  "type": "object",
  "properties": {
    "cli_contracts": {
      "type": "string",
      "minLength": 1
    },
    "info": {
      "type": "object",
      "properties": {
        "title": {
          "type": "string",
          "minLength": 1
        },
        "version": {
          "type": "string",
          "minLength": 1
        },
        "description": {
          "type": "string"
        },
        "license": {
          "type": "object",
          "properties": {
            "name": {
              "type": "string"
            }
          },
          "required": [
            "name"
          ]
        },
        "contact": {
          "type": "object",
          "properties": {
            "name": {
              "type": "string"
            },
            "url": {
              "type": "string"
            }
          }
        }
      },
      "required": [
        "title",
        "version"
      ]
    },
    "artifact_slots": {
      "type": "object",
      "additionalProperties": {
        "type": "object",
        "properties": {
          "description": {
            "type": "string"
          },
          "direction": {
            "type": "string",
            "enum": [
              "read",
              "write",
              "readwrite"
            ]
          }
        },
        "required": [
          "direction"
        ]
      }
    },
    "command_sets": {
      "type": "object",
      "additionalProperties": {
        "type": "object",
        "properties": {
          "executable": {
            "type": "string"
          },
          "summary": {
            "type": "string"
          },
          "description": {
            "type": "string"
          },
          "commands": {
            "type": "object",
            "additionalProperties": {
              "type": "object",
              "properties": {
                "path": {
                  "type": "array",
                  "items": {
                    "type": "string"
                  }
                },
                "summary": {
                  "type": "string",
                  "minLength": 1
                },
                "description": {
                  "type": "string"
                },
                "usage": {
                  "type": "array",
                  "items": {
                    "type": "string"
                  }
                },
                "arguments": {
                  "type": "array",
                  "items": {
                    "type": "object",
                    "properties": {
                      "name": {
                        "type": "string",
                        "minLength": 1
                      },
                      "index": {
                        "type": "integer",
                        "minimum": 0,
                        "maximum": 9007199254740991
                      },
                      "required": {
                        "type": "boolean"
                      },
                      "description": {
                        "type": "string"
                      },
                      "schema": {
                        "type": "object"
                      },
                      "file": {
                        "type": "object",
                        "properties": {
                          "mode": {
                            "type": "string",
                            "enum": [
                              "read",
                              "write",
                              "append",
                              "readWrite"
                            ]
                          },
                          "exists": {
                            "type": "boolean"
                          },
                          "media_type": {
                            "type": "string"
                          },
                          "encoding": {
                            "type": "string"
                          },
                          "schema": {
                            "type": "object"
                          },
                          "csv": {
                            "type": "object",
                            "properties": {
                              "delimiter": {
                                "type": "string"
                              },
                              "quote_char": {
                                "type": "string"
                              },
                              "header_rows": {
                                "type": "integer",
                                "minimum": -9007199254740991,
                                "maximum": 9007199254740991
                              },
                              "footer_rows": {
                                "type": "integer",
                                "minimum": -9007199254740991,
                                "maximum": 9007199254740991
                              }
                            }
                          }
                        },
                        "required": [
                          "mode"
                        ]
                      },
                      "variadic": {
                        "type": "boolean"
                      }
                    },
                    "required": [
                      "name"
                    ]
                  }
                },
                "options": {
                  "type": "array",
                  "items": {
                    "type": "object",
                    "properties": {
                      "name": {
                        "type": "string",
                        "minLength": 1
                      },
                      "aliases": {
                        "type": "array",
                        "items": {
                          "type": "string"
                        }
                      },
                      "required": {
                        "type": "boolean"
                      },
                      "value_name": {
                        "type": "string"
                      },
                      "description": {
                        "type": "string"
                      },
                      "schema": {
                        "type": "object"
                      },
                      "file": {
                        "type": "object",
                        "properties": {
                          "mode": {
                            "type": "string",
                            "enum": [
                              "read",
                              "write",
                              "append",
                              "readWrite"
                            ]
                          },
                          "exists": {
                            "type": "boolean"
                          },
                          "media_type": {
                            "type": "string"
                          },
                          "encoding": {
                            "type": "string"
                          },
                          "schema": {
                            "type": "object"
                          },
                          "csv": {
                            "type": "object",
                            "properties": {
                              "delimiter": {
                                "type": "string"
                              },
                              "quote_char": {
                                "type": "string"
                              },
                              "header_rows": {
                                "type": "integer",
                                "minimum": -9007199254740991,
                                "maximum": 9007199254740991
                              },
                              "footer_rows": {
                                "type": "integer",
                                "minimum": -9007199254740991,
                                "maximum": 9007199254740991
                              }
                            }
                          }
                        },
                        "required": [
                          "mode"
                        ]
                      },
                      "effects": {
                        "type": "object",
                        "properties": {
                          "risk_level": {
                            "type": "string",
                            "enum": [
                              "low",
                              "medium",
                              "high",
                              "critical"
                            ]
                          },
                          "reads": {
                            "anyOf": [
                              {
                                "type": "array",
                                "items": {
                                  "type": "string"
                                }
                              },
                              {
                                "type": "array",
                                "items": {
                                  "type": "object",
                                  "properties": {
                                    "target": {
                                      "type": "string",
                                      "minLength": 1
                                    },
                                    "description": {
                                      "type": "string"
                                    }
                                  },
                                  "required": [
                                    "target"
                                  ]
                                }
                              }
                            ]
                          },
                          "writes": {
                            "anyOf": [
                              {
                                "type": "array",
                                "items": {
                                  "type": "string"
                                }
                              },
                              {
                                "type": "array",
                                "items": {
                                  "type": "object",
                                  "properties": {
                                    "target": {
                                      "type": "string",
                                      "minLength": 1
                                    },
                                    "description": {
                                      "type": "string"
                                    },
                                    "overwrite": {
                                      "type": "boolean"
                                    },
                                    "destructive": {
                                      "type": "boolean"
                                    },
                                    "idempotent": {
                                      "type": "boolean"
                                    },
                                    "idempotency_key": {
                                      "type": "string"
                                    },
                                    "idempotent_note": {
                                      "type": "string"
                                    }
                                  },
                                  "required": [
                                    "target"
                                  ]
                                }
                              }
                            ]
                          },
                          "network": {
                            "anyOf": [
                              {
                                "type": "boolean"
                              },
                              {
                                "type": "object",
                                "properties": {
                                  "description": {
                                    "type": "string"
                                  },
                                  "domains": {
                                    "type": "array",
                                    "items": {
                                      "type": "string"
                                    }
                                  },
                                  "requires_secrets": {
                                    "type": "array",
                                    "items": {
                                      "type": "string"
                                    }
                                  },
                                  "idempotent": {
                                    "type": "boolean"
                                  },
                                  "idempotency_key": {
                                    "type": "string"
                                  },
                                  "idempotent_note": {
                                    "type": "string"
                                  }
                                }
                              }
                            ]
                          },
                          "execution_mode": {
                            "type": "string",
                            "enum": [
                              "normal",
                              "long-running",
                              "watch",
                              "interactive",
                              "background"
                            ]
                          },
                          "requires_confirmation": {
                            "type": "boolean"
                          },
                          "description": {
                            "type": "string"
                          },
                          "overwrites": {
                            "type": "boolean"
                          }
                        }
                      },
                      "repeatable": {
                        "type": "boolean"
                      },
                      "deprecated": {
                        "type": "object",
                        "properties": {
                          "since": {
                            "type": "string"
                          },
                          "message": {
                            "type": "string"
                          },
                          "alternative": {
                            "type": "string"
                          }
                        }
                      }
                    },
                    "required": [
                      "name"
                    ]
                  }
                },
                "effects": {
                  "type": "object",
                  "properties": {
                    "risk_level": {
                      "type": "string",
                      "enum": [
                        "low",
                        "medium",
                        "high",
                        "critical"
                      ]
                    },
                    "reads": {
                      "anyOf": [
                        {
                          "type": "array",
                          "items": {
                            "type": "string"
                          }
                        },
                        {
                          "type": "array",
                          "items": {
                            "type": "object",
                            "properties": {
                              "target": {
                                "type": "string",
                                "minLength": 1
                              },
                              "description": {
                                "type": "string"
                              }
                            },
                            "required": [
                              "target"
                            ]
                          }
                        }
                      ]
                    },
                    "writes": {
                      "anyOf": [
                        {
                          "type": "array",
                          "items": {
                            "type": "string"
                          }
                        },
                        {
                          "type": "array",
                          "items": {
                            "type": "object",
                            "properties": {
                              "target": {
                                "type": "string",
                                "minLength": 1
                              },
                              "description": {
                                "type": "string"
                              },
                              "overwrite": {
                                "type": "boolean"
                              },
                              "destructive": {
                                "type": "boolean"
                              },
                              "idempotent": {
                                "type": "boolean"
                              },
                              "idempotency_key": {
                                "type": "string"
                              },
                              "idempotent_note": {
                                "type": "string"
                              }
                            },
                            "required": [
                              "target"
                            ]
                          }
                        }
                      ]
                    },
                    "network": {
                      "anyOf": [
                        {
                          "type": "boolean"
                        },
                        {
                          "type": "object",
                          "properties": {
                            "description": {
                              "type": "string"
                            },
                            "domains": {
                              "type": "array",
                              "items": {
                                "type": "string"
                              }
                            },
                            "requires_secrets": {
                              "type": "array",
                              "items": {
                                "type": "string"
                              }
                            },
                            "idempotent": {
                              "type": "boolean"
                            },
                            "idempotency_key": {
                              "type": "string"
                            },
                            "idempotent_note": {
                              "type": "string"
                            }
                          }
                        }
                      ]
                    },
                    "execution_mode": {
                      "type": "string",
                      "enum": [
                        "normal",
                        "long-running",
                        "watch",
                        "interactive",
                        "background"
                      ]
                    },
                    "requires_confirmation": {
                      "type": "boolean"
                    },
                    "description": {
                      "type": "string"
                    },
                    "overwrites": {
                      "type": "boolean"
                    }
                  }
                },
                "constraints": {
                  "type": "object",
                  "properties": {
                    "mutuallyExclusive": {
                      "type": "array",
                      "items": {
                        "type": "array",
                        "items": {
                          "type": "string"
                        }
                      }
                    },
                    "requiredOneOf": {
                      "type": "array",
                      "items": {
                        "type": "string"
                      }
                    },
                    "requiredTogether": {
                      "type": "array",
                      "items": {
                        "type": "array",
                        "items": {
                          "type": "string"
                        }
                      }
                    }
                  }
                },
                "memory_ref": {
                  "type": "object",
                  "properties": {
                    "input": {
                      "type": "boolean",
                      "description": "Command accepts memory_ref as input for resumption"
                    },
                    "output": {
                      "type": "boolean",
                      "description": "Command emits memory_ref in output"
                    }
                  }
                },
                "streams": {
                  "type": "object",
                  "properties": {
                    "stdin": {
                      "type": "object",
                      "properties": {
                        "required": {
                          "type": "boolean"
                        },
                        "format": {
                          "type": "string",
                          "minLength": 1
                        },
                        "encoding": {
                          "type": "string"
                        },
                        "framing": {
                          "type": "object",
                          "properties": {
                            "type": {
                              "type": "string"
                            },
                            "delimiter": {
                              "type": "string"
                            }
                          },
                          "required": [
                            "type"
                          ]
                        },
                        "schema": {
                          "type": "object"
                        },
                        "item_schema": {
                          "type": "object"
                        },
                        "flush": {
                          "type": "object",
                          "properties": {
                            "policy": {
                              "type": "string"
                            }
                          },
                          "required": [
                            "policy"
                          ]
                        }
                      },
                      "required": [
                        "format"
                      ]
                    },
                    "stdout": {
                      "type": "object",
                      "properties": {
                        "required": {
                          "type": "boolean"
                        },
                        "format": {
                          "type": "string",
                          "minLength": 1
                        },
                        "encoding": {
                          "type": "string"
                        },
                        "framing": {
                          "type": "object",
                          "properties": {
                            "type": {
                              "type": "string"
                            },
                            "delimiter": {
                              "type": "string"
                            }
                          },
                          "required": [
                            "type"
                          ]
                        },
                        "schema": {
                          "type": "object"
                        },
                        "item_schema": {
                          "type": "object"
                        },
                        "flush": {
                          "type": "object",
                          "properties": {
                            "policy": {
                              "type": "string"
                            }
                          },
                          "required": [
                            "policy"
                          ]
                        }
                      },
                      "required": [
                        "format"
                      ]
                    },
                    "stderr": {
                      "type": "object",
                      "properties": {
                        "required": {
                          "type": "boolean"
                        },
                        "format": {
                          "type": "string",
                          "minLength": 1
                        },
                        "encoding": {
                          "type": "string"
                        },
                        "framing": {
                          "type": "object",
                          "properties": {
                            "type": {
                              "type": "string"
                            },
                            "delimiter": {
                              "type": "string"
                            }
                          },
                          "required": [
                            "type"
                          ]
                        },
                        "schema": {
                          "type": "object"
                        },
                        "item_schema": {
                          "type": "object"
                        },
                        "flush": {
                          "type": "object",
                          "properties": {
                            "policy": {
                              "type": "string"
                            }
                          },
                          "required": [
                            "policy"
                          ]
                        }
                      },
                      "required": [
                        "format"
                      ]
                    }
                  }
                },
                "signals": {
                  "type": "object",
                  "additionalProperties": {
                    "type": "object",
                    "properties": {
                      "description": {
                        "type": "string"
                      }
                    },
                    "required": [
                      "description"
                    ]
                  }
                },
                "exits": {
                  "type": "object",
                  "propertyNames": {
                    "pattern": "^\\d{1,3}$"
                  },
                  "additionalProperties": {
                    "type": "object",
                    "properties": {
                      "description": {
                        "type": "string",
                        "minLength": 1
                      },
                      "stdout": {
                        "type": "object",
                        "properties": {
                          "required": {
                            "type": "boolean"
                          },
                          "format": {
                            "type": "string",
                            "minLength": 1
                          },
                          "schema": {
                            "type": "object"
                          },
                          "examples": {
                            "type": "object",
                            "additionalProperties": {
                              "type": "object",
                              "properties": {
                                "value": {}
                              },
                              "required": [
                                "value"
                              ]
                            }
                          }
                        },
                        "required": [
                          "format"
                        ]
                      },
                      "stderr": {
                        "type": "object",
                        "properties": {
                          "required": {
                            "type": "boolean"
                          },
                          "format": {
                            "type": "string",
                            "minLength": 1
                          },
                          "schema": {
                            "type": "object"
                          },
                          "examples": {
                            "type": "object",
                            "additionalProperties": {
                              "type": "object",
                              "properties": {
                                "value": {}
                              },
                              "required": [
                                "value"
                              ]
                            }
                          }
                        },
                        "required": [
                          "format"
                        ]
                      },
                      "files": {
                        "type": "array",
                        "items": {
                          "type": "object",
                          "properties": {
                            "path": {
                              "type": "string",
                              "minLength": 1
                            },
                            "required": {
                              "type": "boolean"
                            },
                            "media_type": {
                              "type": "string"
                            },
                            "encoding": {
                              "type": "string"
                            },
                            "schema": {
                              "type": "object"
                            },
                            "description": {
                              "type": "string"
                            }
                          },
                          "required": [
                            "path"
                          ]
                        }
                      }
                    },
                    "required": [
                      "description"
                    ]
                  }
                },
                "examples": {
                  "type": "array",
                  "items": {
                    "type": "object",
                    "properties": {
                      "name": {
                        "type": "string"
                      },
                      "description": {
                        "type": "string"
                      },
                      "command": {
                        "type": "string"
                      },
                      "args": {
                        "type": "object"
                      },
                      "options": {
                        "type": "object"
                      },
                      "expected_exit_code": {
                        "type": "integer",
                        "minimum": -9007199254740991,
                        "maximum": 9007199254740991
                      }
                    }
                  }
                },
                "deprecated": {
                  "type": "object",
                  "properties": {
                    "since": {
                      "type": "string"
                    },
                    "message": {
                      "type": "string"
                    },
                    "alternative": {
                      "type": "string"
                    }
                  }
                }
              },
              "required": [
                "summary",
                "exits"
              ]
            }
          },
          "groups": {
            "type": "object",
            "additionalProperties": {
              "type": "object",
              "properties": {
                "summary": {
                  "type": "string"
                },
                "description": {
                  "type": "string"
                }
              }
            }
          },
          "global_options": {
            "type": "array",
            "items": {
              "type": "object",
              "properties": {
                "name": {
                  "type": "string",
                  "minLength": 1
                },
                "aliases": {
                  "type": "array",
                  "items": {
                    "type": "string"
                  }
                },
                "required": {
                  "type": "boolean"
                },
                "value_name": {
                  "type": "string"
                },
                "description": {
                  "type": "string"
                },
                "schema": {
                  "type": "object"
                },
                "file": {
                  "type": "object",
                  "properties": {
                    "mode": {
                      "type": "string",
                      "enum": [
                        "read",
                        "write",
                        "append",
                        "readWrite"
                      ]
                    },
                    "exists": {
                      "type": "boolean"
                    },
                    "media_type": {
                      "type": "string"
                    },
                    "encoding": {
                      "type": "string"
                    },
                    "schema": {
                      "type": "object"
                    },
                    "csv": {
                      "type": "object",
                      "properties": {
                        "delimiter": {
                          "type": "string"
                        },
                        "quote_char": {
                          "type": "string"
                        },
                        "header_rows": {
                          "type": "integer",
                          "minimum": -9007199254740991,
                          "maximum": 9007199254740991
                        },
                        "footer_rows": {
                          "type": "integer",
                          "minimum": -9007199254740991,
                          "maximum": 9007199254740991
                        }
                      }
                    }
                  },
                  "required": [
                    "mode"
                  ]
                },
                "effects": {
                  "type": "object",
                  "properties": {
                    "risk_level": {
                      "type": "string",
                      "enum": [
                        "low",
                        "medium",
                        "high",
                        "critical"
                      ]
                    },
                    "reads": {
                      "anyOf": [
                        {
                          "type": "array",
                          "items": {
                            "type": "string"
                          }
                        },
                        {
                          "type": "array",
                          "items": {
                            "type": "object",
                            "properties": {
                              "target": {
                                "type": "string",
                                "minLength": 1
                              },
                              "description": {
                                "type": "string"
                              }
                            },
                            "required": [
                              "target"
                            ]
                          }
                        }
                      ]
                    },
                    "writes": {
                      "anyOf": [
                        {
                          "type": "array",
                          "items": {
                            "type": "string"
                          }
                        },
                        {
                          "type": "array",
                          "items": {
                            "type": "object",
                            "properties": {
                              "target": {
                                "type": "string",
                                "minLength": 1
                              },
                              "description": {
                                "type": "string"
                              },
                              "overwrite": {
                                "type": "boolean"
                              },
                              "destructive": {
                                "type": "boolean"
                              },
                              "idempotent": {
                                "type": "boolean"
                              },
                              "idempotency_key": {
                                "type": "string"
                              },
                              "idempotent_note": {
                                "type": "string"
                              }
                            },
                            "required": [
                              "target"
                            ]
                          }
                        }
                      ]
                    },
                    "network": {
                      "anyOf": [
                        {
                          "type": "boolean"
                        },
                        {
                          "type": "object",
                          "properties": {
                            "description": {
                              "type": "string"
                            },
                            "domains": {
                              "type": "array",
                              "items": {
                                "type": "string"
                              }
                            },
                            "requires_secrets": {
                              "type": "array",
                              "items": {
                                "type": "string"
                              }
                            },
                            "idempotent": {
                              "type": "boolean"
                            },
                            "idempotency_key": {
                              "type": "string"
                            },
                            "idempotent_note": {
                              "type": "string"
                            }
                          }
                        }
                      ]
                    },
                    "execution_mode": {
                      "type": "string",
                      "enum": [
                        "normal",
                        "long-running",
                        "watch",
                        "interactive",
                        "background"
                      ]
                    },
                    "requires_confirmation": {
                      "type": "boolean"
                    },
                    "description": {
                      "type": "string"
                    },
                    "overwrites": {
                      "type": "boolean"
                    }
                  }
                },
                "repeatable": {
                  "type": "boolean"
                },
                "deprecated": {
                  "type": "object",
                  "properties": {
                    "since": {
                      "type": "string"
                    },
                    "message": {
                      "type": "string"
                    },
                    "alternative": {
                      "type": "string"
                    }
                  }
                }
              },
              "required": [
                "name"
              ]
            }
          },
          "env": {
            "type": "object",
            "additionalProperties": {
              "type": "object",
              "properties": {
                "description": {
                  "type": "string"
                },
                "schema": {
                  "type": "object"
                },
                "required": {
                  "type": "boolean"
                },
                "sensitive": {
                  "type": "boolean"
                }
              }
            }
          }
        },
        "required": [
          "commands"
        ]
      },
      "minProperties": 1
    },
    "components": {
      "type": "object",
      "properties": {
        "schemas": {
          "type": "object",
          "additionalProperties": {
            "type": "object"
          }
        },
        "examples": {
          "type": "object"
        },
        "exits": {
          "type": "object",
          "additionalProperties": {
            "type": "object",
            "properties": {
              "description": {
                "type": "string",
                "minLength": 1
              },
              "stdout": {
                "type": "object",
                "properties": {
                  "required": {
                    "type": "boolean"
                  },
                  "format": {
                    "type": "string",
                    "minLength": 1
                  },
                  "schema": {
                    "type": "object"
                  },
                  "examples": {
                    "type": "object",
                    "additionalProperties": {
                      "type": "object",
                      "properties": {
                        "value": {}
                      },
                      "required": [
                        "value"
                      ]
                    }
                  }
                },
                "required": [
                  "format"
                ]
              },
              "stderr": {
                "type": "object",
                "properties": {
                  "required": {
                    "type": "boolean"
                  },
                  "format": {
                    "type": "string",
                    "minLength": 1
                  },
                  "schema": {
                    "type": "object"
                  },
                  "examples": {
                    "type": "object",
                    "additionalProperties": {
                      "type": "object",
                      "properties": {
                        "value": {}
                      },
                      "required": [
                        "value"
                      ]
                    }
                  }
                },
                "required": [
                  "format"
                ]
              },
              "files": {
                "type": "array",
                "items": {
                  "type": "object",
                  "properties": {
                    "path": {
                      "type": "string",
                      "minLength": 1
                    },
                    "required": {
                      "type": "boolean"
                    },
                    "media_type": {
                      "type": "string"
                    },
                    "encoding": {
                      "type": "string"
                    },
                    "schema": {
                      "type": "object"
                    },
                    "description": {
                      "type": "string"
                    }
                  },
                  "required": [
                    "path"
                  ]
                }
              }
            },
            "required": [
              "description"
            ]
          }
        },
        "stream_items": {
          "type": "object"
        },
        "file_schemas": {
          "type": "object"
        }
      }
    }
  },
  "required": [
    "cli_contracts",
    "info",
    "command_sets"
  ]
}
```

</details>

### Command

Type: `object`

| Property | Type | Required | Description |
|---|---|---|---|
| `path` | `string[]` | No |  |
| `summary` | `string` | Yes |  |
| `description` | `string` | No |  |
| `usage` | `string[]` | No |  |
| `arguments` | `object[]` | No |  |
| `arguments[].name` | `string` | Yes |  |
| `arguments[].index` | `integer (min: 0, max: 9007199254740991)` | No |  |
| `arguments[].required` | `boolean` | No |  |
| `arguments[].description` | `string` | No |  |
| `arguments[].schema` | `object` | No |  |
| `arguments[].file` | `object` | No |  |
| `arguments[].file.mode` | `"read" \| "write" \| "append" \| "readWrite"` | Yes |  |
| `arguments[].file.exists` | `boolean` | No |  |
| `arguments[].file.media_type` | `string` | No |  |
| `arguments[].file.encoding` | `string` | No |  |
| `arguments[].file.schema` | `object` | No |  |
| `arguments[].file.csv` | `object` | No |  |
| `arguments[].file.csv.delimiter` | `string` | No |  |
| `arguments[].file.csv.quote_char` | `string` | No |  |
| `arguments[].file.csv.header_rows` | `integer (min: -9007199254740991, max: 9007199254740991)` | No |  |
| `arguments[].file.csv.footer_rows` | `integer (min: -9007199254740991, max: 9007199254740991)` | No |  |
| `arguments[].variadic` | `boolean` | No |  |
| `options` | `object[]` | No |  |
| `options[].name` | `string` | Yes |  |
| `options[].aliases` | `string[]` | No |  |
| `options[].required` | `boolean` | No |  |
| `options[].value_name` | `string` | No |  |
| `options[].description` | `string` | No |  |
| `options[].schema` | `object` | No |  |
| `options[].file` | `object` | No |  |
| `options[].file.mode` | `"read" \| "write" \| "append" \| "readWrite"` | Yes |  |
| `options[].file.exists` | `boolean` | No |  |
| `options[].file.media_type` | `string` | No |  |
| `options[].file.encoding` | `string` | No |  |
| `options[].file.schema` | `object` | No |  |
| `options[].file.csv` | `object` | No |  |
| `options[].file.csv.delimiter` | `string` | No |  |
| `options[].file.csv.quote_char` | `string` | No |  |
| `options[].file.csv.header_rows` | `integer (min: -9007199254740991, max: 9007199254740991)` | No |  |
| `options[].file.csv.footer_rows` | `integer (min: -9007199254740991, max: 9007199254740991)` | No |  |
| `options[].effects` | `object` | No |  |
| `options[].effects.risk_level` | `"low" \| "medium" \| "high" \| "critical"` | No |  |
| `options[].effects.reads` | `any` | No |  |
| `options[].effects.writes` | `any` | No |  |
| `options[].effects.network` | `any` | No |  |
| `options[].effects.execution_mode` | `"normal" \| "long-running" \| "watch" \| "interactive" \| "background"` | No |  |
| `options[].effects.requires_confirmation` | `boolean` | No |  |
| `options[].effects.description` | `string` | No |  |
| `options[].effects.overwrites` | `boolean` | No |  |
| `options[].repeatable` | `boolean` | No |  |
| `options[].deprecated` | `object` | No |  |
| `options[].deprecated.since` | `string` | No |  |
| `options[].deprecated.message` | `string` | No |  |
| `options[].deprecated.alternative` | `string` | No |  |
| `effects` | `object` | No |  |
| `effects.risk_level` | `"low" \| "medium" \| "high" \| "critical"` | No |  |
| `effects.reads` | `any` | No |  |
| `effects.writes` | `any` | No |  |
| `effects.network` | `any` | No |  |
| `effects.execution_mode` | `"normal" \| "long-running" \| "watch" \| "interactive" \| "background"` | No |  |
| `effects.requires_confirmation` | `boolean` | No |  |
| `effects.description` | `string` | No |  |
| `effects.overwrites` | `boolean` | No |  |
| `constraints` | `object` | No |  |
| `constraints.mutuallyExclusive` | `string[][]` | No |  |
| `constraints.requiredOneOf` | `string[]` | No |  |
| `constraints.requiredTogether` | `string[][]` | No |  |
| `memory_ref` | `object` | No |  |
| `memory_ref.input` | `boolean` | No | Command accepts memory_ref as input for resumption |
| `memory_ref.output` | `boolean` | No | Command emits memory_ref in output |
| `streams` | `object` | No |  |
| `streams.stdin` | `object` | No |  |
| `streams.stdin.required` | `boolean` | No |  |
| `streams.stdin.format` | `string` | Yes |  |
| `streams.stdin.encoding` | `string` | No |  |
| `streams.stdin.framing` | `object` | No |  |
| `streams.stdin.framing.type` | `string` | Yes |  |
| `streams.stdin.framing.delimiter` | `string` | No |  |
| `streams.stdin.schema` | `object` | No |  |
| `streams.stdin.item_schema` | `object` | No |  |
| `streams.stdin.flush` | `object` | No |  |
| `streams.stdin.flush.policy` | `string` | Yes |  |
| `streams.stdout` | `object` | No |  |
| `streams.stdout.required` | `boolean` | No |  |
| `streams.stdout.format` | `string` | Yes |  |
| `streams.stdout.encoding` | `string` | No |  |
| `streams.stdout.framing` | `object` | No |  |
| `streams.stdout.framing.type` | `string` | Yes |  |
| `streams.stdout.framing.delimiter` | `string` | No |  |
| `streams.stdout.schema` | `object` | No |  |
| `streams.stdout.item_schema` | `object` | No |  |
| `streams.stdout.flush` | `object` | No |  |
| `streams.stdout.flush.policy` | `string` | Yes |  |
| `streams.stderr` | `object` | No |  |
| `streams.stderr.required` | `boolean` | No |  |
| `streams.stderr.format` | `string` | Yes |  |
| `streams.stderr.encoding` | `string` | No |  |
| `streams.stderr.framing` | `object` | No |  |
| `streams.stderr.framing.type` | `string` | Yes |  |
| `streams.stderr.framing.delimiter` | `string` | No |  |
| `streams.stderr.schema` | `object` | No |  |
| `streams.stderr.item_schema` | `object` | No |  |
| `streams.stderr.flush` | `object` | No |  |
| `streams.stderr.flush.policy` | `string` | Yes |  |
| `signals` | `Record<string, any>` | No |  |
| `exits` | `Record<string, any>` | Yes |  |
| `examples` | `object[]` | No |  |
| `examples[].name` | `string` | No |  |
| `examples[].description` | `string` | No |  |
| `examples[].command` | `string` | No |  |
| `examples[].args` | `object` | No |  |
| `examples[].options` | `object` | No |  |
| `examples[].expected_exit_code` | `integer (min: -9007199254740991, max: 9007199254740991)` | No |  |
| `deprecated` | `object` | No |  |
| `deprecated.since` | `string` | No |  |
| `deprecated.message` | `string` | No |  |
| `deprecated.alternative` | `string` | No |  |

<details>
<summary>JSON Schema</summary>

```json
{
  "type": "object",
  "properties": {
    "path": {
      "type": "array",
      "items": {
        "type": "string"
      }
    },
    "summary": {
      "type": "string",
      "minLength": 1
    },
    "description": {
      "type": "string"
    },
    "usage": {
      "type": "array",
      "items": {
        "type": "string"
      }
    },
    "arguments": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "name": {
            "type": "string",
            "minLength": 1
          },
          "index": {
            "type": "integer",
            "minimum": 0,
            "maximum": 9007199254740991
          },
          "required": {
            "type": "boolean"
          },
          "description": {
            "type": "string"
          },
          "schema": {
            "type": "object"
          },
          "file": {
            "type": "object",
            "properties": {
              "mode": {
                "type": "string",
                "enum": [
                  "read",
                  "write",
                  "append",
                  "readWrite"
                ]
              },
              "exists": {
                "type": "boolean"
              },
              "media_type": {
                "type": "string"
              },
              "encoding": {
                "type": "string"
              },
              "schema": {
                "type": "object"
              },
              "csv": {
                "type": "object",
                "properties": {
                  "delimiter": {
                    "type": "string"
                  },
                  "quote_char": {
                    "type": "string"
                  },
                  "header_rows": {
                    "type": "integer",
                    "minimum": -9007199254740991,
                    "maximum": 9007199254740991
                  },
                  "footer_rows": {
                    "type": "integer",
                    "minimum": -9007199254740991,
                    "maximum": 9007199254740991
                  }
                }
              }
            },
            "required": [
              "mode"
            ]
          },
          "variadic": {
            "type": "boolean"
          }
        },
        "required": [
          "name"
        ]
      }
    },
    "options": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "name": {
            "type": "string",
            "minLength": 1
          },
          "aliases": {
            "type": "array",
            "items": {
              "type": "string"
            }
          },
          "required": {
            "type": "boolean"
          },
          "value_name": {
            "type": "string"
          },
          "description": {
            "type": "string"
          },
          "schema": {
            "type": "object"
          },
          "file": {
            "type": "object",
            "properties": {
              "mode": {
                "type": "string",
                "enum": [
                  "read",
                  "write",
                  "append",
                  "readWrite"
                ]
              },
              "exists": {
                "type": "boolean"
              },
              "media_type": {
                "type": "string"
              },
              "encoding": {
                "type": "string"
              },
              "schema": {
                "type": "object"
              },
              "csv": {
                "type": "object",
                "properties": {
                  "delimiter": {
                    "type": "string"
                  },
                  "quote_char": {
                    "type": "string"
                  },
                  "header_rows": {
                    "type": "integer",
                    "minimum": -9007199254740991,
                    "maximum": 9007199254740991
                  },
                  "footer_rows": {
                    "type": "integer",
                    "minimum": -9007199254740991,
                    "maximum": 9007199254740991
                  }
                }
              }
            },
            "required": [
              "mode"
            ]
          },
          "effects": {
            "type": "object",
            "properties": {
              "risk_level": {
                "type": "string",
                "enum": [
                  "low",
                  "medium",
                  "high",
                  "critical"
                ]
              },
              "reads": {
                "anyOf": [
                  {
                    "type": "array",
                    "items": {
                      "type": "string"
                    }
                  },
                  {
                    "type": "array",
                    "items": {
                      "type": "object",
                      "properties": {
                        "target": {
                          "type": "string",
                          "minLength": 1
                        },
                        "description": {
                          "type": "string"
                        }
                      },
                      "required": [
                        "target"
                      ]
                    }
                  }
                ]
              },
              "writes": {
                "anyOf": [
                  {
                    "type": "array",
                    "items": {
                      "type": "string"
                    }
                  },
                  {
                    "type": "array",
                    "items": {
                      "type": "object",
                      "properties": {
                        "target": {
                          "type": "string",
                          "minLength": 1
                        },
                        "description": {
                          "type": "string"
                        },
                        "overwrite": {
                          "type": "boolean"
                        },
                        "destructive": {
                          "type": "boolean"
                        },
                        "idempotent": {
                          "type": "boolean"
                        },
                        "idempotency_key": {
                          "type": "string"
                        },
                        "idempotent_note": {
                          "type": "string"
                        }
                      },
                      "required": [
                        "target"
                      ]
                    }
                  }
                ]
              },
              "network": {
                "anyOf": [
                  {
                    "type": "boolean"
                  },
                  {
                    "type": "object",
                    "properties": {
                      "description": {
                        "type": "string"
                      },
                      "domains": {
                        "type": "array",
                        "items": {
                          "type": "string"
                        }
                      },
                      "requires_secrets": {
                        "type": "array",
                        "items": {
                          "type": "string"
                        }
                      },
                      "idempotent": {
                        "type": "boolean"
                      },
                      "idempotency_key": {
                        "type": "string"
                      },
                      "idempotent_note": {
                        "type": "string"
                      }
                    }
                  }
                ]
              },
              "execution_mode": {
                "type": "string",
                "enum": [
                  "normal",
                  "long-running",
                  "watch",
                  "interactive",
                  "background"
                ]
              },
              "requires_confirmation": {
                "type": "boolean"
              },
              "description": {
                "type": "string"
              },
              "overwrites": {
                "type": "boolean"
              }
            }
          },
          "repeatable": {
            "type": "boolean"
          },
          "deprecated": {
            "type": "object",
            "properties": {
              "since": {
                "type": "string"
              },
              "message": {
                "type": "string"
              },
              "alternative": {
                "type": "string"
              }
            }
          }
        },
        "required": [
          "name"
        ]
      }
    },
    "effects": {
      "type": "object",
      "properties": {
        "risk_level": {
          "type": "string",
          "enum": [
            "low",
            "medium",
            "high",
            "critical"
          ]
        },
        "reads": {
          "anyOf": [
            {
              "type": "array",
              "items": {
                "type": "string"
              }
            },
            {
              "type": "array",
              "items": {
                "type": "object",
                "properties": {
                  "target": {
                    "type": "string",
                    "minLength": 1
                  },
                  "description": {
                    "type": "string"
                  }
                },
                "required": [
                  "target"
                ]
              }
            }
          ]
        },
        "writes": {
          "anyOf": [
            {
              "type": "array",
              "items": {
                "type": "string"
              }
            },
            {
              "type": "array",
              "items": {
                "type": "object",
                "properties": {
                  "target": {
                    "type": "string",
                    "minLength": 1
                  },
                  "description": {
                    "type": "string"
                  },
                  "overwrite": {
                    "type": "boolean"
                  },
                  "destructive": {
                    "type": "boolean"
                  },
                  "idempotent": {
                    "type": "boolean"
                  },
                  "idempotency_key": {
                    "type": "string"
                  },
                  "idempotent_note": {
                    "type": "string"
                  }
                },
                "required": [
                  "target"
                ]
              }
            }
          ]
        },
        "network": {
          "anyOf": [
            {
              "type": "boolean"
            },
            {
              "type": "object",
              "properties": {
                "description": {
                  "type": "string"
                },
                "domains": {
                  "type": "array",
                  "items": {
                    "type": "string"
                  }
                },
                "requires_secrets": {
                  "type": "array",
                  "items": {
                    "type": "string"
                  }
                },
                "idempotent": {
                  "type": "boolean"
                },
                "idempotency_key": {
                  "type": "string"
                },
                "idempotent_note": {
                  "type": "string"
                }
              }
            }
          ]
        },
        "execution_mode": {
          "type": "string",
          "enum": [
            "normal",
            "long-running",
            "watch",
            "interactive",
            "background"
          ]
        },
        "requires_confirmation": {
          "type": "boolean"
        },
        "description": {
          "type": "string"
        },
        "overwrites": {
          "type": "boolean"
        }
      }
    },
    "constraints": {
      "type": "object",
      "properties": {
        "mutuallyExclusive": {
          "type": "array",
          "items": {
            "type": "array",
            "items": {
              "type": "string"
            }
          }
        },
        "requiredOneOf": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "requiredTogether": {
          "type": "array",
          "items": {
            "type": "array",
            "items": {
              "type": "string"
            }
          }
        }
      }
    },
    "memory_ref": {
      "type": "object",
      "properties": {
        "input": {
          "type": "boolean",
          "description": "Command accepts memory_ref as input for resumption"
        },
        "output": {
          "type": "boolean",
          "description": "Command emits memory_ref in output"
        }
      }
    },
    "streams": {
      "type": "object",
      "properties": {
        "stdin": {
          "type": "object",
          "properties": {
            "required": {
              "type": "boolean"
            },
            "format": {
              "type": "string",
              "minLength": 1
            },
            "encoding": {
              "type": "string"
            },
            "framing": {
              "type": "object",
              "properties": {
                "type": {
                  "type": "string"
                },
                "delimiter": {
                  "type": "string"
                }
              },
              "required": [
                "type"
              ]
            },
            "schema": {
              "type": "object"
            },
            "item_schema": {
              "type": "object"
            },
            "flush": {
              "type": "object",
              "properties": {
                "policy": {
                  "type": "string"
                }
              },
              "required": [
                "policy"
              ]
            }
          },
          "required": [
            "format"
          ]
        },
        "stdout": {
          "type": "object",
          "properties": {
            "required": {
              "type": "boolean"
            },
            "format": {
              "type": "string",
              "minLength": 1
            },
            "encoding": {
              "type": "string"
            },
            "framing": {
              "type": "object",
              "properties": {
                "type": {
                  "type": "string"
                },
                "delimiter": {
                  "type": "string"
                }
              },
              "required": [
                "type"
              ]
            },
            "schema": {
              "type": "object"
            },
            "item_schema": {
              "type": "object"
            },
            "flush": {
              "type": "object",
              "properties": {
                "policy": {
                  "type": "string"
                }
              },
              "required": [
                "policy"
              ]
            }
          },
          "required": [
            "format"
          ]
        },
        "stderr": {
          "type": "object",
          "properties": {
            "required": {
              "type": "boolean"
            },
            "format": {
              "type": "string",
              "minLength": 1
            },
            "encoding": {
              "type": "string"
            },
            "framing": {
              "type": "object",
              "properties": {
                "type": {
                  "type": "string"
                },
                "delimiter": {
                  "type": "string"
                }
              },
              "required": [
                "type"
              ]
            },
            "schema": {
              "type": "object"
            },
            "item_schema": {
              "type": "object"
            },
            "flush": {
              "type": "object",
              "properties": {
                "policy": {
                  "type": "string"
                }
              },
              "required": [
                "policy"
              ]
            }
          },
          "required": [
            "format"
          ]
        }
      }
    },
    "signals": {
      "type": "object",
      "additionalProperties": {
        "type": "object",
        "properties": {
          "description": {
            "type": "string"
          }
        },
        "required": [
          "description"
        ]
      }
    },
    "exits": {
      "type": "object",
      "propertyNames": {
        "pattern": "^\\d{1,3}$"
      },
      "additionalProperties": {
        "type": "object",
        "properties": {
          "description": {
            "type": "string",
            "minLength": 1
          },
          "stdout": {
            "type": "object",
            "properties": {
              "required": {
                "type": "boolean"
              },
              "format": {
                "type": "string",
                "minLength": 1
              },
              "schema": {
                "type": "object"
              },
              "examples": {
                "type": "object",
                "additionalProperties": {
                  "type": "object",
                  "properties": {
                    "value": {}
                  },
                  "required": [
                    "value"
                  ]
                }
              }
            },
            "required": [
              "format"
            ]
          },
          "stderr": {
            "type": "object",
            "properties": {
              "required": {
                "type": "boolean"
              },
              "format": {
                "type": "string",
                "minLength": 1
              },
              "schema": {
                "type": "object"
              },
              "examples": {
                "type": "object",
                "additionalProperties": {
                  "type": "object",
                  "properties": {
                    "value": {}
                  },
                  "required": [
                    "value"
                  ]
                }
              }
            },
            "required": [
              "format"
            ]
          },
          "files": {
            "type": "array",
            "items": {
              "type": "object",
              "properties": {
                "path": {
                  "type": "string",
                  "minLength": 1
                },
                "required": {
                  "type": "boolean"
                },
                "media_type": {
                  "type": "string"
                },
                "encoding": {
                  "type": "string"
                },
                "schema": {
                  "type": "object"
                },
                "description": {
                  "type": "string"
                }
              },
              "required": [
                "path"
              ]
            }
          }
        },
        "required": [
          "description"
        ]
      }
    },
    "examples": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "name": {
            "type": "string"
          },
          "description": {
            "type": "string"
          },
          "command": {
            "type": "string"
          },
          "args": {
            "type": "object"
          },
          "options": {
            "type": "object"
          },
          "expected_exit_code": {
            "type": "integer",
            "minimum": -9007199254740991,
            "maximum": 9007199254740991
          }
        }
      }
    },
    "deprecated": {
      "type": "object",
      "properties": {
        "since": {
          "type": "string"
        },
        "message": {
          "type": "string"
        },
        "alternative": {
          "type": "string"
        }
      }
    }
  },
  "required": [
    "summary",
    "exits"
  ]
}
```

</details>

### CommandSet

Type: `object`

| Property | Type | Required | Description |
|---|---|---|---|
| `executable` | `string` | No |  |
| `summary` | `string` | No |  |
| `description` | `string` | No |  |
| `commands` | `Record<string, any>` | Yes |  |
| `groups` | `Record<string, any>` | No |  |
| `global_options` | `object[]` | No |  |
| `global_options[].name` | `string` | Yes |  |
| `global_options[].aliases` | `string[]` | No |  |
| `global_options[].required` | `boolean` | No |  |
| `global_options[].value_name` | `string` | No |  |
| `global_options[].description` | `string` | No |  |
| `global_options[].schema` | `object` | No |  |
| `global_options[].file` | `object` | No |  |
| `global_options[].file.mode` | `"read" \| "write" \| "append" \| "readWrite"` | Yes |  |
| `global_options[].file.exists` | `boolean` | No |  |
| `global_options[].file.media_type` | `string` | No |  |
| `global_options[].file.encoding` | `string` | No |  |
| `global_options[].file.schema` | `object` | No |  |
| `global_options[].file.csv` | `object` | No |  |
| `global_options[].file.csv.delimiter` | `string` | No |  |
| `global_options[].file.csv.quote_char` | `string` | No |  |
| `global_options[].file.csv.header_rows` | `integer (min: -9007199254740991, max: 9007199254740991)` | No |  |
| `global_options[].file.csv.footer_rows` | `integer (min: -9007199254740991, max: 9007199254740991)` | No |  |
| `global_options[].effects` | `object` | No |  |
| `global_options[].effects.risk_level` | `"low" \| "medium" \| "high" \| "critical"` | No |  |
| `global_options[].effects.reads` | `any` | No |  |
| `global_options[].effects.writes` | `any` | No |  |
| `global_options[].effects.network` | `any` | No |  |
| `global_options[].effects.execution_mode` | `"normal" \| "long-running" \| "watch" \| "interactive" \| "background"` | No |  |
| `global_options[].effects.requires_confirmation` | `boolean` | No |  |
| `global_options[].effects.description` | `string` | No |  |
| `global_options[].effects.overwrites` | `boolean` | No |  |
| `global_options[].repeatable` | `boolean` | No |  |
| `global_options[].deprecated` | `object` | No |  |
| `global_options[].deprecated.since` | `string` | No |  |
| `global_options[].deprecated.message` | `string` | No |  |
| `global_options[].deprecated.alternative` | `string` | No |  |
| `env` | `Record<string, any>` | No |  |

<details>
<summary>JSON Schema</summary>

```json
{
  "type": "object",
  "properties": {
    "executable": {
      "type": "string"
    },
    "summary": {
      "type": "string"
    },
    "description": {
      "type": "string"
    },
    "commands": {
      "type": "object",
      "additionalProperties": {
        "type": "object",
        "properties": {
          "path": {
            "type": "array",
            "items": {
              "type": "string"
            }
          },
          "summary": {
            "type": "string",
            "minLength": 1
          },
          "description": {
            "type": "string"
          },
          "usage": {
            "type": "array",
            "items": {
              "type": "string"
            }
          },
          "arguments": {
            "type": "array",
            "items": {
              "type": "object",
              "properties": {
                "name": {
                  "type": "string",
                  "minLength": 1
                },
                "index": {
                  "type": "integer",
                  "minimum": 0,
                  "maximum": 9007199254740991
                },
                "required": {
                  "type": "boolean"
                },
                "description": {
                  "type": "string"
                },
                "schema": {
                  "type": "object"
                },
                "file": {
                  "type": "object",
                  "properties": {
                    "mode": {
                      "type": "string",
                      "enum": [
                        "read",
                        "write",
                        "append",
                        "readWrite"
                      ]
                    },
                    "exists": {
                      "type": "boolean"
                    },
                    "media_type": {
                      "type": "string"
                    },
                    "encoding": {
                      "type": "string"
                    },
                    "schema": {
                      "type": "object"
                    },
                    "csv": {
                      "type": "object",
                      "properties": {
                        "delimiter": {
                          "type": "string"
                        },
                        "quote_char": {
                          "type": "string"
                        },
                        "header_rows": {
                          "type": "integer",
                          "minimum": -9007199254740991,
                          "maximum": 9007199254740991
                        },
                        "footer_rows": {
                          "type": "integer",
                          "minimum": -9007199254740991,
                          "maximum": 9007199254740991
                        }
                      }
                    }
                  },
                  "required": [
                    "mode"
                  ]
                },
                "variadic": {
                  "type": "boolean"
                }
              },
              "required": [
                "name"
              ]
            }
          },
          "options": {
            "type": "array",
            "items": {
              "type": "object",
              "properties": {
                "name": {
                  "type": "string",
                  "minLength": 1
                },
                "aliases": {
                  "type": "array",
                  "items": {
                    "type": "string"
                  }
                },
                "required": {
                  "type": "boolean"
                },
                "value_name": {
                  "type": "string"
                },
                "description": {
                  "type": "string"
                },
                "schema": {
                  "type": "object"
                },
                "file": {
                  "type": "object",
                  "properties": {
                    "mode": {
                      "type": "string",
                      "enum": [
                        "read",
                        "write",
                        "append",
                        "readWrite"
                      ]
                    },
                    "exists": {
                      "type": "boolean"
                    },
                    "media_type": {
                      "type": "string"
                    },
                    "encoding": {
                      "type": "string"
                    },
                    "schema": {
                      "type": "object"
                    },
                    "csv": {
                      "type": "object",
                      "properties": {
                        "delimiter": {
                          "type": "string"
                        },
                        "quote_char": {
                          "type": "string"
                        },
                        "header_rows": {
                          "type": "integer",
                          "minimum": -9007199254740991,
                          "maximum": 9007199254740991
                        },
                        "footer_rows": {
                          "type": "integer",
                          "minimum": -9007199254740991,
                          "maximum": 9007199254740991
                        }
                      }
                    }
                  },
                  "required": [
                    "mode"
                  ]
                },
                "effects": {
                  "type": "object",
                  "properties": {
                    "risk_level": {
                      "type": "string",
                      "enum": [
                        "low",
                        "medium",
                        "high",
                        "critical"
                      ]
                    },
                    "reads": {
                      "anyOf": [
                        {
                          "type": "array",
                          "items": {
                            "type": "string"
                          }
                        },
                        {
                          "type": "array",
                          "items": {
                            "type": "object",
                            "properties": {
                              "target": {
                                "type": "string",
                                "minLength": 1
                              },
                              "description": {
                                "type": "string"
                              }
                            },
                            "required": [
                              "target"
                            ]
                          }
                        }
                      ]
                    },
                    "writes": {
                      "anyOf": [
                        {
                          "type": "array",
                          "items": {
                            "type": "string"
                          }
                        },
                        {
                          "type": "array",
                          "items": {
                            "type": "object",
                            "properties": {
                              "target": {
                                "type": "string",
                                "minLength": 1
                              },
                              "description": {
                                "type": "string"
                              },
                              "overwrite": {
                                "type": "boolean"
                              },
                              "destructive": {
                                "type": "boolean"
                              },
                              "idempotent": {
                                "type": "boolean"
                              },
                              "idempotency_key": {
                                "type": "string"
                              },
                              "idempotent_note": {
                                "type": "string"
                              }
                            },
                            "required": [
                              "target"
                            ]
                          }
                        }
                      ]
                    },
                    "network": {
                      "anyOf": [
                        {
                          "type": "boolean"
                        },
                        {
                          "type": "object",
                          "properties": {
                            "description": {
                              "type": "string"
                            },
                            "domains": {
                              "type": "array",
                              "items": {
                                "type": "string"
                              }
                            },
                            "requires_secrets": {
                              "type": "array",
                              "items": {
                                "type": "string"
                              }
                            },
                            "idempotent": {
                              "type": "boolean"
                            },
                            "idempotency_key": {
                              "type": "string"
                            },
                            "idempotent_note": {
                              "type": "string"
                            }
                          }
                        }
                      ]
                    },
                    "execution_mode": {
                      "type": "string",
                      "enum": [
                        "normal",
                        "long-running",
                        "watch",
                        "interactive",
                        "background"
                      ]
                    },
                    "requires_confirmation": {
                      "type": "boolean"
                    },
                    "description": {
                      "type": "string"
                    },
                    "overwrites": {
                      "type": "boolean"
                    }
                  }
                },
                "repeatable": {
                  "type": "boolean"
                },
                "deprecated": {
                  "type": "object",
                  "properties": {
                    "since": {
                      "type": "string"
                    },
                    "message": {
                      "type": "string"
                    },
                    "alternative": {
                      "type": "string"
                    }
                  }
                }
              },
              "required": [
                "name"
              ]
            }
          },
          "effects": {
            "type": "object",
            "properties": {
              "risk_level": {
                "type": "string",
                "enum": [
                  "low",
                  "medium",
                  "high",
                  "critical"
                ]
              },
              "reads": {
                "anyOf": [
                  {
                    "type": "array",
                    "items": {
                      "type": "string"
                    }
                  },
                  {
                    "type": "array",
                    "items": {
                      "type": "object",
                      "properties": {
                        "target": {
                          "type": "string",
                          "minLength": 1
                        },
                        "description": {
                          "type": "string"
                        }
                      },
                      "required": [
                        "target"
                      ]
                    }
                  }
                ]
              },
              "writes": {
                "anyOf": [
                  {
                    "type": "array",
                    "items": {
                      "type": "string"
                    }
                  },
                  {
                    "type": "array",
                    "items": {
                      "type": "object",
                      "properties": {
                        "target": {
                          "type": "string",
                          "minLength": 1
                        },
                        "description": {
                          "type": "string"
                        },
                        "overwrite": {
                          "type": "boolean"
                        },
                        "destructive": {
                          "type": "boolean"
                        },
                        "idempotent": {
                          "type": "boolean"
                        },
                        "idempotency_key": {
                          "type": "string"
                        },
                        "idempotent_note": {
                          "type": "string"
                        }
                      },
                      "required": [
                        "target"
                      ]
                    }
                  }
                ]
              },
              "network": {
                "anyOf": [
                  {
                    "type": "boolean"
                  },
                  {
                    "type": "object",
                    "properties": {
                      "description": {
                        "type": "string"
                      },
                      "domains": {
                        "type": "array",
                        "items": {
                          "type": "string"
                        }
                      },
                      "requires_secrets": {
                        "type": "array",
                        "items": {
                          "type": "string"
                        }
                      },
                      "idempotent": {
                        "type": "boolean"
                      },
                      "idempotency_key": {
                        "type": "string"
                      },
                      "idempotent_note": {
                        "type": "string"
                      }
                    }
                  }
                ]
              },
              "execution_mode": {
                "type": "string",
                "enum": [
                  "normal",
                  "long-running",
                  "watch",
                  "interactive",
                  "background"
                ]
              },
              "requires_confirmation": {
                "type": "boolean"
              },
              "description": {
                "type": "string"
              },
              "overwrites": {
                "type": "boolean"
              }
            }
          },
          "constraints": {
            "type": "object",
            "properties": {
              "mutuallyExclusive": {
                "type": "array",
                "items": {
                  "type": "array",
                  "items": {
                    "type": "string"
                  }
                }
              },
              "requiredOneOf": {
                "type": "array",
                "items": {
                  "type": "string"
                }
              },
              "requiredTogether": {
                "type": "array",
                "items": {
                  "type": "array",
                  "items": {
                    "type": "string"
                  }
                }
              }
            }
          },
          "memory_ref": {
            "type": "object",
            "properties": {
              "input": {
                "type": "boolean",
                "description": "Command accepts memory_ref as input for resumption"
              },
              "output": {
                "type": "boolean",
                "description": "Command emits memory_ref in output"
              }
            }
          },
          "streams": {
            "type": "object",
            "properties": {
              "stdin": {
                "type": "object",
                "properties": {
                  "required": {
                    "type": "boolean"
                  },
                  "format": {
                    "type": "string",
                    "minLength": 1
                  },
                  "encoding": {
                    "type": "string"
                  },
                  "framing": {
                    "type": "object",
                    "properties": {
                      "type": {
                        "type": "string"
                      },
                      "delimiter": {
                        "type": "string"
                      }
                    },
                    "required": [
                      "type"
                    ]
                  },
                  "schema": {
                    "type": "object"
                  },
                  "item_schema": {
                    "type": "object"
                  },
                  "flush": {
                    "type": "object",
                    "properties": {
                      "policy": {
                        "type": "string"
                      }
                    },
                    "required": [
                      "policy"
                    ]
                  }
                },
                "required": [
                  "format"
                ]
              },
              "stdout": {
                "type": "object",
                "properties": {
                  "required": {
                    "type": "boolean"
                  },
                  "format": {
                    "type": "string",
                    "minLength": 1
                  },
                  "encoding": {
                    "type": "string"
                  },
                  "framing": {
                    "type": "object",
                    "properties": {
                      "type": {
                        "type": "string"
                      },
                      "delimiter": {
                        "type": "string"
                      }
                    },
                    "required": [
                      "type"
                    ]
                  },
                  "schema": {
                    "type": "object"
                  },
                  "item_schema": {
                    "type": "object"
                  },
                  "flush": {
                    "type": "object",
                    "properties": {
                      "policy": {
                        "type": "string"
                      }
                    },
                    "required": [
                      "policy"
                    ]
                  }
                },
                "required": [
                  "format"
                ]
              },
              "stderr": {
                "type": "object",
                "properties": {
                  "required": {
                    "type": "boolean"
                  },
                  "format": {
                    "type": "string",
                    "minLength": 1
                  },
                  "encoding": {
                    "type": "string"
                  },
                  "framing": {
                    "type": "object",
                    "properties": {
                      "type": {
                        "type": "string"
                      },
                      "delimiter": {
                        "type": "string"
                      }
                    },
                    "required": [
                      "type"
                    ]
                  },
                  "schema": {
                    "type": "object"
                  },
                  "item_schema": {
                    "type": "object"
                  },
                  "flush": {
                    "type": "object",
                    "properties": {
                      "policy": {
                        "type": "string"
                      }
                    },
                    "required": [
                      "policy"
                    ]
                  }
                },
                "required": [
                  "format"
                ]
              }
            }
          },
          "signals": {
            "type": "object",
            "additionalProperties": {
              "type": "object",
              "properties": {
                "description": {
                  "type": "string"
                }
              },
              "required": [
                "description"
              ]
            }
          },
          "exits": {
            "type": "object",
            "propertyNames": {
              "pattern": "^\\d{1,3}$"
            },
            "additionalProperties": {
              "type": "object",
              "properties": {
                "description": {
                  "type": "string",
                  "minLength": 1
                },
                "stdout": {
                  "type": "object",
                  "properties": {
                    "required": {
                      "type": "boolean"
                    },
                    "format": {
                      "type": "string",
                      "minLength": 1
                    },
                    "schema": {
                      "type": "object"
                    },
                    "examples": {
                      "type": "object",
                      "additionalProperties": {
                        "type": "object",
                        "properties": {
                          "value": {}
                        },
                        "required": [
                          "value"
                        ]
                      }
                    }
                  },
                  "required": [
                    "format"
                  ]
                },
                "stderr": {
                  "type": "object",
                  "properties": {
                    "required": {
                      "type": "boolean"
                    },
                    "format": {
                      "type": "string",
                      "minLength": 1
                    },
                    "schema": {
                      "type": "object"
                    },
                    "examples": {
                      "type": "object",
                      "additionalProperties": {
                        "type": "object",
                        "properties": {
                          "value": {}
                        },
                        "required": [
                          "value"
                        ]
                      }
                    }
                  },
                  "required": [
                    "format"
                  ]
                },
                "files": {
                  "type": "array",
                  "items": {
                    "type": "object",
                    "properties": {
                      "path": {
                        "type": "string",
                        "minLength": 1
                      },
                      "required": {
                        "type": "boolean"
                      },
                      "media_type": {
                        "type": "string"
                      },
                      "encoding": {
                        "type": "string"
                      },
                      "schema": {
                        "type": "object"
                      },
                      "description": {
                        "type": "string"
                      }
                    },
                    "required": [
                      "path"
                    ]
                  }
                }
              },
              "required": [
                "description"
              ]
            }
          },
          "examples": {
            "type": "array",
            "items": {
              "type": "object",
              "properties": {
                "name": {
                  "type": "string"
                },
                "description": {
                  "type": "string"
                },
                "command": {
                  "type": "string"
                },
                "args": {
                  "type": "object"
                },
                "options": {
                  "type": "object"
                },
                "expected_exit_code": {
                  "type": "integer",
                  "minimum": -9007199254740991,
                  "maximum": 9007199254740991
                }
              }
            }
          },
          "deprecated": {
            "type": "object",
            "properties": {
              "since": {
                "type": "string"
              },
              "message": {
                "type": "string"
              },
              "alternative": {
                "type": "string"
              }
            }
          }
        },
        "required": [
          "summary",
          "exits"
        ]
      }
    },
    "groups": {
      "type": "object",
      "additionalProperties": {
        "type": "object",
        "properties": {
          "summary": {
            "type": "string"
          },
          "description": {
            "type": "string"
          }
        }
      }
    },
    "global_options": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "name": {
            "type": "string",
            "minLength": 1
          },
          "aliases": {
            "type": "array",
            "items": {
              "type": "string"
            }
          },
          "required": {
            "type": "boolean"
          },
          "value_name": {
            "type": "string"
          },
          "description": {
            "type": "string"
          },
          "schema": {
            "type": "object"
          },
          "file": {
            "type": "object",
            "properties": {
              "mode": {
                "type": "string",
                "enum": [
                  "read",
                  "write",
                  "append",
                  "readWrite"
                ]
              },
              "exists": {
                "type": "boolean"
              },
              "media_type": {
                "type": "string"
              },
              "encoding": {
                "type": "string"
              },
              "schema": {
                "type": "object"
              },
              "csv": {
                "type": "object",
                "properties": {
                  "delimiter": {
                    "type": "string"
                  },
                  "quote_char": {
                    "type": "string"
                  },
                  "header_rows": {
                    "type": "integer",
                    "minimum": -9007199254740991,
                    "maximum": 9007199254740991
                  },
                  "footer_rows": {
                    "type": "integer",
                    "minimum": -9007199254740991,
                    "maximum": 9007199254740991
                  }
                }
              }
            },
            "required": [
              "mode"
            ]
          },
          "effects": {
            "type": "object",
            "properties": {
              "risk_level": {
                "type": "string",
                "enum": [
                  "low",
                  "medium",
                  "high",
                  "critical"
                ]
              },
              "reads": {
                "anyOf": [
                  {
                    "type": "array",
                    "items": {
                      "type": "string"
                    }
                  },
                  {
                    "type": "array",
                    "items": {
                      "type": "object",
                      "properties": {
                        "target": {
                          "type": "string",
                          "minLength": 1
                        },
                        "description": {
                          "type": "string"
                        }
                      },
                      "required": [
                        "target"
                      ]
                    }
                  }
                ]
              },
              "writes": {
                "anyOf": [
                  {
                    "type": "array",
                    "items": {
                      "type": "string"
                    }
                  },
                  {
                    "type": "array",
                    "items": {
                      "type": "object",
                      "properties": {
                        "target": {
                          "type": "string",
                          "minLength": 1
                        },
                        "description": {
                          "type": "string"
                        },
                        "overwrite": {
                          "type": "boolean"
                        },
                        "destructive": {
                          "type": "boolean"
                        },
                        "idempotent": {
                          "type": "boolean"
                        },
                        "idempotency_key": {
                          "type": "string"
                        },
                        "idempotent_note": {
                          "type": "string"
                        }
                      },
                      "required": [
                        "target"
                      ]
                    }
                  }
                ]
              },
              "network": {
                "anyOf": [
                  {
                    "type": "boolean"
                  },
                  {
                    "type": "object",
                    "properties": {
                      "description": {
                        "type": "string"
                      },
                      "domains": {
                        "type": "array",
                        "items": {
                          "type": "string"
                        }
                      },
                      "requires_secrets": {
                        "type": "array",
                        "items": {
                          "type": "string"
                        }
                      },
                      "idempotent": {
                        "type": "boolean"
                      },
                      "idempotency_key": {
                        "type": "string"
                      },
                      "idempotent_note": {
                        "type": "string"
                      }
                    }
                  }
                ]
              },
              "execution_mode": {
                "type": "string",
                "enum": [
                  "normal",
                  "long-running",
                  "watch",
                  "interactive",
                  "background"
                ]
              },
              "requires_confirmation": {
                "type": "boolean"
              },
              "description": {
                "type": "string"
              },
              "overwrites": {
                "type": "boolean"
              }
            }
          },
          "repeatable": {
            "type": "boolean"
          },
          "deprecated": {
            "type": "object",
            "properties": {
              "since": {
                "type": "string"
              },
              "message": {
                "type": "string"
              },
              "alternative": {
                "type": "string"
              }
            }
          }
        },
        "required": [
          "name"
        ]
      }
    },
    "env": {
      "type": "object",
      "additionalProperties": {
        "type": "object",
        "properties": {
          "description": {
            "type": "string"
          },
          "schema": {
            "type": "object"
          },
          "required": {
            "type": "boolean"
          },
          "sensitive": {
            "type": "boolean"
          }
        }
      }
    }
  },
  "required": [
    "commands"
  ]
}
```

</details>

### Components

Type: `object`

| Property | Type | Required | Description |
|---|---|---|---|
| `schemas` | `Record<string, any>` | No |  |
| `examples` | `object` | No |  |
| `exits` | `Record<string, any>` | No |  |
| `stream_items` | `object` | No |  |
| `file_schemas` | `object` | No |  |

<details>
<summary>JSON Schema</summary>

```json
{
  "type": "object",
  "properties": {
    "schemas": {
      "type": "object",
      "additionalProperties": {
        "type": "object"
      }
    },
    "examples": {
      "type": "object"
    },
    "exits": {
      "type": "object",
      "additionalProperties": {
        "type": "object",
        "properties": {
          "description": {
            "type": "string",
            "minLength": 1
          },
          "stdout": {
            "type": "object",
            "properties": {
              "required": {
                "type": "boolean"
              },
              "format": {
                "type": "string",
                "minLength": 1
              },
              "schema": {
                "type": "object"
              },
              "examples": {
                "type": "object",
                "additionalProperties": {
                  "type": "object",
                  "properties": {
                    "value": {}
                  },
                  "required": [
                    "value"
                  ]
                }
              }
            },
            "required": [
              "format"
            ]
          },
          "stderr": {
            "type": "object",
            "properties": {
              "required": {
                "type": "boolean"
              },
              "format": {
                "type": "string",
                "minLength": 1
              },
              "schema": {
                "type": "object"
              },
              "examples": {
                "type": "object",
                "additionalProperties": {
                  "type": "object",
                  "properties": {
                    "value": {}
                  },
                  "required": [
                    "value"
                  ]
                }
              }
            },
            "required": [
              "format"
            ]
          },
          "files": {
            "type": "array",
            "items": {
              "type": "object",
              "properties": {
                "path": {
                  "type": "string",
                  "minLength": 1
                },
                "required": {
                  "type": "boolean"
                },
                "media_type": {
                  "type": "string"
                },
                "encoding": {
                  "type": "string"
                },
                "schema": {
                  "type": "object"
                },
                "description": {
                  "type": "string"
                }
              },
              "required": [
                "path"
              ]
            }
          }
        },
        "required": [
          "description"
        ]
      }
    },
    "stream_items": {
      "type": "object"
    },
    "file_schemas": {
      "type": "object"
    }
  }
}
```

</details>

### Constraints

Type: `object`

| Property | Type | Required | Description |
|---|---|---|---|
| `mutuallyExclusive` | `string[][]` | No |  |
| `requiredOneOf` | `string[]` | No |  |
| `requiredTogether` | `string[][]` | No |  |

<details>
<summary>JSON Schema</summary>

```json
{
  "type": "object",
  "properties": {
    "mutuallyExclusive": {
      "type": "array",
      "items": {
        "type": "array",
        "items": {
          "type": "string"
        }
      }
    },
    "requiredOneOf": {
      "type": "array",
      "items": {
        "type": "string"
      }
    },
    "requiredTogether": {
      "type": "array",
      "items": {
        "type": "array",
        "items": {
          "type": "string"
        }
      }
    }
  }
}
```

</details>

### CsvMetadata

Type: `object`

| Property | Type | Required | Description |
|---|---|---|---|
| `delimiter` | `string` | No |  |
| `quote_char` | `string` | No |  |
| `header_rows` | `integer (min: -9007199254740991, max: 9007199254740991)` | No |  |
| `footer_rows` | `integer (min: -9007199254740991, max: 9007199254740991)` | No |  |

<details>
<summary>JSON Schema</summary>

```json
{
  "type": "object",
  "properties": {
    "delimiter": {
      "type": "string"
    },
    "quote_char": {
      "type": "string"
    },
    "header_rows": {
      "type": "integer",
      "minimum": -9007199254740991,
      "maximum": 9007199254740991
    },
    "footer_rows": {
      "type": "integer",
      "minimum": -9007199254740991,
      "maximum": 9007199254740991
    }
  }
}
```

</details>

### DeprecationInfo

Type: `object`

| Property | Type | Required | Description |
|---|---|---|---|
| `since` | `string` | No |  |
| `message` | `string` | No |  |
| `alternative` | `string` | No |  |

<details>
<summary>JSON Schema</summary>

```json
{
  "type": "object",
  "properties": {
    "since": {
      "type": "string"
    },
    "message": {
      "type": "string"
    },
    "alternative": {
      "type": "string"
    }
  }
}
```

</details>

### EffectRead

Type: `object`

| Property | Type | Required | Description |
|---|---|---|---|
| `target` | `string` | Yes |  |
| `description` | `string` | No |  |

<details>
<summary>JSON Schema</summary>

```json
{
  "type": "object",
  "properties": {
    "target": {
      "type": "string",
      "minLength": 1
    },
    "description": {
      "type": "string"
    }
  },
  "required": [
    "target"
  ]
}
```

</details>

### EffectWrite

Type: `object`

| Property | Type | Required | Description |
|---|---|---|---|
| `target` | `string` | Yes |  |
| `description` | `string` | No |  |
| `overwrite` | `boolean` | No |  |
| `destructive` | `boolean` | No |  |
| `idempotent` | `boolean` | No |  |
| `idempotency_key` | `string` | No |  |
| `idempotent_note` | `string` | No |  |

<details>
<summary>JSON Schema</summary>

```json
{
  "type": "object",
  "properties": {
    "target": {
      "type": "string",
      "minLength": 1
    },
    "description": {
      "type": "string"
    },
    "overwrite": {
      "type": "boolean"
    },
    "destructive": {
      "type": "boolean"
    },
    "idempotent": {
      "type": "boolean"
    },
    "idempotency_key": {
      "type": "string"
    },
    "idempotent_note": {
      "type": "string"
    }
  },
  "required": [
    "target"
  ]
}
```

</details>

### Effects

Type: `object`

| Property | Type | Required | Description |
|---|---|---|---|
| `risk_level` | `"low" \| "medium" \| "high" \| "critical"` | No |  |
| `reads` | `any` | No |  |
| `writes` | `any` | No |  |
| `network` | `any` | No |  |
| `execution_mode` | `"normal" \| "long-running" \| "watch" \| "interactive" \| "background"` | No |  |
| `requires_confirmation` | `boolean` | No |  |
| `description` | `string` | No |  |
| `overwrites` | `boolean` | No |  |

<details>
<summary>JSON Schema</summary>

```json
{
  "type": "object",
  "properties": {
    "risk_level": {
      "type": "string",
      "enum": [
        "low",
        "medium",
        "high",
        "critical"
      ]
    },
    "reads": {
      "anyOf": [
        {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        {
          "type": "array",
          "items": {
            "type": "object",
            "properties": {
              "target": {
                "type": "string",
                "minLength": 1
              },
              "description": {
                "type": "string"
              }
            },
            "required": [
              "target"
            ]
          }
        }
      ]
    },
    "writes": {
      "anyOf": [
        {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        {
          "type": "array",
          "items": {
            "type": "object",
            "properties": {
              "target": {
                "type": "string",
                "minLength": 1
              },
              "description": {
                "type": "string"
              },
              "overwrite": {
                "type": "boolean"
              },
              "destructive": {
                "type": "boolean"
              },
              "idempotent": {
                "type": "boolean"
              },
              "idempotency_key": {
                "type": "string"
              },
              "idempotent_note": {
                "type": "string"
              }
            },
            "required": [
              "target"
            ]
          }
        }
      ]
    },
    "network": {
      "anyOf": [
        {
          "type": "boolean"
        },
        {
          "type": "object",
          "properties": {
            "description": {
              "type": "string"
            },
            "domains": {
              "type": "array",
              "items": {
                "type": "string"
              }
            },
            "requires_secrets": {
              "type": "array",
              "items": {
                "type": "string"
              }
            },
            "idempotent": {
              "type": "boolean"
            },
            "idempotency_key": {
              "type": "string"
            },
            "idempotent_note": {
              "type": "string"
            }
          }
        }
      ]
    },
    "execution_mode": {
      "type": "string",
      "enum": [
        "normal",
        "long-running",
        "watch",
        "interactive",
        "background"
      ]
    },
    "requires_confirmation": {
      "type": "boolean"
    },
    "description": {
      "type": "string"
    },
    "overwrites": {
      "type": "boolean"
    }
  }
}
```

</details>

### EnvVar

Type: `object`

| Property | Type | Required | Description |
|---|---|---|---|
| `description` | `string` | No |  |
| `schema` | `object` | No |  |
| `required` | `boolean` | No |  |
| `sensitive` | `boolean` | No |  |

<details>
<summary>JSON Schema</summary>

```json
{
  "type": "object",
  "properties": {
    "description": {
      "type": "string"
    },
    "schema": {
      "type": "object"
    },
    "required": {
      "type": "boolean"
    },
    "sensitive": {
      "type": "boolean"
    }
  }
}
```

</details>

### Example

Type: `object`

| Property | Type | Required | Description |
|---|---|---|---|
| `name` | `string` | No |  |
| `description` | `string` | No |  |
| `command` | `string` | No |  |
| `args` | `object` | No |  |
| `options` | `object` | No |  |
| `expected_exit_code` | `integer (min: -9007199254740991, max: 9007199254740991)` | No |  |

<details>
<summary>JSON Schema</summary>

```json
{
  "type": "object",
  "properties": {
    "name": {
      "type": "string"
    },
    "description": {
      "type": "string"
    },
    "command": {
      "type": "string"
    },
    "args": {
      "type": "object"
    },
    "options": {
      "type": "object"
    },
    "expected_exit_code": {
      "type": "integer",
      "minimum": -9007199254740991,
      "maximum": 9007199254740991
    }
  }
}
```

</details>

### ExecutionMode

Type: `string`

Values: `normal`, `long-running`, `watch`, `interactive`, `background`


### Exit

Type: `object`

| Property | Type | Required | Description |
|---|---|---|---|
| `description` | `string` | Yes |  |
| `stdout` | `object` | No |  |
| `stdout.required` | `boolean` | No |  |
| `stdout.format` | `string` | Yes |  |
| `stdout.schema` | `object` | No |  |
| `stdout.examples` | `Record<string, any>` | No |  |
| `stderr` | `object` | No |  |
| `stderr.required` | `boolean` | No |  |
| `stderr.format` | `string` | Yes |  |
| `stderr.schema` | `object` | No |  |
| `stderr.examples` | `Record<string, any>` | No |  |
| `files` | `object[]` | No |  |
| `files[].path` | `string` | Yes |  |
| `files[].required` | `boolean` | No |  |
| `files[].media_type` | `string` | No |  |
| `files[].encoding` | `string` | No |  |
| `files[].schema` | `object` | No |  |
| `files[].description` | `string` | No |  |

<details>
<summary>JSON Schema</summary>

```json
{
  "type": "object",
  "properties": {
    "description": {
      "type": "string",
      "minLength": 1
    },
    "stdout": {
      "type": "object",
      "properties": {
        "required": {
          "type": "boolean"
        },
        "format": {
          "type": "string",
          "minLength": 1
        },
        "schema": {
          "type": "object"
        },
        "examples": {
          "type": "object",
          "additionalProperties": {
            "type": "object",
            "properties": {
              "value": {}
            },
            "required": [
              "value"
            ]
          }
        }
      },
      "required": [
        "format"
      ]
    },
    "stderr": {
      "type": "object",
      "properties": {
        "required": {
          "type": "boolean"
        },
        "format": {
          "type": "string",
          "minLength": 1
        },
        "schema": {
          "type": "object"
        },
        "examples": {
          "type": "object",
          "additionalProperties": {
            "type": "object",
            "properties": {
              "value": {}
            },
            "required": [
              "value"
            ]
          }
        }
      },
      "required": [
        "format"
      ]
    },
    "files": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "path": {
            "type": "string",
            "minLength": 1
          },
          "required": {
            "type": "boolean"
          },
          "media_type": {
            "type": "string"
          },
          "encoding": {
            "type": "string"
          },
          "schema": {
            "type": "object"
          },
          "description": {
            "type": "string"
          }
        },
        "required": [
          "path"
        ]
      }
    }
  },
  "required": [
    "description"
  ]
}
```

</details>

### FileContract

Type: `object`

| Property | Type | Required | Description |
|---|---|---|---|
| `mode` | `"read" \| "write" \| "append" \| "readWrite"` | Yes |  |
| `exists` | `boolean` | No |  |
| `media_type` | `string` | No |  |
| `encoding` | `string` | No |  |
| `schema` | `object` | No |  |
| `csv` | `object` | No |  |
| `csv.delimiter` | `string` | No |  |
| `csv.quote_char` | `string` | No |  |
| `csv.header_rows` | `integer (min: -9007199254740991, max: 9007199254740991)` | No |  |
| `csv.footer_rows` | `integer (min: -9007199254740991, max: 9007199254740991)` | No |  |

<details>
<summary>JSON Schema</summary>

```json
{
  "type": "object",
  "properties": {
    "mode": {
      "type": "string",
      "enum": [
        "read",
        "write",
        "append",
        "readWrite"
      ]
    },
    "exists": {
      "type": "boolean"
    },
    "media_type": {
      "type": "string"
    },
    "encoding": {
      "type": "string"
    },
    "schema": {
      "type": "object"
    },
    "csv": {
      "type": "object",
      "properties": {
        "delimiter": {
          "type": "string"
        },
        "quote_char": {
          "type": "string"
        },
        "header_rows": {
          "type": "integer",
          "minimum": -9007199254740991,
          "maximum": 9007199254740991
        },
        "footer_rows": {
          "type": "integer",
          "minimum": -9007199254740991,
          "maximum": 9007199254740991
        }
      }
    }
  },
  "required": [
    "mode"
  ]
}
```

</details>

### Framing

Type: `object`

| Property | Type | Required | Description |
|---|---|---|---|
| `type` | `string` | Yes |  |
| `delimiter` | `string` | No |  |

<details>
<summary>JSON Schema</summary>

```json
{
  "type": "object",
  "properties": {
    "type": {
      "type": "string"
    },
    "delimiter": {
      "type": "string"
    }
  },
  "required": [
    "type"
  ]
}
```

</details>

### GeneratedFile

Type: `object`

| Property | Type | Required | Description |
|---|---|---|---|
| `path` | `string` | Yes |  |
| `required` | `boolean` | No |  |
| `media_type` | `string` | No |  |
| `encoding` | `string` | No |  |
| `schema` | `object` | No |  |
| `description` | `string` | No |  |

<details>
<summary>JSON Schema</summary>

```json
{
  "type": "object",
  "properties": {
    "path": {
      "type": "string",
      "minLength": 1
    },
    "required": {
      "type": "boolean"
    },
    "media_type": {
      "type": "string"
    },
    "encoding": {
      "type": "string"
    },
    "schema": {
      "type": "object"
    },
    "description": {
      "type": "string"
    }
  },
  "required": [
    "path"
  ]
}
```

</details>

### Group

Type: `object`

| Property | Type | Required | Description |
|---|---|---|---|
| `summary` | `string` | No |  |
| `description` | `string` | No |  |

<details>
<summary>JSON Schema</summary>

```json
{
  "type": "object",
  "properties": {
    "summary": {
      "type": "string"
    },
    "description": {
      "type": "string"
    }
  }
}
```

</details>

### HumanReview

Type: `object`

| Property | Type | Required | Description |
|---|---|---|---|
| `required` | `boolean` | Yes |  |
| `reason` | `string` | No |  |

<details>
<summary>JSON Schema</summary>

```json
{
  "type": "object",
  "properties": {
    "required": {
      "type": "boolean"
    },
    "reason": {
      "type": "string"
    }
  },
  "required": [
    "required"
  ]
}
```

</details>

### Info

Type: `object`

| Property | Type | Required | Description |
|---|---|---|---|
| `title` | `string` | Yes |  |
| `version` | `string` | Yes |  |
| `description` | `string` | No |  |
| `license` | `object` | No |  |
| `license.name` | `string` | Yes |  |
| `contact` | `object` | No |  |
| `contact.name` | `string` | No |  |
| `contact.url` | `string` | No |  |

<details>
<summary>JSON Schema</summary>

```json
{
  "type": "object",
  "properties": {
    "title": {
      "type": "string",
      "minLength": 1
    },
    "version": {
      "type": "string",
      "minLength": 1
    },
    "description": {
      "type": "string"
    },
    "license": {
      "type": "object",
      "properties": {
        "name": {
          "type": "string"
        }
      },
      "required": [
        "name"
      ]
    },
    "contact": {
      "type": "object",
      "properties": {
        "name": {
          "type": "string"
        },
        "url": {
          "type": "string"
        }
      }
    }
  },
  "required": [
    "title",
    "version"
  ]
}
```

</details>

### MemoryRef

Type: `object`

| Property | Type | Required | Description |
|---|---|---|---|
| `id` | `string` | Yes |  |
| `provider` | `string` | Yes |  |
| `compat` | `string` | Yes |  |
| `created_at` | `string` | Yes |  |
| `parent_run_id` | `string` | No |  |

<details>
<summary>JSON Schema</summary>

```json
{
  "type": "object",
  "properties": {
    "id": {
      "type": "string",
      "minLength": 1
    },
    "provider": {
      "type": "string",
      "minLength": 1
    },
    "compat": {
      "type": "string",
      "minLength": 1
    },
    "created_at": {
      "type": "string"
    },
    "parent_run_id": {
      "type": "string"
    }
  },
  "required": [
    "id",
    "provider",
    "compat",
    "created_at"
  ]
}
```

</details>

### MemoryRefSpec

Type: `object`

| Property | Type | Required | Description |
|---|---|---|---|
| `input` | `boolean` | No | Command accepts memory_ref as input for resumption |
| `output` | `boolean` | No | Command emits memory_ref in output |

<details>
<summary>JSON Schema</summary>

```json
{
  "type": "object",
  "properties": {
    "input": {
      "type": "boolean",
      "description": "Command accepts memory_ref as input for resumption"
    },
    "output": {
      "type": "boolean",
      "description": "Command emits memory_ref in output"
    }
  }
}
```

</details>

### NetworkEffect


### Option

Type: `object`

| Property | Type | Required | Description |
|---|---|---|---|
| `name` | `string` | Yes |  |
| `aliases` | `string[]` | No |  |
| `required` | `boolean` | No |  |
| `value_name` | `string` | No |  |
| `description` | `string` | No |  |
| `schema` | `object` | No |  |
| `file` | `object` | No |  |
| `file.mode` | `"read" \| "write" \| "append" \| "readWrite"` | Yes |  |
| `file.exists` | `boolean` | No |  |
| `file.media_type` | `string` | No |  |
| `file.encoding` | `string` | No |  |
| `file.schema` | `object` | No |  |
| `file.csv` | `object` | No |  |
| `file.csv.delimiter` | `string` | No |  |
| `file.csv.quote_char` | `string` | No |  |
| `file.csv.header_rows` | `integer (min: -9007199254740991, max: 9007199254740991)` | No |  |
| `file.csv.footer_rows` | `integer (min: -9007199254740991, max: 9007199254740991)` | No |  |
| `effects` | `object` | No |  |
| `effects.risk_level` | `"low" \| "medium" \| "high" \| "critical"` | No |  |
| `effects.reads` | `any` | No |  |
| `effects.writes` | `any` | No |  |
| `effects.network` | `any` | No |  |
| `effects.execution_mode` | `"normal" \| "long-running" \| "watch" \| "interactive" \| "background"` | No |  |
| `effects.requires_confirmation` | `boolean` | No |  |
| `effects.description` | `string` | No |  |
| `effects.overwrites` | `boolean` | No |  |
| `repeatable` | `boolean` | No |  |
| `deprecated` | `object` | No |  |
| `deprecated.since` | `string` | No |  |
| `deprecated.message` | `string` | No |  |
| `deprecated.alternative` | `string` | No |  |

<details>
<summary>JSON Schema</summary>

```json
{
  "type": "object",
  "properties": {
    "name": {
      "type": "string",
      "minLength": 1
    },
    "aliases": {
      "type": "array",
      "items": {
        "type": "string"
      }
    },
    "required": {
      "type": "boolean"
    },
    "value_name": {
      "type": "string"
    },
    "description": {
      "type": "string"
    },
    "schema": {
      "type": "object"
    },
    "file": {
      "type": "object",
      "properties": {
        "mode": {
          "type": "string",
          "enum": [
            "read",
            "write",
            "append",
            "readWrite"
          ]
        },
        "exists": {
          "type": "boolean"
        },
        "media_type": {
          "type": "string"
        },
        "encoding": {
          "type": "string"
        },
        "schema": {
          "type": "object"
        },
        "csv": {
          "type": "object",
          "properties": {
            "delimiter": {
              "type": "string"
            },
            "quote_char": {
              "type": "string"
            },
            "header_rows": {
              "type": "integer",
              "minimum": -9007199254740991,
              "maximum": 9007199254740991
            },
            "footer_rows": {
              "type": "integer",
              "minimum": -9007199254740991,
              "maximum": 9007199254740991
            }
          }
        }
      },
      "required": [
        "mode"
      ]
    },
    "effects": {
      "type": "object",
      "properties": {
        "risk_level": {
          "type": "string",
          "enum": [
            "low",
            "medium",
            "high",
            "critical"
          ]
        },
        "reads": {
          "anyOf": [
            {
              "type": "array",
              "items": {
                "type": "string"
              }
            },
            {
              "type": "array",
              "items": {
                "type": "object",
                "properties": {
                  "target": {
                    "type": "string",
                    "minLength": 1
                  },
                  "description": {
                    "type": "string"
                  }
                },
                "required": [
                  "target"
                ]
              }
            }
          ]
        },
        "writes": {
          "anyOf": [
            {
              "type": "array",
              "items": {
                "type": "string"
              }
            },
            {
              "type": "array",
              "items": {
                "type": "object",
                "properties": {
                  "target": {
                    "type": "string",
                    "minLength": 1
                  },
                  "description": {
                    "type": "string"
                  },
                  "overwrite": {
                    "type": "boolean"
                  },
                  "destructive": {
                    "type": "boolean"
                  },
                  "idempotent": {
                    "type": "boolean"
                  },
                  "idempotency_key": {
                    "type": "string"
                  },
                  "idempotent_note": {
                    "type": "string"
                  }
                },
                "required": [
                  "target"
                ]
              }
            }
          ]
        },
        "network": {
          "anyOf": [
            {
              "type": "boolean"
            },
            {
              "type": "object",
              "properties": {
                "description": {
                  "type": "string"
                },
                "domains": {
                  "type": "array",
                  "items": {
                    "type": "string"
                  }
                },
                "requires_secrets": {
                  "type": "array",
                  "items": {
                    "type": "string"
                  }
                },
                "idempotent": {
                  "type": "boolean"
                },
                "idempotency_key": {
                  "type": "string"
                },
                "idempotent_note": {
                  "type": "string"
                }
              }
            }
          ]
        },
        "execution_mode": {
          "type": "string",
          "enum": [
            "normal",
            "long-running",
            "watch",
            "interactive",
            "background"
          ]
        },
        "requires_confirmation": {
          "type": "boolean"
        },
        "description": {
          "type": "string"
        },
        "overwrites": {
          "type": "boolean"
        }
      }
    },
    "repeatable": {
      "type": "boolean"
    },
    "deprecated": {
      "type": "object",
      "properties": {
        "since": {
          "type": "string"
        },
        "message": {
          "type": "string"
        },
        "alternative": {
          "type": "string"
        }
      }
    }
  },
  "required": [
    "name"
  ]
}
```

</details>

### OutputContract

Type: `object`

| Property | Type | Required | Description |
|---|---|---|---|
| `required` | `boolean` | No |  |
| `format` | `string` | Yes |  |
| `schema` | `object` | No |  |
| `examples` | `Record<string, any>` | No |  |

<details>
<summary>JSON Schema</summary>

```json
{
  "type": "object",
  "properties": {
    "required": {
      "type": "boolean"
    },
    "format": {
      "type": "string",
      "minLength": 1
    },
    "schema": {
      "type": "object"
    },
    "examples": {
      "type": "object",
      "additionalProperties": {
        "type": "object",
        "properties": {
          "value": {}
        },
        "required": [
          "value"
        ]
      }
    }
  },
  "required": [
    "format"
  ]
}
```

</details>

### RiskLevel

Type: `string`

Values: `low`, `medium`, `high`, `critical`


### Rollback

Type: `object`

| Property | Type | Required | Description |
|---|---|---|---|
| `supported` | `boolean` | Yes |  |
| `notes` | `string` | No |  |

<details>
<summary>JSON Schema</summary>

```json
{
  "type": "object",
  "properties": {
    "supported": {
      "type": "boolean"
    },
    "notes": {
      "type": "string"
    }
  },
  "required": [
    "supported"
  ]
}
```

</details>

### Signal

Type: `object`

| Property | Type | Required | Description |
|---|---|---|---|
| `description` | `string` | Yes |  |

<details>
<summary>JSON Schema</summary>

```json
{
  "type": "object",
  "properties": {
    "description": {
      "type": "string"
    }
  },
  "required": [
    "description"
  ]
}
```

</details>

### SlotDirection

Type: `string`

Values: `read`, `write`, `readwrite`


### StreamContract

Type: `object`

| Property | Type | Required | Description |
|---|---|---|---|
| `required` | `boolean` | No |  |
| `format` | `string` | Yes |  |
| `encoding` | `string` | No |  |
| `framing` | `object` | No |  |
| `framing.type` | `string` | Yes |  |
| `framing.delimiter` | `string` | No |  |
| `schema` | `object` | No |  |
| `item_schema` | `object` | No |  |
| `flush` | `object` | No |  |
| `flush.policy` | `string` | Yes |  |

<details>
<summary>JSON Schema</summary>

```json
{
  "type": "object",
  "properties": {
    "required": {
      "type": "boolean"
    },
    "format": {
      "type": "string",
      "minLength": 1
    },
    "encoding": {
      "type": "string"
    },
    "framing": {
      "type": "object",
      "properties": {
        "type": {
          "type": "string"
        },
        "delimiter": {
          "type": "string"
        }
      },
      "required": [
        "type"
      ]
    },
    "schema": {
      "type": "object"
    },
    "item_schema": {
      "type": "object"
    },
    "flush": {
      "type": "object",
      "properties": {
        "policy": {
          "type": "string"
        }
      },
      "required": [
        "policy"
      ]
    }
  },
  "required": [
    "format"
  ]
}
```

</details>

### Streams

Type: `object`

| Property | Type | Required | Description |
|---|---|---|---|
| `stdin` | `object` | No |  |
| `stdin.required` | `boolean` | No |  |
| `stdin.format` | `string` | Yes |  |
| `stdin.encoding` | `string` | No |  |
| `stdin.framing` | `object` | No |  |
| `stdin.framing.type` | `string` | Yes |  |
| `stdin.framing.delimiter` | `string` | No |  |
| `stdin.schema` | `object` | No |  |
| `stdin.item_schema` | `object` | No |  |
| `stdin.flush` | `object` | No |  |
| `stdin.flush.policy` | `string` | Yes |  |
| `stdout` | `object` | No |  |
| `stdout.required` | `boolean` | No |  |
| `stdout.format` | `string` | Yes |  |
| `stdout.encoding` | `string` | No |  |
| `stdout.framing` | `object` | No |  |
| `stdout.framing.type` | `string` | Yes |  |
| `stdout.framing.delimiter` | `string` | No |  |
| `stdout.schema` | `object` | No |  |
| `stdout.item_schema` | `object` | No |  |
| `stdout.flush` | `object` | No |  |
| `stdout.flush.policy` | `string` | Yes |  |
| `stderr` | `object` | No |  |
| `stderr.required` | `boolean` | No |  |
| `stderr.format` | `string` | Yes |  |
| `stderr.encoding` | `string` | No |  |
| `stderr.framing` | `object` | No |  |
| `stderr.framing.type` | `string` | Yes |  |
| `stderr.framing.delimiter` | `string` | No |  |
| `stderr.schema` | `object` | No |  |
| `stderr.item_schema` | `object` | No |  |
| `stderr.flush` | `object` | No |  |
| `stderr.flush.policy` | `string` | Yes |  |

<details>
<summary>JSON Schema</summary>

```json
{
  "type": "object",
  "properties": {
    "stdin": {
      "type": "object",
      "properties": {
        "required": {
          "type": "boolean"
        },
        "format": {
          "type": "string",
          "minLength": 1
        },
        "encoding": {
          "type": "string"
        },
        "framing": {
          "type": "object",
          "properties": {
            "type": {
              "type": "string"
            },
            "delimiter": {
              "type": "string"
            }
          },
          "required": [
            "type"
          ]
        },
        "schema": {
          "type": "object"
        },
        "item_schema": {
          "type": "object"
        },
        "flush": {
          "type": "object",
          "properties": {
            "policy": {
              "type": "string"
            }
          },
          "required": [
            "policy"
          ]
        }
      },
      "required": [
        "format"
      ]
    },
    "stdout": {
      "type": "object",
      "properties": {
        "required": {
          "type": "boolean"
        },
        "format": {
          "type": "string",
          "minLength": 1
        },
        "encoding": {
          "type": "string"
        },
        "framing": {
          "type": "object",
          "properties": {
            "type": {
              "type": "string"
            },
            "delimiter": {
              "type": "string"
            }
          },
          "required": [
            "type"
          ]
        },
        "schema": {
          "type": "object"
        },
        "item_schema": {
          "type": "object"
        },
        "flush": {
          "type": "object",
          "properties": {
            "policy": {
              "type": "string"
            }
          },
          "required": [
            "policy"
          ]
        }
      },
      "required": [
        "format"
      ]
    },
    "stderr": {
      "type": "object",
      "properties": {
        "required": {
          "type": "boolean"
        },
        "format": {
          "type": "string",
          "minLength": 1
        },
        "encoding": {
          "type": "string"
        },
        "framing": {
          "type": "object",
          "properties": {
            "type": {
              "type": "string"
            },
            "delimiter": {
              "type": "string"
            }
          },
          "required": [
            "type"
          ]
        },
        "schema": {
          "type": "object"
        },
        "item_schema": {
          "type": "object"
        },
        "flush": {
          "type": "object",
          "properties": {
            "policy": {
              "type": "string"
            }
          },
          "required": [
            "policy"
          ]
        }
      },
      "required": [
        "format"
      ]
    }
  }
}
```

</details>

### XAgent

Type: `object`

| Property | Type | Required | Description |
|---|---|---|---|
| `risk_level` | `"low" \| "medium" \| "high" \| "critical"` | No |  |
| `requires_confirmation` | `boolean` | No |  |
| `idempotent` | `boolean` | No |  |
| `side_effects` | `string[]` | No |  |
| `safe_dry_run_option` | `string` | No |  |
| `recommended_before_use` | `string[]` | No |  |
| `execution_mode` | `string` | No |  |
| `reads` | `string[]` | No |  |
| `writes` | `string[]` | No |  |
| `requires_network` | `boolean` | No |  |
| `requires_secrets` | `string[]` | No |  |
| `human_review` | `object` | No |  |
| `human_review.required` | `boolean` | Yes |  |
| `human_review.reason` | `string` | No |  |
| `rollback` | `object` | No |  |
| `rollback.supported` | `boolean` | Yes |  |
| `rollback.notes` | `string` | No |  |
| `dsl_task` | `string` | No |  |
| `dsl_workflow` | `string` | No |  |

<details>
<summary>JSON Schema</summary>

```json
{
  "type": "object",
  "properties": {
    "risk_level": {
      "type": "string",
      "enum": [
        "low",
        "medium",
        "high",
        "critical"
      ]
    },
    "requires_confirmation": {
      "type": "boolean"
    },
    "idempotent": {
      "type": "boolean"
    },
    "side_effects": {
      "type": "array",
      "items": {
        "type": "string"
      }
    },
    "safe_dry_run_option": {
      "type": "string"
    },
    "recommended_before_use": {
      "type": "array",
      "items": {
        "type": "string"
      }
    },
    "execution_mode": {
      "type": "string"
    },
    "reads": {
      "type": "array",
      "items": {
        "type": "string"
      }
    },
    "writes": {
      "type": "array",
      "items": {
        "type": "string"
      }
    },
    "requires_network": {
      "type": "boolean"
    },
    "requires_secrets": {
      "type": "array",
      "items": {
        "type": "string"
      }
    },
    "human_review": {
      "type": "object",
      "properties": {
        "required": {
          "type": "boolean"
        },
        "reason": {
          "type": "string"
        }
      },
      "required": [
        "required"
      ]
    },
    "rollback": {
      "type": "object",
      "properties": {
        "supported": {
          "type": "boolean"
        },
        "notes": {
          "type": "string"
        }
      },
      "required": [
        "supported"
      ]
    },
    "dsl_task": {
      "type": "string"
    },
    "dsl_workflow": {
      "type": "string"
    }
  },
  "not": {
    "required": [
      "dsl_task",
      "dsl_workflow"
    ],
    "properties": {
      "dsl_task": {
        "type": "string",
        "minLength": 1
      },
      "dsl_workflow": {
        "type": "string",
        "minLength": 1
      }
    }
  }
}
```

</details>

### CliContractsConfig

Type: `object`

| Property | Type | Required | Description |
|---|---|---|---|
| `version` | `string` | Yes |  |
| `input` | `object` | No |  |
| `input.files` | `string[]` | Yes |  |
| `validation` | `object` | No |  |
| `validation.schema` | `string` | No |  |
| `validation.strict` | `boolean` | No |  |
| `validation.resolve_external_refs` | `boolean` | No |  |
| `validation.allow_unknown_extensions` | `boolean` | No |  |
| `execution_profiles` | `Record<string, any>` | No |  |
| `generators` | `Record<string, any>` | No |  |
| `contract_tests` | `object` | No |  |
| `contract_tests.enabled` | `boolean` | No |  |
| `contract_tests.profile` | `string` | No |  |
| `contract_tests.cases_dir` | `string` | No |  |
| `contract_tests.timeout_ms` | `integer (max: 9007199254740991)` | No |  |
| `contract_tests.validate_stdout` | `boolean` | No |  |
| `contract_tests.validate_stderr` | `boolean` | No |  |
| `contract_tests.validate_files` | `boolean` | No |  |
| `contract_tests.env` | `Record<string, any>` | No |  |
| `diff` | `object` | No |  |
| `diff.breaking_change_policy` | `string` | No |  |
| `diff.ignore` | `string[]` | No |  |

<details>
<summary>JSON Schema</summary>

```json
{
  "type": "object",
  "properties": {
    "version": {
      "type": "string"
    },
    "input": {
      "type": "object",
      "properties": {
        "files": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "minItems": 1
        }
      },
      "required": [
        "files"
      ]
    },
    "validation": {
      "type": "object",
      "properties": {
        "schema": {
          "type": "string"
        },
        "strict": {
          "type": "boolean"
        },
        "resolve_external_refs": {
          "type": "boolean"
        },
        "allow_unknown_extensions": {
          "type": "boolean"
        }
      }
    },
    "execution_profiles": {
      "type": "object",
      "additionalProperties": {
        "type": "object",
        "properties": {
          "default": {
            "type": "boolean"
          },
          "command_sets": {
            "type": "object",
            "additionalProperties": {
              "type": "object",
              "properties": {
                "command": {
                  "type": "string"
                }
              },
              "required": [
                "command"
              ]
            }
          }
        },
        "required": [
          "command_sets"
        ]
      }
    },
    "generators": {
      "type": "object",
      "additionalProperties": {
        "type": "object",
        "properties": {
          "enabled": {
            "type": "boolean"
          },
          "output": {
            "type": "string"
          },
          "templates": {
            "type": "string"
          },
          "options": {
            "type": "object"
          }
        },
        "required": [
          "enabled",
          "output",
          "templates"
        ]
      }
    },
    "contract_tests": {
      "type": "object",
      "properties": {
        "enabled": {
          "type": "boolean"
        },
        "profile": {
          "type": "string"
        },
        "cases_dir": {
          "type": "string"
        },
        "timeout_ms": {
          "type": "integer",
          "exclusiveMinimum": 0,
          "maximum": 9007199254740991
        },
        "validate_stdout": {
          "type": "boolean"
        },
        "validate_stderr": {
          "type": "boolean"
        },
        "validate_files": {
          "type": "boolean"
        },
        "env": {
          "type": "object",
          "additionalProperties": {
            "type": "string"
          }
        }
      }
    },
    "diff": {
      "type": "object",
      "properties": {
        "breaking_change_policy": {
          "type": "string"
        },
        "ignore": {
          "type": "array",
          "items": {
            "type": "string"
          }
        }
      }
    }
  },
  "required": [
    "version"
  ]
}
```

</details>

### ContractTestsConfig

Type: `object`

| Property | Type | Required | Description |
|---|---|---|---|
| `enabled` | `boolean` | No |  |
| `profile` | `string` | No |  |
| `cases_dir` | `string` | No |  |
| `timeout_ms` | `integer (max: 9007199254740991)` | No |  |
| `validate_stdout` | `boolean` | No |  |
| `validate_stderr` | `boolean` | No |  |
| `validate_files` | `boolean` | No |  |
| `env` | `Record<string, any>` | No |  |

<details>
<summary>JSON Schema</summary>

```json
{
  "type": "object",
  "properties": {
    "enabled": {
      "type": "boolean"
    },
    "profile": {
      "type": "string"
    },
    "cases_dir": {
      "type": "string"
    },
    "timeout_ms": {
      "type": "integer",
      "exclusiveMinimum": 0,
      "maximum": 9007199254740991
    },
    "validate_stdout": {
      "type": "boolean"
    },
    "validate_stderr": {
      "type": "boolean"
    },
    "validate_files": {
      "type": "boolean"
    },
    "env": {
      "type": "object",
      "additionalProperties": {
        "type": "string"
      }
    }
  }
}
```

</details>

### DiffConfig

Type: `object`

| Property | Type | Required | Description |
|---|---|---|---|
| `breaking_change_policy` | `string` | No |  |
| `ignore` | `string[]` | No |  |

<details>
<summary>JSON Schema</summary>

```json
{
  "type": "object",
  "properties": {
    "breaking_change_policy": {
      "type": "string"
    },
    "ignore": {
      "type": "array",
      "items": {
        "type": "string"
      }
    }
  }
}
```

</details>

### ExecutionProfile

Type: `object`

| Property | Type | Required | Description |
|---|---|---|---|
| `default` | `boolean` | No |  |
| `command_sets` | `Record<string, any>` | Yes |  |

<details>
<summary>JSON Schema</summary>

```json
{
  "type": "object",
  "properties": {
    "default": {
      "type": "boolean"
    },
    "command_sets": {
      "type": "object",
      "additionalProperties": {
        "type": "object",
        "properties": {
          "command": {
            "type": "string"
          }
        },
        "required": [
          "command"
        ]
      }
    }
  },
  "required": [
    "command_sets"
  ]
}
```

</details>

### ExecutionProfileCommandSet

Type: `object`

| Property | Type | Required | Description |
|---|---|---|---|
| `command` | `string` | Yes |  |

<details>
<summary>JSON Schema</summary>

```json
{
  "type": "object",
  "properties": {
    "command": {
      "type": "string"
    }
  },
  "required": [
    "command"
  ]
}
```

</details>

### GeneratorConfig

Type: `object`

| Property | Type | Required | Description |
|---|---|---|---|
| `enabled` | `boolean` | Yes |  |
| `output` | `string` | Yes |  |
| `templates` | `string` | Yes |  |
| `options` | `object` | No |  |

<details>
<summary>JSON Schema</summary>

```json
{
  "type": "object",
  "properties": {
    "enabled": {
      "type": "boolean"
    },
    "output": {
      "type": "string"
    },
    "templates": {
      "type": "string"
    },
    "options": {
      "type": "object"
    }
  },
  "required": [
    "enabled",
    "output",
    "templates"
  ]
}
```

</details>

### InputConfig

Type: `object`

| Property | Type | Required | Description |
|---|---|---|---|
| `files` | `string[]` | Yes |  |

<details>
<summary>JSON Schema</summary>

```json
{
  "type": "object",
  "properties": {
    "files": {
      "type": "array",
      "items": {
        "type": "string"
      },
      "minItems": 1
    }
  },
  "required": [
    "files"
  ]
}
```

</details>

### ValidationConfig

Type: `object`

| Property | Type | Required | Description |
|---|---|---|---|
| `schema` | `string` | No |  |
| `strict` | `boolean` | No |  |
| `resolve_external_refs` | `boolean` | No |  |
| `allow_unknown_extensions` | `boolean` | No |  |

<details>
<summary>JSON Schema</summary>

```json
{
  "type": "object",
  "properties": {
    "schema": {
      "type": "string"
    },
    "strict": {
      "type": "boolean"
    },
    "resolve_external_refs": {
      "type": "boolean"
    },
    "allow_unknown_extensions": {
      "type": "boolean"
    }
  }
}
```

</details>

### MarkdownGeneratorOptions

The options of the markdown generator (the `options` of a generator whose templates is builtin:markdown).

Type: `object`

| Property | Type | Required | Description |
|---|---|---|---|
| `includeExamples` | `boolean` | No |  |
| `includeSchemas` | `boolean` | No |  |
| `includeExtensions` | `boolean` | No |  |
| `includeToc` | `boolean` | No |  |

<details>
<summary>JSON Schema</summary>

```json
{
  "description": "The options of the markdown generator (the `options` of a generator whose templates is builtin:markdown).",
  "type": "object",
  "properties": {
    "includeExamples": {
      "type": "boolean"
    },
    "includeSchemas": {
      "type": "boolean"
    },
    "includeExtensions": {
      "type": "boolean"
    },
    "includeToc": {
      "type": "boolean"
    }
  }
}
```

</details>

### NormalizedCommand

Type: `object`

| Property | Type | Required | Description |
|---|---|---|---|
| `id` | `string` | Yes |  |
| `full_id` | `string` | Yes |  |
| `path` | `string[]` | Yes |  |
| `invocation` | `string` | Yes |  |
| `summary` | `string` | Yes |  |
| `description` | `string` | No |  |
| `usage` | `string[]` | No |  |
| `arguments` | `object[]` | Yes |  |
| `arguments[].name` | `string` | Yes |  |
| `arguments[].index` | `integer (min: 0, max: 9007199254740991)` | No |  |
| `arguments[].required` | `boolean` | No |  |
| `arguments[].description` | `string` | No |  |
| `arguments[].schema` | `object` | No |  |
| `arguments[].file` | `object` | No |  |
| `arguments[].file.mode` | `"read" \| "write" \| "append" \| "readWrite"` | Yes |  |
| `arguments[].file.exists` | `boolean` | No |  |
| `arguments[].file.media_type` | `string` | No |  |
| `arguments[].file.encoding` | `string` | No |  |
| `arguments[].file.schema` | `object` | No |  |
| `arguments[].file.csv` | `object` | No |  |
| `arguments[].file.csv.delimiter` | `string` | No |  |
| `arguments[].file.csv.quote_char` | `string` | No |  |
| `arguments[].file.csv.header_rows` | `integer (min: -9007199254740991, max: 9007199254740991)` | No |  |
| `arguments[].file.csv.footer_rows` | `integer (min: -9007199254740991, max: 9007199254740991)` | No |  |
| `arguments[].variadic` | `boolean` | No |  |
| `options` | `any[]` | Yes |  |
| `all_options` | `any[]` | Yes |  |
| `effects` | `object` | No |  |
| `effects.risk_level` | `"low" \| "medium" \| "high" \| "critical"` | No |  |
| `effects.reads` | `any` | No |  |
| `effects.writes` | `any` | No |  |
| `effects.network` | `any` | No |  |
| `effects.execution_mode` | `"normal" \| "long-running" \| "watch" \| "interactive" \| "background"` | No |  |
| `effects.requires_confirmation` | `boolean` | No |  |
| `effects.description` | `string` | No |  |
| `effects.overwrites` | `boolean` | No |  |
| `constraints` | `object` | No |  |
| `constraints.mutuallyExclusive` | `string[][]` | No |  |
| `constraints.requiredOneOf` | `string[]` | No |  |
| `constraints.requiredTogether` | `string[][]` | No |  |
| `streams` | `object` | No |  |
| `streams.stdin` | `object` | No |  |
| `streams.stdin.required` | `boolean` | No |  |
| `streams.stdin.format` | `string` | Yes |  |
| `streams.stdin.encoding` | `string` | No |  |
| `streams.stdin.framing` | `object` | No |  |
| `streams.stdin.framing.type` | `string` | Yes |  |
| `streams.stdin.framing.delimiter` | `string` | No |  |
| `streams.stdin.schema` | `object` | No |  |
| `streams.stdin.item_schema` | `object` | No |  |
| `streams.stdin.flush` | `object` | No |  |
| `streams.stdin.flush.policy` | `string` | Yes |  |
| `streams.stdout` | `object` | No |  |
| `streams.stdout.required` | `boolean` | No |  |
| `streams.stdout.format` | `string` | Yes |  |
| `streams.stdout.encoding` | `string` | No |  |
| `streams.stdout.framing` | `object` | No |  |
| `streams.stdout.framing.type` | `string` | Yes |  |
| `streams.stdout.framing.delimiter` | `string` | No |  |
| `streams.stdout.schema` | `object` | No |  |
| `streams.stdout.item_schema` | `object` | No |  |
| `streams.stdout.flush` | `object` | No |  |
| `streams.stdout.flush.policy` | `string` | Yes |  |
| `streams.stderr` | `object` | No |  |
| `streams.stderr.required` | `boolean` | No |  |
| `streams.stderr.format` | `string` | Yes |  |
| `streams.stderr.encoding` | `string` | No |  |
| `streams.stderr.framing` | `object` | No |  |
| `streams.stderr.framing.type` | `string` | Yes |  |
| `streams.stderr.framing.delimiter` | `string` | No |  |
| `streams.stderr.schema` | `object` | No |  |
| `streams.stderr.item_schema` | `object` | No |  |
| `streams.stderr.flush` | `object` | No |  |
| `streams.stderr.flush.policy` | `string` | Yes |  |
| `signals` | `Record<string, any>` | No |  |
| `exits` | `object[]` | Yes |  |
| `exits[].exit_code` | `integer (min: -9007199254740991, max: 9007199254740991)` | Yes |  |
| `exits[].description` | `string` | Yes |  |
| `exits[].stdout` | `object` | No |  |
| `exits[].stdout.required` | `boolean` | No |  |
| `exits[].stdout.format` | `string` | Yes |  |
| `exits[].stdout.schema` | `object` | No |  |
| `exits[].stdout.examples` | `Record<string, any>` | No |  |
| `exits[].stderr` | `object` | No |  |
| `exits[].stderr.required` | `boolean` | No |  |
| `exits[].stderr.format` | `string` | Yes |  |
| `exits[].stderr.schema` | `object` | No |  |
| `exits[].stderr.examples` | `Record<string, any>` | No |  |
| `exits[].files` | `object[]` | No |  |
| `exits[].files[].path` | `string` | Yes |  |
| `exits[].files[].required` | `boolean` | No |  |
| `exits[].files[].media_type` | `string` | No |  |
| `exits[].files[].encoding` | `string` | No |  |
| `exits[].files[].schema` | `object` | No |  |
| `exits[].files[].description` | `string` | No |  |
| `examples` | `object[]` | No |  |
| `examples[].name` | `string` | No |  |
| `examples[].description` | `string` | No |  |
| `examples[].command` | `string` | No |  |
| `examples[].args` | `object` | No |  |
| `examples[].options` | `object` | No |  |
| `examples[].expected_exit_code` | `integer (min: -9007199254740991, max: 9007199254740991)` | No |  |
| `deprecated` | `object` | No |  |
| `deprecated.since` | `string` | No |  |
| `deprecated.message` | `string` | No |  |
| `deprecated.alternative` | `string` | No |  |
| `extensions` | `object` | Yes |  |

<details>
<summary>JSON Schema</summary>

```json
{
  "type": "object",
  "properties": {
    "id": {
      "type": "string"
    },
    "full_id": {
      "type": "string"
    },
    "path": {
      "type": "array",
      "items": {
        "type": "string"
      }
    },
    "invocation": {
      "type": "string"
    },
    "summary": {
      "type": "string"
    },
    "description": {
      "type": "string"
    },
    "usage": {
      "type": "array",
      "items": {
        "type": "string"
      }
    },
    "arguments": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "name": {
            "type": "string",
            "minLength": 1
          },
          "index": {
            "type": "integer",
            "minimum": 0,
            "maximum": 9007199254740991
          },
          "required": {
            "type": "boolean"
          },
          "description": {
            "type": "string"
          },
          "schema": {
            "type": "object"
          },
          "file": {
            "type": "object",
            "properties": {
              "mode": {
                "type": "string",
                "enum": [
                  "read",
                  "write",
                  "append",
                  "readWrite"
                ]
              },
              "exists": {
                "type": "boolean"
              },
              "media_type": {
                "type": "string"
              },
              "encoding": {
                "type": "string"
              },
              "schema": {
                "type": "object"
              },
              "csv": {
                "type": "object",
                "properties": {
                  "delimiter": {
                    "type": "string"
                  },
                  "quote_char": {
                    "type": "string"
                  },
                  "header_rows": {
                    "type": "integer",
                    "minimum": -9007199254740991,
                    "maximum": 9007199254740991
                  },
                  "footer_rows": {
                    "type": "integer",
                    "minimum": -9007199254740991,
                    "maximum": 9007199254740991
                  }
                }
              }
            },
            "required": [
              "mode"
            ]
          },
          "variadic": {
            "type": "boolean"
          }
        },
        "required": [
          "name"
        ]
      }
    },
    "options": {
      "type": "array",
      "items": {
        "description": "An option of the document, with the spellings it is given on the command line (`--<name>`, and `--no-<name>` for a boolean whose default is true).",
        "allOf": [
          {
            "type": "object",
            "properties": {
              "name": {
                "type": "string",
                "minLength": 1
              },
              "aliases": {
                "type": "array",
                "items": {
                  "type": "string"
                }
              },
              "required": {
                "type": "boolean"
              },
              "value_name": {
                "type": "string"
              },
              "description": {
                "type": "string"
              },
              "schema": {
                "type": "object"
              },
              "file": {
                "type": "object",
                "properties": {
                  "mode": {
                    "type": "string",
                    "enum": [
                      "read",
                      "write",
                      "append",
                      "readWrite"
                    ]
                  },
                  "exists": {
                    "type": "boolean"
                  },
                  "media_type": {
                    "type": "string"
                  },
                  "encoding": {
                    "type": "string"
                  },
                  "schema": {
                    "type": "object"
                  },
                  "csv": {
                    "type": "object",
                    "properties": {
                      "delimiter": {
                        "type": "string"
                      },
                      "quote_char": {
                        "type": "string"
                      },
                      "header_rows": {
                        "type": "integer",
                        "minimum": -9007199254740991,
                        "maximum": 9007199254740991
                      },
                      "footer_rows": {
                        "type": "integer",
                        "minimum": -9007199254740991,
                        "maximum": 9007199254740991
                      }
                    }
                  }
                },
                "required": [
                  "mode"
                ]
              },
              "effects": {
                "type": "object",
                "properties": {
                  "risk_level": {
                    "type": "string",
                    "enum": [
                      "low",
                      "medium",
                      "high",
                      "critical"
                    ]
                  },
                  "reads": {
                    "anyOf": [
                      {
                        "type": "array",
                        "items": {
                          "type": "string"
                        }
                      },
                      {
                        "type": "array",
                        "items": {
                          "type": "object",
                          "properties": {
                            "target": {
                              "type": "string",
                              "minLength": 1
                            },
                            "description": {
                              "type": "string"
                            }
                          },
                          "required": [
                            "target"
                          ]
                        }
                      }
                    ]
                  },
                  "writes": {
                    "anyOf": [
                      {
                        "type": "array",
                        "items": {
                          "type": "string"
                        }
                      },
                      {
                        "type": "array",
                        "items": {
                          "type": "object",
                          "properties": {
                            "target": {
                              "type": "string",
                              "minLength": 1
                            },
                            "description": {
                              "type": "string"
                            },
                            "overwrite": {
                              "type": "boolean"
                            },
                            "destructive": {
                              "type": "boolean"
                            },
                            "idempotent": {
                              "type": "boolean"
                            },
                            "idempotency_key": {
                              "type": "string"
                            },
                            "idempotent_note": {
                              "type": "string"
                            }
                          },
                          "required": [
                            "target"
                          ]
                        }
                      }
                    ]
                  },
                  "network": {
                    "anyOf": [
                      {
                        "type": "boolean"
                      },
                      {
                        "type": "object",
                        "properties": {
                          "description": {
                            "type": "string"
                          },
                          "domains": {
                            "type": "array",
                            "items": {
                              "type": "string"
                            }
                          },
                          "requires_secrets": {
                            "type": "array",
                            "items": {
                              "type": "string"
                            }
                          },
                          "idempotent": {
                            "type": "boolean"
                          },
                          "idempotency_key": {
                            "type": "string"
                          },
                          "idempotent_note": {
                            "type": "string"
                          }
                        }
                      }
                    ]
                  },
                  "execution_mode": {
                    "type": "string",
                    "enum": [
                      "normal",
                      "long-running",
                      "watch",
                      "interactive",
                      "background"
                    ]
                  },
                  "requires_confirmation": {
                    "type": "boolean"
                  },
                  "description": {
                    "type": "string"
                  },
                  "overwrites": {
                    "type": "boolean"
                  }
                }
              },
              "repeatable": {
                "type": "boolean"
              },
              "deprecated": {
                "type": "object",
                "properties": {
                  "since": {
                    "type": "string"
                  },
                  "message": {
                    "type": "string"
                  },
                  "alternative": {
                    "type": "string"
                  }
                }
              }
            },
            "required": [
              "name"
            ]
          },
          {
            "type": "object",
            "properties": {
              "spellings": {
                "type": "array",
                "items": {
                  "type": "string"
                }
              }
            },
            "required": [
              "spellings"
            ]
          }
        ]
      }
    },
    "all_options": {
      "type": "array",
      "items": {
        "description": "An option of the document, with the spellings it is given on the command line (`--<name>`, and `--no-<name>` for a boolean whose default is true).",
        "allOf": [
          {
            "type": "object",
            "properties": {
              "name": {
                "type": "string",
                "minLength": 1
              },
              "aliases": {
                "type": "array",
                "items": {
                  "type": "string"
                }
              },
              "required": {
                "type": "boolean"
              },
              "value_name": {
                "type": "string"
              },
              "description": {
                "type": "string"
              },
              "schema": {
                "type": "object"
              },
              "file": {
                "type": "object",
                "properties": {
                  "mode": {
                    "type": "string",
                    "enum": [
                      "read",
                      "write",
                      "append",
                      "readWrite"
                    ]
                  },
                  "exists": {
                    "type": "boolean"
                  },
                  "media_type": {
                    "type": "string"
                  },
                  "encoding": {
                    "type": "string"
                  },
                  "schema": {
                    "type": "object"
                  },
                  "csv": {
                    "type": "object",
                    "properties": {
                      "delimiter": {
                        "type": "string"
                      },
                      "quote_char": {
                        "type": "string"
                      },
                      "header_rows": {
                        "type": "integer",
                        "minimum": -9007199254740991,
                        "maximum": 9007199254740991
                      },
                      "footer_rows": {
                        "type": "integer",
                        "minimum": -9007199254740991,
                        "maximum": 9007199254740991
                      }
                    }
                  }
                },
                "required": [
                  "mode"
                ]
              },
              "effects": {
                "type": "object",
                "properties": {
                  "risk_level": {
                    "type": "string",
                    "enum": [
                      "low",
                      "medium",
                      "high",
                      "critical"
                    ]
                  },
                  "reads": {
                    "anyOf": [
                      {
                        "type": "array",
                        "items": {
                          "type": "string"
                        }
                      },
                      {
                        "type": "array",
                        "items": {
                          "type": "object",
                          "properties": {
                            "target": {
                              "type": "string",
                              "minLength": 1
                            },
                            "description": {
                              "type": "string"
                            }
                          },
                          "required": [
                            "target"
                          ]
                        }
                      }
                    ]
                  },
                  "writes": {
                    "anyOf": [
                      {
                        "type": "array",
                        "items": {
                          "type": "string"
                        }
                      },
                      {
                        "type": "array",
                        "items": {
                          "type": "object",
                          "properties": {
                            "target": {
                              "type": "string",
                              "minLength": 1
                            },
                            "description": {
                              "type": "string"
                            },
                            "overwrite": {
                              "type": "boolean"
                            },
                            "destructive": {
                              "type": "boolean"
                            },
                            "idempotent": {
                              "type": "boolean"
                            },
                            "idempotency_key": {
                              "type": "string"
                            },
                            "idempotent_note": {
                              "type": "string"
                            }
                          },
                          "required": [
                            "target"
                          ]
                        }
                      }
                    ]
                  },
                  "network": {
                    "anyOf": [
                      {
                        "type": "boolean"
                      },
                      {
                        "type": "object",
                        "properties": {
                          "description": {
                            "type": "string"
                          },
                          "domains": {
                            "type": "array",
                            "items": {
                              "type": "string"
                            }
                          },
                          "requires_secrets": {
                            "type": "array",
                            "items": {
                              "type": "string"
                            }
                          },
                          "idempotent": {
                            "type": "boolean"
                          },
                          "idempotency_key": {
                            "type": "string"
                          },
                          "idempotent_note": {
                            "type": "string"
                          }
                        }
                      }
                    ]
                  },
                  "execution_mode": {
                    "type": "string",
                    "enum": [
                      "normal",
                      "long-running",
                      "watch",
                      "interactive",
                      "background"
                    ]
                  },
                  "requires_confirmation": {
                    "type": "boolean"
                  },
                  "description": {
                    "type": "string"
                  },
                  "overwrites": {
                    "type": "boolean"
                  }
                }
              },
              "repeatable": {
                "type": "boolean"
              },
              "deprecated": {
                "type": "object",
                "properties": {
                  "since": {
                    "type": "string"
                  },
                  "message": {
                    "type": "string"
                  },
                  "alternative": {
                    "type": "string"
                  }
                }
              }
            },
            "required": [
              "name"
            ]
          },
          {
            "type": "object",
            "properties": {
              "spellings": {
                "type": "array",
                "items": {
                  "type": "string"
                }
              }
            },
            "required": [
              "spellings"
            ]
          }
        ]
      }
    },
    "effects": {
      "type": "object",
      "properties": {
        "risk_level": {
          "type": "string",
          "enum": [
            "low",
            "medium",
            "high",
            "critical"
          ]
        },
        "reads": {
          "anyOf": [
            {
              "type": "array",
              "items": {
                "type": "string"
              }
            },
            {
              "type": "array",
              "items": {
                "type": "object",
                "properties": {
                  "target": {
                    "type": "string",
                    "minLength": 1
                  },
                  "description": {
                    "type": "string"
                  }
                },
                "required": [
                  "target"
                ]
              }
            }
          ]
        },
        "writes": {
          "anyOf": [
            {
              "type": "array",
              "items": {
                "type": "string"
              }
            },
            {
              "type": "array",
              "items": {
                "type": "object",
                "properties": {
                  "target": {
                    "type": "string",
                    "minLength": 1
                  },
                  "description": {
                    "type": "string"
                  },
                  "overwrite": {
                    "type": "boolean"
                  },
                  "destructive": {
                    "type": "boolean"
                  },
                  "idempotent": {
                    "type": "boolean"
                  },
                  "idempotency_key": {
                    "type": "string"
                  },
                  "idempotent_note": {
                    "type": "string"
                  }
                },
                "required": [
                  "target"
                ]
              }
            }
          ]
        },
        "network": {
          "anyOf": [
            {
              "type": "boolean"
            },
            {
              "type": "object",
              "properties": {
                "description": {
                  "type": "string"
                },
                "domains": {
                  "type": "array",
                  "items": {
                    "type": "string"
                  }
                },
                "requires_secrets": {
                  "type": "array",
                  "items": {
                    "type": "string"
                  }
                },
                "idempotent": {
                  "type": "boolean"
                },
                "idempotency_key": {
                  "type": "string"
                },
                "idempotent_note": {
                  "type": "string"
                }
              }
            }
          ]
        },
        "execution_mode": {
          "type": "string",
          "enum": [
            "normal",
            "long-running",
            "watch",
            "interactive",
            "background"
          ]
        },
        "requires_confirmation": {
          "type": "boolean"
        },
        "description": {
          "type": "string"
        },
        "overwrites": {
          "type": "boolean"
        }
      }
    },
    "constraints": {
      "type": "object",
      "properties": {
        "mutuallyExclusive": {
          "type": "array",
          "items": {
            "type": "array",
            "items": {
              "type": "string"
            }
          }
        },
        "requiredOneOf": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "requiredTogether": {
          "type": "array",
          "items": {
            "type": "array",
            "items": {
              "type": "string"
            }
          }
        }
      }
    },
    "streams": {
      "type": "object",
      "properties": {
        "stdin": {
          "type": "object",
          "properties": {
            "required": {
              "type": "boolean"
            },
            "format": {
              "type": "string",
              "minLength": 1
            },
            "encoding": {
              "type": "string"
            },
            "framing": {
              "type": "object",
              "properties": {
                "type": {
                  "type": "string"
                },
                "delimiter": {
                  "type": "string"
                }
              },
              "required": [
                "type"
              ]
            },
            "schema": {
              "type": "object"
            },
            "item_schema": {
              "type": "object"
            },
            "flush": {
              "type": "object",
              "properties": {
                "policy": {
                  "type": "string"
                }
              },
              "required": [
                "policy"
              ]
            }
          },
          "required": [
            "format"
          ]
        },
        "stdout": {
          "type": "object",
          "properties": {
            "required": {
              "type": "boolean"
            },
            "format": {
              "type": "string",
              "minLength": 1
            },
            "encoding": {
              "type": "string"
            },
            "framing": {
              "type": "object",
              "properties": {
                "type": {
                  "type": "string"
                },
                "delimiter": {
                  "type": "string"
                }
              },
              "required": [
                "type"
              ]
            },
            "schema": {
              "type": "object"
            },
            "item_schema": {
              "type": "object"
            },
            "flush": {
              "type": "object",
              "properties": {
                "policy": {
                  "type": "string"
                }
              },
              "required": [
                "policy"
              ]
            }
          },
          "required": [
            "format"
          ]
        },
        "stderr": {
          "type": "object",
          "properties": {
            "required": {
              "type": "boolean"
            },
            "format": {
              "type": "string",
              "minLength": 1
            },
            "encoding": {
              "type": "string"
            },
            "framing": {
              "type": "object",
              "properties": {
                "type": {
                  "type": "string"
                },
                "delimiter": {
                  "type": "string"
                }
              },
              "required": [
                "type"
              ]
            },
            "schema": {
              "type": "object"
            },
            "item_schema": {
              "type": "object"
            },
            "flush": {
              "type": "object",
              "properties": {
                "policy": {
                  "type": "string"
                }
              },
              "required": [
                "policy"
              ]
            }
          },
          "required": [
            "format"
          ]
        }
      }
    },
    "signals": {
      "type": "object",
      "additionalProperties": {
        "type": "object",
        "properties": {
          "description": {
            "type": "string"
          }
        },
        "required": [
          "description"
        ]
      }
    },
    "exits": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "exit_code": {
            "type": "integer",
            "minimum": -9007199254740991,
            "maximum": 9007199254740991
          },
          "description": {
            "type": "string"
          },
          "stdout": {
            "type": "object",
            "properties": {
              "required": {
                "type": "boolean"
              },
              "format": {
                "type": "string",
                "minLength": 1
              },
              "schema": {
                "type": "object"
              },
              "examples": {
                "type": "object",
                "additionalProperties": {
                  "type": "object",
                  "properties": {
                    "value": {}
                  },
                  "required": [
                    "value"
                  ]
                }
              }
            },
            "required": [
              "format"
            ]
          },
          "stderr": {
            "type": "object",
            "properties": {
              "required": {
                "type": "boolean"
              },
              "format": {
                "type": "string",
                "minLength": 1
              },
              "schema": {
                "type": "object"
              },
              "examples": {
                "type": "object",
                "additionalProperties": {
                  "type": "object",
                  "properties": {
                    "value": {}
                  },
                  "required": [
                    "value"
                  ]
                }
              }
            },
            "required": [
              "format"
            ]
          },
          "files": {
            "type": "array",
            "items": {
              "type": "object",
              "properties": {
                "path": {
                  "type": "string",
                  "minLength": 1
                },
                "required": {
                  "type": "boolean"
                },
                "media_type": {
                  "type": "string"
                },
                "encoding": {
                  "type": "string"
                },
                "schema": {
                  "type": "object"
                },
                "description": {
                  "type": "string"
                }
              },
              "required": [
                "path"
              ]
            }
          }
        },
        "required": [
          "exit_code",
          "description"
        ]
      }
    },
    "examples": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "name": {
            "type": "string"
          },
          "description": {
            "type": "string"
          },
          "command": {
            "type": "string"
          },
          "args": {
            "type": "object"
          },
          "options": {
            "type": "object"
          },
          "expected_exit_code": {
            "type": "integer",
            "minimum": -9007199254740991,
            "maximum": 9007199254740991
          }
        }
      }
    },
    "deprecated": {
      "type": "object",
      "properties": {
        "since": {
          "type": "string"
        },
        "message": {
          "type": "string"
        },
        "alternative": {
          "type": "string"
        }
      }
    },
    "extensions": {
      "type": "object"
    }
  },
  "required": [
    "id",
    "full_id",
    "path",
    "invocation",
    "summary",
    "arguments",
    "options",
    "all_options",
    "exits",
    "extensions"
  ]
}
```

</details>

### NormalizedCommandSet

Type: `object`

| Property | Type | Required | Description |
|---|---|---|---|
| `id` | `string` | Yes |  |
| `executable` | `string` | Yes |  |
| `summary` | `string` | No |  |
| `description` | `string` | No |  |
| `global_options` | `any[]` | Yes |  |
| `env` | `Record<string, any>` | Yes |  |
| `commands` | `object[]` | Yes |  |
| `commands[].id` | `string` | Yes |  |
| `commands[].full_id` | `string` | Yes |  |
| `commands[].path` | `string[]` | Yes |  |
| `commands[].invocation` | `string` | Yes |  |
| `commands[].summary` | `string` | Yes |  |
| `commands[].description` | `string` | No |  |
| `commands[].usage` | `string[]` | No |  |
| `commands[].arguments` | `object[]` | Yes |  |
| `commands[].arguments[].name` | `string` | Yes |  |
| `commands[].arguments[].index` | `integer (min: 0, max: 9007199254740991)` | No |  |
| `commands[].arguments[].required` | `boolean` | No |  |
| `commands[].arguments[].description` | `string` | No |  |
| `commands[].arguments[].schema` | `object` | No |  |
| `commands[].arguments[].file` | `object` | No |  |
| `commands[].arguments[].file.mode` | `"read" \| "write" \| "append" \| "readWrite"` | Yes |  |
| `commands[].arguments[].file.exists` | `boolean` | No |  |
| `commands[].arguments[].file.media_type` | `string` | No |  |
| `commands[].arguments[].file.encoding` | `string` | No |  |
| `commands[].arguments[].file.schema` | `object` | No |  |
| `commands[].arguments[].file.csv` | `object` | No |  |
| `commands[].arguments[].file.csv.delimiter` | `string` | No |  |
| `commands[].arguments[].file.csv.quote_char` | `string` | No |  |
| `commands[].arguments[].file.csv.header_rows` | `integer (min: -9007199254740991, max: 9007199254740991)` | No |  |
| `commands[].arguments[].file.csv.footer_rows` | `integer (min: -9007199254740991, max: 9007199254740991)` | No |  |
| `commands[].arguments[].variadic` | `boolean` | No |  |
| `commands[].options` | `any[]` | Yes |  |
| `commands[].all_options` | `any[]` | Yes |  |
| `commands[].effects` | `object` | No |  |
| `commands[].effects.risk_level` | `"low" \| "medium" \| "high" \| "critical"` | No |  |
| `commands[].effects.reads` | `any` | No |  |
| `commands[].effects.writes` | `any` | No |  |
| `commands[].effects.network` | `any` | No |  |
| `commands[].effects.execution_mode` | `"normal" \| "long-running" \| "watch" \| "interactive" \| "background"` | No |  |
| `commands[].effects.requires_confirmation` | `boolean` | No |  |
| `commands[].effects.description` | `string` | No |  |
| `commands[].effects.overwrites` | `boolean` | No |  |
| `commands[].constraints` | `object` | No |  |
| `commands[].constraints.mutuallyExclusive` | `string[][]` | No |  |
| `commands[].constraints.requiredOneOf` | `string[]` | No |  |
| `commands[].constraints.requiredTogether` | `string[][]` | No |  |
| `commands[].streams` | `object` | No |  |
| `commands[].streams.stdin` | `object` | No |  |
| `commands[].streams.stdin.required` | `boolean` | No |  |
| `commands[].streams.stdin.format` | `string` | Yes |  |
| `commands[].streams.stdin.encoding` | `string` | No |  |
| `commands[].streams.stdin.framing` | `object` | No |  |
| `commands[].streams.stdin.framing.type` | `string` | Yes |  |
| `commands[].streams.stdin.framing.delimiter` | `string` | No |  |
| `commands[].streams.stdin.schema` | `object` | No |  |
| `commands[].streams.stdin.item_schema` | `object` | No |  |
| `commands[].streams.stdin.flush` | `object` | No |  |
| `commands[].streams.stdin.flush.policy` | `string` | Yes |  |
| `commands[].streams.stdout` | `object` | No |  |
| `commands[].streams.stdout.required` | `boolean` | No |  |
| `commands[].streams.stdout.format` | `string` | Yes |  |
| `commands[].streams.stdout.encoding` | `string` | No |  |
| `commands[].streams.stdout.framing` | `object` | No |  |
| `commands[].streams.stdout.framing.type` | `string` | Yes |  |
| `commands[].streams.stdout.framing.delimiter` | `string` | No |  |
| `commands[].streams.stdout.schema` | `object` | No |  |
| `commands[].streams.stdout.item_schema` | `object` | No |  |
| `commands[].streams.stdout.flush` | `object` | No |  |
| `commands[].streams.stdout.flush.policy` | `string` | Yes |  |
| `commands[].streams.stderr` | `object` | No |  |
| `commands[].streams.stderr.required` | `boolean` | No |  |
| `commands[].streams.stderr.format` | `string` | Yes |  |
| `commands[].streams.stderr.encoding` | `string` | No |  |
| `commands[].streams.stderr.framing` | `object` | No |  |
| `commands[].streams.stderr.framing.type` | `string` | Yes |  |
| `commands[].streams.stderr.framing.delimiter` | `string` | No |  |
| `commands[].streams.stderr.schema` | `object` | No |  |
| `commands[].streams.stderr.item_schema` | `object` | No |  |
| `commands[].streams.stderr.flush` | `object` | No |  |
| `commands[].streams.stderr.flush.policy` | `string` | Yes |  |
| `commands[].signals` | `Record<string, any>` | No |  |
| `commands[].exits` | `object[]` | Yes |  |
| `commands[].exits[].exit_code` | `integer (min: -9007199254740991, max: 9007199254740991)` | Yes |  |
| `commands[].exits[].description` | `string` | Yes |  |
| `commands[].exits[].stdout` | `object` | No |  |
| `commands[].exits[].stdout.required` | `boolean` | No |  |
| `commands[].exits[].stdout.format` | `string` | Yes |  |
| `commands[].exits[].stdout.schema` | `object` | No |  |
| `commands[].exits[].stdout.examples` | `Record<string, any>` | No |  |
| `commands[].exits[].stderr` | `object` | No |  |
| `commands[].exits[].stderr.required` | `boolean` | No |  |
| `commands[].exits[].stderr.format` | `string` | Yes |  |
| `commands[].exits[].stderr.schema` | `object` | No |  |
| `commands[].exits[].stderr.examples` | `Record<string, any>` | No |  |
| `commands[].exits[].files` | `object[]` | No |  |
| `commands[].exits[].files[].path` | `string` | Yes |  |
| `commands[].exits[].files[].required` | `boolean` | No |  |
| `commands[].exits[].files[].media_type` | `string` | No |  |
| `commands[].exits[].files[].encoding` | `string` | No |  |
| `commands[].exits[].files[].schema` | `object` | No |  |
| `commands[].exits[].files[].description` | `string` | No |  |
| `commands[].examples` | `object[]` | No |  |
| `commands[].examples[].name` | `string` | No |  |
| `commands[].examples[].description` | `string` | No |  |
| `commands[].examples[].command` | `string` | No |  |
| `commands[].examples[].args` | `object` | No |  |
| `commands[].examples[].options` | `object` | No |  |
| `commands[].examples[].expected_exit_code` | `integer (min: -9007199254740991, max: 9007199254740991)` | No |  |
| `commands[].deprecated` | `object` | No |  |
| `commands[].deprecated.since` | `string` | No |  |
| `commands[].deprecated.message` | `string` | No |  |
| `commands[].deprecated.alternative` | `string` | No |  |
| `commands[].extensions` | `object` | Yes |  |
| `groups` | `Record<string, any>` | Yes | Parent command-group metadata, keyed by dotted-path prefix (e.g. "components", "a.b"). |
| `extensions` | `object` | Yes |  |

<details>
<summary>JSON Schema</summary>

```json
{
  "type": "object",
  "properties": {
    "id": {
      "type": "string"
    },
    "executable": {
      "type": "string"
    },
    "summary": {
      "type": "string"
    },
    "description": {
      "type": "string"
    },
    "global_options": {
      "type": "array",
      "items": {
        "description": "An option of the document, with the spellings it is given on the command line (`--<name>`, and `--no-<name>` for a boolean whose default is true).",
        "allOf": [
          {
            "type": "object",
            "properties": {
              "name": {
                "type": "string",
                "minLength": 1
              },
              "aliases": {
                "type": "array",
                "items": {
                  "type": "string"
                }
              },
              "required": {
                "type": "boolean"
              },
              "value_name": {
                "type": "string"
              },
              "description": {
                "type": "string"
              },
              "schema": {
                "type": "object"
              },
              "file": {
                "type": "object",
                "properties": {
                  "mode": {
                    "type": "string",
                    "enum": [
                      "read",
                      "write",
                      "append",
                      "readWrite"
                    ]
                  },
                  "exists": {
                    "type": "boolean"
                  },
                  "media_type": {
                    "type": "string"
                  },
                  "encoding": {
                    "type": "string"
                  },
                  "schema": {
                    "type": "object"
                  },
                  "csv": {
                    "type": "object",
                    "properties": {
                      "delimiter": {
                        "type": "string"
                      },
                      "quote_char": {
                        "type": "string"
                      },
                      "header_rows": {
                        "type": "integer",
                        "minimum": -9007199254740991,
                        "maximum": 9007199254740991
                      },
                      "footer_rows": {
                        "type": "integer",
                        "minimum": -9007199254740991,
                        "maximum": 9007199254740991
                      }
                    }
                  }
                },
                "required": [
                  "mode"
                ]
              },
              "effects": {
                "type": "object",
                "properties": {
                  "risk_level": {
                    "type": "string",
                    "enum": [
                      "low",
                      "medium",
                      "high",
                      "critical"
                    ]
                  },
                  "reads": {
                    "anyOf": [
                      {
                        "type": "array",
                        "items": {
                          "type": "string"
                        }
                      },
                      {
                        "type": "array",
                        "items": {
                          "type": "object",
                          "properties": {
                            "target": {
                              "type": "string",
                              "minLength": 1
                            },
                            "description": {
                              "type": "string"
                            }
                          },
                          "required": [
                            "target"
                          ]
                        }
                      }
                    ]
                  },
                  "writes": {
                    "anyOf": [
                      {
                        "type": "array",
                        "items": {
                          "type": "string"
                        }
                      },
                      {
                        "type": "array",
                        "items": {
                          "type": "object",
                          "properties": {
                            "target": {
                              "type": "string",
                              "minLength": 1
                            },
                            "description": {
                              "type": "string"
                            },
                            "overwrite": {
                              "type": "boolean"
                            },
                            "destructive": {
                              "type": "boolean"
                            },
                            "idempotent": {
                              "type": "boolean"
                            },
                            "idempotency_key": {
                              "type": "string"
                            },
                            "idempotent_note": {
                              "type": "string"
                            }
                          },
                          "required": [
                            "target"
                          ]
                        }
                      }
                    ]
                  },
                  "network": {
                    "anyOf": [
                      {
                        "type": "boolean"
                      },
                      {
                        "type": "object",
                        "properties": {
                          "description": {
                            "type": "string"
                          },
                          "domains": {
                            "type": "array",
                            "items": {
                              "type": "string"
                            }
                          },
                          "requires_secrets": {
                            "type": "array",
                            "items": {
                              "type": "string"
                            }
                          },
                          "idempotent": {
                            "type": "boolean"
                          },
                          "idempotency_key": {
                            "type": "string"
                          },
                          "idempotent_note": {
                            "type": "string"
                          }
                        }
                      }
                    ]
                  },
                  "execution_mode": {
                    "type": "string",
                    "enum": [
                      "normal",
                      "long-running",
                      "watch",
                      "interactive",
                      "background"
                    ]
                  },
                  "requires_confirmation": {
                    "type": "boolean"
                  },
                  "description": {
                    "type": "string"
                  },
                  "overwrites": {
                    "type": "boolean"
                  }
                }
              },
              "repeatable": {
                "type": "boolean"
              },
              "deprecated": {
                "type": "object",
                "properties": {
                  "since": {
                    "type": "string"
                  },
                  "message": {
                    "type": "string"
                  },
                  "alternative": {
                    "type": "string"
                  }
                }
              }
            },
            "required": [
              "name"
            ]
          },
          {
            "type": "object",
            "properties": {
              "spellings": {
                "type": "array",
                "items": {
                  "type": "string"
                }
              }
            },
            "required": [
              "spellings"
            ]
          }
        ]
      }
    },
    "env": {
      "type": "object",
      "additionalProperties": {
        "type": "object",
        "properties": {
          "description": {
            "type": "string"
          },
          "schema": {
            "type": "object"
          },
          "required": {
            "type": "boolean"
          },
          "sensitive": {
            "type": "boolean"
          }
        }
      }
    },
    "commands": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "id": {
            "type": "string"
          },
          "full_id": {
            "type": "string"
          },
          "path": {
            "type": "array",
            "items": {
              "type": "string"
            }
          },
          "invocation": {
            "type": "string"
          },
          "summary": {
            "type": "string"
          },
          "description": {
            "type": "string"
          },
          "usage": {
            "type": "array",
            "items": {
              "type": "string"
            }
          },
          "arguments": {
            "type": "array",
            "items": {
              "type": "object",
              "properties": {
                "name": {
                  "type": "string",
                  "minLength": 1
                },
                "index": {
                  "type": "integer",
                  "minimum": 0,
                  "maximum": 9007199254740991
                },
                "required": {
                  "type": "boolean"
                },
                "description": {
                  "type": "string"
                },
                "schema": {
                  "type": "object"
                },
                "file": {
                  "type": "object",
                  "properties": {
                    "mode": {
                      "type": "string",
                      "enum": [
                        "read",
                        "write",
                        "append",
                        "readWrite"
                      ]
                    },
                    "exists": {
                      "type": "boolean"
                    },
                    "media_type": {
                      "type": "string"
                    },
                    "encoding": {
                      "type": "string"
                    },
                    "schema": {
                      "type": "object"
                    },
                    "csv": {
                      "type": "object",
                      "properties": {
                        "delimiter": {
                          "type": "string"
                        },
                        "quote_char": {
                          "type": "string"
                        },
                        "header_rows": {
                          "type": "integer",
                          "minimum": -9007199254740991,
                          "maximum": 9007199254740991
                        },
                        "footer_rows": {
                          "type": "integer",
                          "minimum": -9007199254740991,
                          "maximum": 9007199254740991
                        }
                      }
                    }
                  },
                  "required": [
                    "mode"
                  ]
                },
                "variadic": {
                  "type": "boolean"
                }
              },
              "required": [
                "name"
              ]
            }
          },
          "options": {
            "type": "array",
            "items": {
              "description": "An option of the document, with the spellings it is given on the command line (`--<name>`, and `--no-<name>` for a boolean whose default is true).",
              "allOf": [
                {
                  "type": "object",
                  "properties": {
                    "name": {
                      "type": "string",
                      "minLength": 1
                    },
                    "aliases": {
                      "type": "array",
                      "items": {
                        "type": "string"
                      }
                    },
                    "required": {
                      "type": "boolean"
                    },
                    "value_name": {
                      "type": "string"
                    },
                    "description": {
                      "type": "string"
                    },
                    "schema": {
                      "type": "object"
                    },
                    "file": {
                      "type": "object",
                      "properties": {
                        "mode": {
                          "type": "string",
                          "enum": [
                            "read",
                            "write",
                            "append",
                            "readWrite"
                          ]
                        },
                        "exists": {
                          "type": "boolean"
                        },
                        "media_type": {
                          "type": "string"
                        },
                        "encoding": {
                          "type": "string"
                        },
                        "schema": {
                          "type": "object"
                        },
                        "csv": {
                          "type": "object",
                          "properties": {
                            "delimiter": {
                              "type": "string"
                            },
                            "quote_char": {
                              "type": "string"
                            },
                            "header_rows": {
                              "type": "integer",
                              "minimum": -9007199254740991,
                              "maximum": 9007199254740991
                            },
                            "footer_rows": {
                              "type": "integer",
                              "minimum": -9007199254740991,
                              "maximum": 9007199254740991
                            }
                          }
                        }
                      },
                      "required": [
                        "mode"
                      ]
                    },
                    "effects": {
                      "type": "object",
                      "properties": {
                        "risk_level": {
                          "type": "string",
                          "enum": [
                            "low",
                            "medium",
                            "high",
                            "critical"
                          ]
                        },
                        "reads": {
                          "anyOf": [
                            {
                              "type": "array",
                              "items": {
                                "type": "string"
                              }
                            },
                            {
                              "type": "array",
                              "items": {
                                "type": "object",
                                "properties": {
                                  "target": {
                                    "type": "string",
                                    "minLength": 1
                                  },
                                  "description": {
                                    "type": "string"
                                  }
                                },
                                "required": [
                                  "target"
                                ]
                              }
                            }
                          ]
                        },
                        "writes": {
                          "anyOf": [
                            {
                              "type": "array",
                              "items": {
                                "type": "string"
                              }
                            },
                            {
                              "type": "array",
                              "items": {
                                "type": "object",
                                "properties": {
                                  "target": {
                                    "type": "string",
                                    "minLength": 1
                                  },
                                  "description": {
                                    "type": "string"
                                  },
                                  "overwrite": {
                                    "type": "boolean"
                                  },
                                  "destructive": {
                                    "type": "boolean"
                                  },
                                  "idempotent": {
                                    "type": "boolean"
                                  },
                                  "idempotency_key": {
                                    "type": "string"
                                  },
                                  "idempotent_note": {
                                    "type": "string"
                                  }
                                },
                                "required": [
                                  "target"
                                ]
                              }
                            }
                          ]
                        },
                        "network": {
                          "anyOf": [
                            {
                              "type": "boolean"
                            },
                            {
                              "type": "object",
                              "properties": {
                                "description": {
                                  "type": "string"
                                },
                                "domains": {
                                  "type": "array",
                                  "items": {
                                    "type": "string"
                                  }
                                },
                                "requires_secrets": {
                                  "type": "array",
                                  "items": {
                                    "type": "string"
                                  }
                                },
                                "idempotent": {
                                  "type": "boolean"
                                },
                                "idempotency_key": {
                                  "type": "string"
                                },
                                "idempotent_note": {
                                  "type": "string"
                                }
                              }
                            }
                          ]
                        },
                        "execution_mode": {
                          "type": "string",
                          "enum": [
                            "normal",
                            "long-running",
                            "watch",
                            "interactive",
                            "background"
                          ]
                        },
                        "requires_confirmation": {
                          "type": "boolean"
                        },
                        "description": {
                          "type": "string"
                        },
                        "overwrites": {
                          "type": "boolean"
                        }
                      }
                    },
                    "repeatable": {
                      "type": "boolean"
                    },
                    "deprecated": {
                      "type": "object",
                      "properties": {
                        "since": {
                          "type": "string"
                        },
                        "message": {
                          "type": "string"
                        },
                        "alternative": {
                          "type": "string"
                        }
                      }
                    }
                  },
                  "required": [
                    "name"
                  ]
                },
                {
                  "type": "object",
                  "properties": {
                    "spellings": {
                      "type": "array",
                      "items": {
                        "type": "string"
                      }
                    }
                  },
                  "required": [
                    "spellings"
                  ]
                }
              ]
            }
          },
          "all_options": {
            "type": "array",
            "items": {
              "description": "An option of the document, with the spellings it is given on the command line (`--<name>`, and `--no-<name>` for a boolean whose default is true).",
              "allOf": [
                {
                  "type": "object",
                  "properties": {
                    "name": {
                      "type": "string",
                      "minLength": 1
                    },
                    "aliases": {
                      "type": "array",
                      "items": {
                        "type": "string"
                      }
                    },
                    "required": {
                      "type": "boolean"
                    },
                    "value_name": {
                      "type": "string"
                    },
                    "description": {
                      "type": "string"
                    },
                    "schema": {
                      "type": "object"
                    },
                    "file": {
                      "type": "object",
                      "properties": {
                        "mode": {
                          "type": "string",
                          "enum": [
                            "read",
                            "write",
                            "append",
                            "readWrite"
                          ]
                        },
                        "exists": {
                          "type": "boolean"
                        },
                        "media_type": {
                          "type": "string"
                        },
                        "encoding": {
                          "type": "string"
                        },
                        "schema": {
                          "type": "object"
                        },
                        "csv": {
                          "type": "object",
                          "properties": {
                            "delimiter": {
                              "type": "string"
                            },
                            "quote_char": {
                              "type": "string"
                            },
                            "header_rows": {
                              "type": "integer",
                              "minimum": -9007199254740991,
                              "maximum": 9007199254740991
                            },
                            "footer_rows": {
                              "type": "integer",
                              "minimum": -9007199254740991,
                              "maximum": 9007199254740991
                            }
                          }
                        }
                      },
                      "required": [
                        "mode"
                      ]
                    },
                    "effects": {
                      "type": "object",
                      "properties": {
                        "risk_level": {
                          "type": "string",
                          "enum": [
                            "low",
                            "medium",
                            "high",
                            "critical"
                          ]
                        },
                        "reads": {
                          "anyOf": [
                            {
                              "type": "array",
                              "items": {
                                "type": "string"
                              }
                            },
                            {
                              "type": "array",
                              "items": {
                                "type": "object",
                                "properties": {
                                  "target": {
                                    "type": "string",
                                    "minLength": 1
                                  },
                                  "description": {
                                    "type": "string"
                                  }
                                },
                                "required": [
                                  "target"
                                ]
                              }
                            }
                          ]
                        },
                        "writes": {
                          "anyOf": [
                            {
                              "type": "array",
                              "items": {
                                "type": "string"
                              }
                            },
                            {
                              "type": "array",
                              "items": {
                                "type": "object",
                                "properties": {
                                  "target": {
                                    "type": "string",
                                    "minLength": 1
                                  },
                                  "description": {
                                    "type": "string"
                                  },
                                  "overwrite": {
                                    "type": "boolean"
                                  },
                                  "destructive": {
                                    "type": "boolean"
                                  },
                                  "idempotent": {
                                    "type": "boolean"
                                  },
                                  "idempotency_key": {
                                    "type": "string"
                                  },
                                  "idempotent_note": {
                                    "type": "string"
                                  }
                                },
                                "required": [
                                  "target"
                                ]
                              }
                            }
                          ]
                        },
                        "network": {
                          "anyOf": [
                            {
                              "type": "boolean"
                            },
                            {
                              "type": "object",
                              "properties": {
                                "description": {
                                  "type": "string"
                                },
                                "domains": {
                                  "type": "array",
                                  "items": {
                                    "type": "string"
                                  }
                                },
                                "requires_secrets": {
                                  "type": "array",
                                  "items": {
                                    "type": "string"
                                  }
                                },
                                "idempotent": {
                                  "type": "boolean"
                                },
                                "idempotency_key": {
                                  "type": "string"
                                },
                                "idempotent_note": {
                                  "type": "string"
                                }
                              }
                            }
                          ]
                        },
                        "execution_mode": {
                          "type": "string",
                          "enum": [
                            "normal",
                            "long-running",
                            "watch",
                            "interactive",
                            "background"
                          ]
                        },
                        "requires_confirmation": {
                          "type": "boolean"
                        },
                        "description": {
                          "type": "string"
                        },
                        "overwrites": {
                          "type": "boolean"
                        }
                      }
                    },
                    "repeatable": {
                      "type": "boolean"
                    },
                    "deprecated": {
                      "type": "object",
                      "properties": {
                        "since": {
                          "type": "string"
                        },
                        "message": {
                          "type": "string"
                        },
                        "alternative": {
                          "type": "string"
                        }
                      }
                    }
                  },
                  "required": [
                    "name"
                  ]
                },
                {
                  "type": "object",
                  "properties": {
                    "spellings": {
                      "type": "array",
                      "items": {
                        "type": "string"
                      }
                    }
                  },
                  "required": [
                    "spellings"
                  ]
                }
              ]
            }
          },
          "effects": {
            "type": "object",
            "properties": {
              "risk_level": {
                "type": "string",
                "enum": [
                  "low",
                  "medium",
                  "high",
                  "critical"
                ]
              },
              "reads": {
                "anyOf": [
                  {
                    "type": "array",
                    "items": {
                      "type": "string"
                    }
                  },
                  {
                    "type": "array",
                    "items": {
                      "type": "object",
                      "properties": {
                        "target": {
                          "type": "string",
                          "minLength": 1
                        },
                        "description": {
                          "type": "string"
                        }
                      },
                      "required": [
                        "target"
                      ]
                    }
                  }
                ]
              },
              "writes": {
                "anyOf": [
                  {
                    "type": "array",
                    "items": {
                      "type": "string"
                    }
                  },
                  {
                    "type": "array",
                    "items": {
                      "type": "object",
                      "properties": {
                        "target": {
                          "type": "string",
                          "minLength": 1
                        },
                        "description": {
                          "type": "string"
                        },
                        "overwrite": {
                          "type": "boolean"
                        },
                        "destructive": {
                          "type": "boolean"
                        },
                        "idempotent": {
                          "type": "boolean"
                        },
                        "idempotency_key": {
                          "type": "string"
                        },
                        "idempotent_note": {
                          "type": "string"
                        }
                      },
                      "required": [
                        "target"
                      ]
                    }
                  }
                ]
              },
              "network": {
                "anyOf": [
                  {
                    "type": "boolean"
                  },
                  {
                    "type": "object",
                    "properties": {
                      "description": {
                        "type": "string"
                      },
                      "domains": {
                        "type": "array",
                        "items": {
                          "type": "string"
                        }
                      },
                      "requires_secrets": {
                        "type": "array",
                        "items": {
                          "type": "string"
                        }
                      },
                      "idempotent": {
                        "type": "boolean"
                      },
                      "idempotency_key": {
                        "type": "string"
                      },
                      "idempotent_note": {
                        "type": "string"
                      }
                    }
                  }
                ]
              },
              "execution_mode": {
                "type": "string",
                "enum": [
                  "normal",
                  "long-running",
                  "watch",
                  "interactive",
                  "background"
                ]
              },
              "requires_confirmation": {
                "type": "boolean"
              },
              "description": {
                "type": "string"
              },
              "overwrites": {
                "type": "boolean"
              }
            }
          },
          "constraints": {
            "type": "object",
            "properties": {
              "mutuallyExclusive": {
                "type": "array",
                "items": {
                  "type": "array",
                  "items": {
                    "type": "string"
                  }
                }
              },
              "requiredOneOf": {
                "type": "array",
                "items": {
                  "type": "string"
                }
              },
              "requiredTogether": {
                "type": "array",
                "items": {
                  "type": "array",
                  "items": {
                    "type": "string"
                  }
                }
              }
            }
          },
          "streams": {
            "type": "object",
            "properties": {
              "stdin": {
                "type": "object",
                "properties": {
                  "required": {
                    "type": "boolean"
                  },
                  "format": {
                    "type": "string",
                    "minLength": 1
                  },
                  "encoding": {
                    "type": "string"
                  },
                  "framing": {
                    "type": "object",
                    "properties": {
                      "type": {
                        "type": "string"
                      },
                      "delimiter": {
                        "type": "string"
                      }
                    },
                    "required": [
                      "type"
                    ]
                  },
                  "schema": {
                    "type": "object"
                  },
                  "item_schema": {
                    "type": "object"
                  },
                  "flush": {
                    "type": "object",
                    "properties": {
                      "policy": {
                        "type": "string"
                      }
                    },
                    "required": [
                      "policy"
                    ]
                  }
                },
                "required": [
                  "format"
                ]
              },
              "stdout": {
                "type": "object",
                "properties": {
                  "required": {
                    "type": "boolean"
                  },
                  "format": {
                    "type": "string",
                    "minLength": 1
                  },
                  "encoding": {
                    "type": "string"
                  },
                  "framing": {
                    "type": "object",
                    "properties": {
                      "type": {
                        "type": "string"
                      },
                      "delimiter": {
                        "type": "string"
                      }
                    },
                    "required": [
                      "type"
                    ]
                  },
                  "schema": {
                    "type": "object"
                  },
                  "item_schema": {
                    "type": "object"
                  },
                  "flush": {
                    "type": "object",
                    "properties": {
                      "policy": {
                        "type": "string"
                      }
                    },
                    "required": [
                      "policy"
                    ]
                  }
                },
                "required": [
                  "format"
                ]
              },
              "stderr": {
                "type": "object",
                "properties": {
                  "required": {
                    "type": "boolean"
                  },
                  "format": {
                    "type": "string",
                    "minLength": 1
                  },
                  "encoding": {
                    "type": "string"
                  },
                  "framing": {
                    "type": "object",
                    "properties": {
                      "type": {
                        "type": "string"
                      },
                      "delimiter": {
                        "type": "string"
                      }
                    },
                    "required": [
                      "type"
                    ]
                  },
                  "schema": {
                    "type": "object"
                  },
                  "item_schema": {
                    "type": "object"
                  },
                  "flush": {
                    "type": "object",
                    "properties": {
                      "policy": {
                        "type": "string"
                      }
                    },
                    "required": [
                      "policy"
                    ]
                  }
                },
                "required": [
                  "format"
                ]
              }
            }
          },
          "signals": {
            "type": "object",
            "additionalProperties": {
              "type": "object",
              "properties": {
                "description": {
                  "type": "string"
                }
              },
              "required": [
                "description"
              ]
            }
          },
          "exits": {
            "type": "array",
            "items": {
              "type": "object",
              "properties": {
                "exit_code": {
                  "type": "integer",
                  "minimum": -9007199254740991,
                  "maximum": 9007199254740991
                },
                "description": {
                  "type": "string"
                },
                "stdout": {
                  "type": "object",
                  "properties": {
                    "required": {
                      "type": "boolean"
                    },
                    "format": {
                      "type": "string",
                      "minLength": 1
                    },
                    "schema": {
                      "type": "object"
                    },
                    "examples": {
                      "type": "object",
                      "additionalProperties": {
                        "type": "object",
                        "properties": {
                          "value": {}
                        },
                        "required": [
                          "value"
                        ]
                      }
                    }
                  },
                  "required": [
                    "format"
                  ]
                },
                "stderr": {
                  "type": "object",
                  "properties": {
                    "required": {
                      "type": "boolean"
                    },
                    "format": {
                      "type": "string",
                      "minLength": 1
                    },
                    "schema": {
                      "type": "object"
                    },
                    "examples": {
                      "type": "object",
                      "additionalProperties": {
                        "type": "object",
                        "properties": {
                          "value": {}
                        },
                        "required": [
                          "value"
                        ]
                      }
                    }
                  },
                  "required": [
                    "format"
                  ]
                },
                "files": {
                  "type": "array",
                  "items": {
                    "type": "object",
                    "properties": {
                      "path": {
                        "type": "string",
                        "minLength": 1
                      },
                      "required": {
                        "type": "boolean"
                      },
                      "media_type": {
                        "type": "string"
                      },
                      "encoding": {
                        "type": "string"
                      },
                      "schema": {
                        "type": "object"
                      },
                      "description": {
                        "type": "string"
                      }
                    },
                    "required": [
                      "path"
                    ]
                  }
                }
              },
              "required": [
                "exit_code",
                "description"
              ]
            }
          },
          "examples": {
            "type": "array",
            "items": {
              "type": "object",
              "properties": {
                "name": {
                  "type": "string"
                },
                "description": {
                  "type": "string"
                },
                "command": {
                  "type": "string"
                },
                "args": {
                  "type": "object"
                },
                "options": {
                  "type": "object"
                },
                "expected_exit_code": {
                  "type": "integer",
                  "minimum": -9007199254740991,
                  "maximum": 9007199254740991
                }
              }
            }
          },
          "deprecated": {
            "type": "object",
            "properties": {
              "since": {
                "type": "string"
              },
              "message": {
                "type": "string"
              },
              "alternative": {
                "type": "string"
              }
            }
          },
          "extensions": {
            "type": "object"
          }
        },
        "required": [
          "id",
          "full_id",
          "path",
          "invocation",
          "summary",
          "arguments",
          "options",
          "all_options",
          "exits",
          "extensions"
        ]
      }
    },
    "groups": {
      "description": "Parent command-group metadata, keyed by dotted-path prefix (e.g. \"components\", \"a.b\").",
      "type": "object",
      "additionalProperties": {
        "type": "object",
        "properties": {
          "summary": {
            "type": "string"
          },
          "description": {
            "type": "string"
          }
        }
      }
    },
    "extensions": {
      "type": "object"
    }
  },
  "required": [
    "id",
    "executable",
    "global_options",
    "env",
    "commands",
    "groups",
    "extensions"
  ]
}
```

</details>

### NormalizedContext

Type: `object`

| Property | Type | Required | Description |
|---|---|---|---|
| `spec_version` | `string` | Yes |  |
| `info` | `object` | Yes |  |
| `info.title` | `string` | Yes |  |
| `info.version` | `string` | Yes |  |
| `info.description` | `string` | No |  |
| `info.license` | `object` | No |  |
| `info.license.name` | `string` | Yes |  |
| `info.contact` | `object` | No |  |
| `info.contact.name` | `string` | No |  |
| `info.contact.url` | `string` | No |  |
| `command_sets` | `object[]` | Yes |  |
| `command_sets[].id` | `string` | Yes |  |
| `command_sets[].executable` | `string` | Yes |  |
| `command_sets[].summary` | `string` | No |  |
| `command_sets[].description` | `string` | No |  |
| `command_sets[].global_options` | `any[]` | Yes |  |
| `command_sets[].env` | `Record<string, any>` | Yes |  |
| `command_sets[].commands` | `object[]` | Yes |  |
| `command_sets[].commands[].id` | `string` | Yes |  |
| `command_sets[].commands[].full_id` | `string` | Yes |  |
| `command_sets[].commands[].path` | `string[]` | Yes |  |
| `command_sets[].commands[].invocation` | `string` | Yes |  |
| `command_sets[].commands[].summary` | `string` | Yes |  |
| `command_sets[].commands[].description` | `string` | No |  |
| `command_sets[].commands[].usage` | `string[]` | No |  |
| `command_sets[].commands[].arguments` | `object[]` | Yes |  |
| `command_sets[].commands[].arguments[].name` | `string` | Yes |  |
| `command_sets[].commands[].arguments[].index` | `integer (min: 0, max: 9007199254740991)` | No |  |
| `command_sets[].commands[].arguments[].required` | `boolean` | No |  |
| `command_sets[].commands[].arguments[].description` | `string` | No |  |
| `command_sets[].commands[].arguments[].schema` | `object` | No |  |
| `command_sets[].commands[].arguments[].file` | `object` | No |  |
| `command_sets[].commands[].arguments[].file.mode` | `"read" \| "write" \| "append" \| "readWrite"` | Yes |  |
| `command_sets[].commands[].arguments[].file.exists` | `boolean` | No |  |
| `command_sets[].commands[].arguments[].file.media_type` | `string` | No |  |
| `command_sets[].commands[].arguments[].file.encoding` | `string` | No |  |
| `command_sets[].commands[].arguments[].file.schema` | `object` | No |  |
| `command_sets[].commands[].arguments[].file.csv` | `object` | No |  |
| `command_sets[].commands[].arguments[].file.csv.delimiter` | `string` | No |  |
| `command_sets[].commands[].arguments[].file.csv.quote_char` | `string` | No |  |
| `command_sets[].commands[].arguments[].file.csv.header_rows` | `integer (min: -9007199254740991, max: 9007199254740991)` | No |  |
| `command_sets[].commands[].arguments[].file.csv.footer_rows` | `integer (min: -9007199254740991, max: 9007199254740991)` | No |  |
| `command_sets[].commands[].arguments[].variadic` | `boolean` | No |  |
| `command_sets[].commands[].options` | `any[]` | Yes |  |
| `command_sets[].commands[].all_options` | `any[]` | Yes |  |
| `command_sets[].commands[].effects` | `object` | No |  |
| `command_sets[].commands[].effects.risk_level` | `"low" \| "medium" \| "high" \| "critical"` | No |  |
| `command_sets[].commands[].effects.reads` | `any` | No |  |
| `command_sets[].commands[].effects.writes` | `any` | No |  |
| `command_sets[].commands[].effects.network` | `any` | No |  |
| `command_sets[].commands[].effects.execution_mode` | `"normal" \| "long-running" \| "watch" \| "interactive" \| "background"` | No |  |
| `command_sets[].commands[].effects.requires_confirmation` | `boolean` | No |  |
| `command_sets[].commands[].effects.description` | `string` | No |  |
| `command_sets[].commands[].effects.overwrites` | `boolean` | No |  |
| `command_sets[].commands[].constraints` | `object` | No |  |
| `command_sets[].commands[].constraints.mutuallyExclusive` | `string[][]` | No |  |
| `command_sets[].commands[].constraints.requiredOneOf` | `string[]` | No |  |
| `command_sets[].commands[].constraints.requiredTogether` | `string[][]` | No |  |
| `command_sets[].commands[].streams` | `object` | No |  |
| `command_sets[].commands[].streams.stdin` | `object` | No |  |
| `command_sets[].commands[].streams.stdin.required` | `boolean` | No |  |
| `command_sets[].commands[].streams.stdin.format` | `string` | Yes |  |
| `command_sets[].commands[].streams.stdin.encoding` | `string` | No |  |
| `command_sets[].commands[].streams.stdin.framing` | `object` | No |  |
| `command_sets[].commands[].streams.stdin.framing.type` | `string` | Yes |  |
| `command_sets[].commands[].streams.stdin.framing.delimiter` | `string` | No |  |
| `command_sets[].commands[].streams.stdin.schema` | `object` | No |  |
| `command_sets[].commands[].streams.stdin.item_schema` | `object` | No |  |
| `command_sets[].commands[].streams.stdin.flush` | `object` | No |  |
| `command_sets[].commands[].streams.stdin.flush.policy` | `string` | Yes |  |
| `command_sets[].commands[].streams.stdout` | `object` | No |  |
| `command_sets[].commands[].streams.stdout.required` | `boolean` | No |  |
| `command_sets[].commands[].streams.stdout.format` | `string` | Yes |  |
| `command_sets[].commands[].streams.stdout.encoding` | `string` | No |  |
| `command_sets[].commands[].streams.stdout.framing` | `object` | No |  |
| `command_sets[].commands[].streams.stdout.framing.type` | `string` | Yes |  |
| `command_sets[].commands[].streams.stdout.framing.delimiter` | `string` | No |  |
| `command_sets[].commands[].streams.stdout.schema` | `object` | No |  |
| `command_sets[].commands[].streams.stdout.item_schema` | `object` | No |  |
| `command_sets[].commands[].streams.stdout.flush` | `object` | No |  |
| `command_sets[].commands[].streams.stdout.flush.policy` | `string` | Yes |  |
| `command_sets[].commands[].streams.stderr` | `object` | No |  |
| `command_sets[].commands[].streams.stderr.required` | `boolean` | No |  |
| `command_sets[].commands[].streams.stderr.format` | `string` | Yes |  |
| `command_sets[].commands[].streams.stderr.encoding` | `string` | No |  |
| `command_sets[].commands[].streams.stderr.framing` | `object` | No |  |
| `command_sets[].commands[].streams.stderr.framing.type` | `string` | Yes |  |
| `command_sets[].commands[].streams.stderr.framing.delimiter` | `string` | No |  |
| `command_sets[].commands[].streams.stderr.schema` | `object` | No |  |
| `command_sets[].commands[].streams.stderr.item_schema` | `object` | No |  |
| `command_sets[].commands[].streams.stderr.flush` | `object` | No |  |
| `command_sets[].commands[].streams.stderr.flush.policy` | `string` | Yes |  |
| `command_sets[].commands[].signals` | `Record<string, any>` | No |  |
| `command_sets[].commands[].exits` | `object[]` | Yes |  |
| `command_sets[].commands[].exits[].exit_code` | `integer (min: -9007199254740991, max: 9007199254740991)` | Yes |  |
| `command_sets[].commands[].exits[].description` | `string` | Yes |  |
| `command_sets[].commands[].exits[].stdout` | `object` | No |  |
| `command_sets[].commands[].exits[].stdout.required` | `boolean` | No |  |
| `command_sets[].commands[].exits[].stdout.format` | `string` | Yes |  |
| `command_sets[].commands[].exits[].stdout.schema` | `object` | No |  |
| `command_sets[].commands[].exits[].stdout.examples` | `Record<string, any>` | No |  |
| `command_sets[].commands[].exits[].stderr` | `object` | No |  |
| `command_sets[].commands[].exits[].stderr.required` | `boolean` | No |  |
| `command_sets[].commands[].exits[].stderr.format` | `string` | Yes |  |
| `command_sets[].commands[].exits[].stderr.schema` | `object` | No |  |
| `command_sets[].commands[].exits[].stderr.examples` | `Record<string, any>` | No |  |
| `command_sets[].commands[].exits[].files` | `object[]` | No |  |
| `command_sets[].commands[].exits[].files[].path` | `string` | Yes |  |
| `command_sets[].commands[].exits[].files[].required` | `boolean` | No |  |
| `command_sets[].commands[].exits[].files[].media_type` | `string` | No |  |
| `command_sets[].commands[].exits[].files[].encoding` | `string` | No |  |
| `command_sets[].commands[].exits[].files[].schema` | `object` | No |  |
| `command_sets[].commands[].exits[].files[].description` | `string` | No |  |
| `command_sets[].commands[].examples` | `object[]` | No |  |
| `command_sets[].commands[].examples[].name` | `string` | No |  |
| `command_sets[].commands[].examples[].description` | `string` | No |  |
| `command_sets[].commands[].examples[].command` | `string` | No |  |
| `command_sets[].commands[].examples[].args` | `object` | No |  |
| `command_sets[].commands[].examples[].options` | `object` | No |  |
| `command_sets[].commands[].examples[].expected_exit_code` | `integer (min: -9007199254740991, max: 9007199254740991)` | No |  |
| `command_sets[].commands[].deprecated` | `object` | No |  |
| `command_sets[].commands[].deprecated.since` | `string` | No |  |
| `command_sets[].commands[].deprecated.message` | `string` | No |  |
| `command_sets[].commands[].deprecated.alternative` | `string` | No |  |
| `command_sets[].commands[].extensions` | `object` | Yes |  |
| `command_sets[].groups` | `Record<string, any>` | Yes | Parent command-group metadata, keyed by dotted-path prefix (e.g. "components", "a.b"). |
| `command_sets[].extensions` | `object` | Yes |  |
| `components` | `object` | Yes |  |
| `components.schemas` | `Record<string, any>` | No |  |
| `components.examples` | `object` | No |  |
| `components.exits` | `Record<string, any>` | No |  |
| `components.stream_items` | `object` | No |  |
| `components.file_schemas` | `object` | No |  |

<details>
<summary>JSON Schema</summary>

```json
{
  "type": "object",
  "properties": {
    "spec_version": {
      "type": "string"
    },
    "info": {
      "type": "object",
      "properties": {
        "title": {
          "type": "string",
          "minLength": 1
        },
        "version": {
          "type": "string",
          "minLength": 1
        },
        "description": {
          "type": "string"
        },
        "license": {
          "type": "object",
          "properties": {
            "name": {
              "type": "string"
            }
          },
          "required": [
            "name"
          ]
        },
        "contact": {
          "type": "object",
          "properties": {
            "name": {
              "type": "string"
            },
            "url": {
              "type": "string"
            }
          }
        }
      },
      "required": [
        "title",
        "version"
      ]
    },
    "command_sets": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "id": {
            "type": "string"
          },
          "executable": {
            "type": "string"
          },
          "summary": {
            "type": "string"
          },
          "description": {
            "type": "string"
          },
          "global_options": {
            "type": "array",
            "items": {
              "description": "An option of the document, with the spellings it is given on the command line (`--<name>`, and `--no-<name>` for a boolean whose default is true).",
              "allOf": [
                {
                  "type": "object",
                  "properties": {
                    "name": {
                      "type": "string",
                      "minLength": 1
                    },
                    "aliases": {
                      "type": "array",
                      "items": {
                        "type": "string"
                      }
                    },
                    "required": {
                      "type": "boolean"
                    },
                    "value_name": {
                      "type": "string"
                    },
                    "description": {
                      "type": "string"
                    },
                    "schema": {
                      "type": "object"
                    },
                    "file": {
                      "type": "object",
                      "properties": {
                        "mode": {
                          "type": "string",
                          "enum": [
                            "read",
                            "write",
                            "append",
                            "readWrite"
                          ]
                        },
                        "exists": {
                          "type": "boolean"
                        },
                        "media_type": {
                          "type": "string"
                        },
                        "encoding": {
                          "type": "string"
                        },
                        "schema": {
                          "type": "object"
                        },
                        "csv": {
                          "type": "object",
                          "properties": {
                            "delimiter": {
                              "type": "string"
                            },
                            "quote_char": {
                              "type": "string"
                            },
                            "header_rows": {
                              "type": "integer",
                              "minimum": -9007199254740991,
                              "maximum": 9007199254740991
                            },
                            "footer_rows": {
                              "type": "integer",
                              "minimum": -9007199254740991,
                              "maximum": 9007199254740991
                            }
                          }
                        }
                      },
                      "required": [
                        "mode"
                      ]
                    },
                    "effects": {
                      "type": "object",
                      "properties": {
                        "risk_level": {
                          "type": "string",
                          "enum": [
                            "low",
                            "medium",
                            "high",
                            "critical"
                          ]
                        },
                        "reads": {
                          "anyOf": [
                            {
                              "type": "array",
                              "items": {
                                "type": "string"
                              }
                            },
                            {
                              "type": "array",
                              "items": {
                                "type": "object",
                                "properties": {
                                  "target": {
                                    "type": "string",
                                    "minLength": 1
                                  },
                                  "description": {
                                    "type": "string"
                                  }
                                },
                                "required": [
                                  "target"
                                ]
                              }
                            }
                          ]
                        },
                        "writes": {
                          "anyOf": [
                            {
                              "type": "array",
                              "items": {
                                "type": "string"
                              }
                            },
                            {
                              "type": "array",
                              "items": {
                                "type": "object",
                                "properties": {
                                  "target": {
                                    "type": "string",
                                    "minLength": 1
                                  },
                                  "description": {
                                    "type": "string"
                                  },
                                  "overwrite": {
                                    "type": "boolean"
                                  },
                                  "destructive": {
                                    "type": "boolean"
                                  },
                                  "idempotent": {
                                    "type": "boolean"
                                  },
                                  "idempotency_key": {
                                    "type": "string"
                                  },
                                  "idempotent_note": {
                                    "type": "string"
                                  }
                                },
                                "required": [
                                  "target"
                                ]
                              }
                            }
                          ]
                        },
                        "network": {
                          "anyOf": [
                            {
                              "type": "boolean"
                            },
                            {
                              "type": "object",
                              "properties": {
                                "description": {
                                  "type": "string"
                                },
                                "domains": {
                                  "type": "array",
                                  "items": {
                                    "type": "string"
                                  }
                                },
                                "requires_secrets": {
                                  "type": "array",
                                  "items": {
                                    "type": "string"
                                  }
                                },
                                "idempotent": {
                                  "type": "boolean"
                                },
                                "idempotency_key": {
                                  "type": "string"
                                },
                                "idempotent_note": {
                                  "type": "string"
                                }
                              }
                            }
                          ]
                        },
                        "execution_mode": {
                          "type": "string",
                          "enum": [
                            "normal",
                            "long-running",
                            "watch",
                            "interactive",
                            "background"
                          ]
                        },
                        "requires_confirmation": {
                          "type": "boolean"
                        },
                        "description": {
                          "type": "string"
                        },
                        "overwrites": {
                          "type": "boolean"
                        }
                      }
                    },
                    "repeatable": {
                      "type": "boolean"
                    },
                    "deprecated": {
                      "type": "object",
                      "properties": {
                        "since": {
                          "type": "string"
                        },
                        "message": {
                          "type": "string"
                        },
                        "alternative": {
                          "type": "string"
                        }
                      }
                    }
                  },
                  "required": [
                    "name"
                  ]
                },
                {
                  "type": "object",
                  "properties": {
                    "spellings": {
                      "type": "array",
                      "items": {
                        "type": "string"
                      }
                    }
                  },
                  "required": [
                    "spellings"
                  ]
                }
              ]
            }
          },
          "env": {
            "type": "object",
            "additionalProperties": {
              "type": "object",
              "properties": {
                "description": {
                  "type": "string"
                },
                "schema": {
                  "type": "object"
                },
                "required": {
                  "type": "boolean"
                },
                "sensitive": {
                  "type": "boolean"
                }
              }
            }
          },
          "commands": {
            "type": "array",
            "items": {
              "type": "object",
              "properties": {
                "id": {
                  "type": "string"
                },
                "full_id": {
                  "type": "string"
                },
                "path": {
                  "type": "array",
                  "items": {
                    "type": "string"
                  }
                },
                "invocation": {
                  "type": "string"
                },
                "summary": {
                  "type": "string"
                },
                "description": {
                  "type": "string"
                },
                "usage": {
                  "type": "array",
                  "items": {
                    "type": "string"
                  }
                },
                "arguments": {
                  "type": "array",
                  "items": {
                    "type": "object",
                    "properties": {
                      "name": {
                        "type": "string",
                        "minLength": 1
                      },
                      "index": {
                        "type": "integer",
                        "minimum": 0,
                        "maximum": 9007199254740991
                      },
                      "required": {
                        "type": "boolean"
                      },
                      "description": {
                        "type": "string"
                      },
                      "schema": {
                        "type": "object"
                      },
                      "file": {
                        "type": "object",
                        "properties": {
                          "mode": {
                            "type": "string",
                            "enum": [
                              "read",
                              "write",
                              "append",
                              "readWrite"
                            ]
                          },
                          "exists": {
                            "type": "boolean"
                          },
                          "media_type": {
                            "type": "string"
                          },
                          "encoding": {
                            "type": "string"
                          },
                          "schema": {
                            "type": "object"
                          },
                          "csv": {
                            "type": "object",
                            "properties": {
                              "delimiter": {
                                "type": "string"
                              },
                              "quote_char": {
                                "type": "string"
                              },
                              "header_rows": {
                                "type": "integer",
                                "minimum": -9007199254740991,
                                "maximum": 9007199254740991
                              },
                              "footer_rows": {
                                "type": "integer",
                                "minimum": -9007199254740991,
                                "maximum": 9007199254740991
                              }
                            }
                          }
                        },
                        "required": [
                          "mode"
                        ]
                      },
                      "variadic": {
                        "type": "boolean"
                      }
                    },
                    "required": [
                      "name"
                    ]
                  }
                },
                "options": {
                  "type": "array",
                  "items": {
                    "description": "An option of the document, with the spellings it is given on the command line (`--<name>`, and `--no-<name>` for a boolean whose default is true).",
                    "allOf": [
                      {
                        "type": "object",
                        "properties": {
                          "name": {
                            "type": "string",
                            "minLength": 1
                          },
                          "aliases": {
                            "type": "array",
                            "items": {
                              "type": "string"
                            }
                          },
                          "required": {
                            "type": "boolean"
                          },
                          "value_name": {
                            "type": "string"
                          },
                          "description": {
                            "type": "string"
                          },
                          "schema": {
                            "type": "object"
                          },
                          "file": {
                            "type": "object",
                            "properties": {
                              "mode": {
                                "type": "string",
                                "enum": [
                                  "read",
                                  "write",
                                  "append",
                                  "readWrite"
                                ]
                              },
                              "exists": {
                                "type": "boolean"
                              },
                              "media_type": {
                                "type": "string"
                              },
                              "encoding": {
                                "type": "string"
                              },
                              "schema": {
                                "type": "object"
                              },
                              "csv": {
                                "type": "object",
                                "properties": {
                                  "delimiter": {
                                    "type": "string"
                                  },
                                  "quote_char": {
                                    "type": "string"
                                  },
                                  "header_rows": {
                                    "type": "integer",
                                    "minimum": -9007199254740991,
                                    "maximum": 9007199254740991
                                  },
                                  "footer_rows": {
                                    "type": "integer",
                                    "minimum": -9007199254740991,
                                    "maximum": 9007199254740991
                                  }
                                }
                              }
                            },
                            "required": [
                              "mode"
                            ]
                          },
                          "effects": {
                            "type": "object",
                            "properties": {
                              "risk_level": {
                                "type": "string",
                                "enum": [
                                  "low",
                                  "medium",
                                  "high",
                                  "critical"
                                ]
                              },
                              "reads": {
                                "anyOf": [
                                  {
                                    "type": "array",
                                    "items": {
                                      "type": "string"
                                    }
                                  },
                                  {
                                    "type": "array",
                                    "items": {
                                      "type": "object",
                                      "properties": {
                                        "target": {
                                          "type": "string",
                                          "minLength": 1
                                        },
                                        "description": {
                                          "type": "string"
                                        }
                                      },
                                      "required": [
                                        "target"
                                      ]
                                    }
                                  }
                                ]
                              },
                              "writes": {
                                "anyOf": [
                                  {
                                    "type": "array",
                                    "items": {
                                      "type": "string"
                                    }
                                  },
                                  {
                                    "type": "array",
                                    "items": {
                                      "type": "object",
                                      "properties": {
                                        "target": {
                                          "type": "string",
                                          "minLength": 1
                                        },
                                        "description": {
                                          "type": "string"
                                        },
                                        "overwrite": {
                                          "type": "boolean"
                                        },
                                        "destructive": {
                                          "type": "boolean"
                                        },
                                        "idempotent": {
                                          "type": "boolean"
                                        },
                                        "idempotency_key": {
                                          "type": "string"
                                        },
                                        "idempotent_note": {
                                          "type": "string"
                                        }
                                      },
                                      "required": [
                                        "target"
                                      ]
                                    }
                                  }
                                ]
                              },
                              "network": {
                                "anyOf": [
                                  {
                                    "type": "boolean"
                                  },
                                  {
                                    "type": "object",
                                    "properties": {
                                      "description": {
                                        "type": "string"
                                      },
                                      "domains": {
                                        "type": "array",
                                        "items": {
                                          "type": "string"
                                        }
                                      },
                                      "requires_secrets": {
                                        "type": "array",
                                        "items": {
                                          "type": "string"
                                        }
                                      },
                                      "idempotent": {
                                        "type": "boolean"
                                      },
                                      "idempotency_key": {
                                        "type": "string"
                                      },
                                      "idempotent_note": {
                                        "type": "string"
                                      }
                                    }
                                  }
                                ]
                              },
                              "execution_mode": {
                                "type": "string",
                                "enum": [
                                  "normal",
                                  "long-running",
                                  "watch",
                                  "interactive",
                                  "background"
                                ]
                              },
                              "requires_confirmation": {
                                "type": "boolean"
                              },
                              "description": {
                                "type": "string"
                              },
                              "overwrites": {
                                "type": "boolean"
                              }
                            }
                          },
                          "repeatable": {
                            "type": "boolean"
                          },
                          "deprecated": {
                            "type": "object",
                            "properties": {
                              "since": {
                                "type": "string"
                              },
                              "message": {
                                "type": "string"
                              },
                              "alternative": {
                                "type": "string"
                              }
                            }
                          }
                        },
                        "required": [
                          "name"
                        ]
                      },
                      {
                        "type": "object",
                        "properties": {
                          "spellings": {
                            "type": "array",
                            "items": {
                              "type": "string"
                            }
                          }
                        },
                        "required": [
                          "spellings"
                        ]
                      }
                    ]
                  }
                },
                "all_options": {
                  "type": "array",
                  "items": {
                    "description": "An option of the document, with the spellings it is given on the command line (`--<name>`, and `--no-<name>` for a boolean whose default is true).",
                    "allOf": [
                      {
                        "type": "object",
                        "properties": {
                          "name": {
                            "type": "string",
                            "minLength": 1
                          },
                          "aliases": {
                            "type": "array",
                            "items": {
                              "type": "string"
                            }
                          },
                          "required": {
                            "type": "boolean"
                          },
                          "value_name": {
                            "type": "string"
                          },
                          "description": {
                            "type": "string"
                          },
                          "schema": {
                            "type": "object"
                          },
                          "file": {
                            "type": "object",
                            "properties": {
                              "mode": {
                                "type": "string",
                                "enum": [
                                  "read",
                                  "write",
                                  "append",
                                  "readWrite"
                                ]
                              },
                              "exists": {
                                "type": "boolean"
                              },
                              "media_type": {
                                "type": "string"
                              },
                              "encoding": {
                                "type": "string"
                              },
                              "schema": {
                                "type": "object"
                              },
                              "csv": {
                                "type": "object",
                                "properties": {
                                  "delimiter": {
                                    "type": "string"
                                  },
                                  "quote_char": {
                                    "type": "string"
                                  },
                                  "header_rows": {
                                    "type": "integer",
                                    "minimum": -9007199254740991,
                                    "maximum": 9007199254740991
                                  },
                                  "footer_rows": {
                                    "type": "integer",
                                    "minimum": -9007199254740991,
                                    "maximum": 9007199254740991
                                  }
                                }
                              }
                            },
                            "required": [
                              "mode"
                            ]
                          },
                          "effects": {
                            "type": "object",
                            "properties": {
                              "risk_level": {
                                "type": "string",
                                "enum": [
                                  "low",
                                  "medium",
                                  "high",
                                  "critical"
                                ]
                              },
                              "reads": {
                                "anyOf": [
                                  {
                                    "type": "array",
                                    "items": {
                                      "type": "string"
                                    }
                                  },
                                  {
                                    "type": "array",
                                    "items": {
                                      "type": "object",
                                      "properties": {
                                        "target": {
                                          "type": "string",
                                          "minLength": 1
                                        },
                                        "description": {
                                          "type": "string"
                                        }
                                      },
                                      "required": [
                                        "target"
                                      ]
                                    }
                                  }
                                ]
                              },
                              "writes": {
                                "anyOf": [
                                  {
                                    "type": "array",
                                    "items": {
                                      "type": "string"
                                    }
                                  },
                                  {
                                    "type": "array",
                                    "items": {
                                      "type": "object",
                                      "properties": {
                                        "target": {
                                          "type": "string",
                                          "minLength": 1
                                        },
                                        "description": {
                                          "type": "string"
                                        },
                                        "overwrite": {
                                          "type": "boolean"
                                        },
                                        "destructive": {
                                          "type": "boolean"
                                        },
                                        "idempotent": {
                                          "type": "boolean"
                                        },
                                        "idempotency_key": {
                                          "type": "string"
                                        },
                                        "idempotent_note": {
                                          "type": "string"
                                        }
                                      },
                                      "required": [
                                        "target"
                                      ]
                                    }
                                  }
                                ]
                              },
                              "network": {
                                "anyOf": [
                                  {
                                    "type": "boolean"
                                  },
                                  {
                                    "type": "object",
                                    "properties": {
                                      "description": {
                                        "type": "string"
                                      },
                                      "domains": {
                                        "type": "array",
                                        "items": {
                                          "type": "string"
                                        }
                                      },
                                      "requires_secrets": {
                                        "type": "array",
                                        "items": {
                                          "type": "string"
                                        }
                                      },
                                      "idempotent": {
                                        "type": "boolean"
                                      },
                                      "idempotency_key": {
                                        "type": "string"
                                      },
                                      "idempotent_note": {
                                        "type": "string"
                                      }
                                    }
                                  }
                                ]
                              },
                              "execution_mode": {
                                "type": "string",
                                "enum": [
                                  "normal",
                                  "long-running",
                                  "watch",
                                  "interactive",
                                  "background"
                                ]
                              },
                              "requires_confirmation": {
                                "type": "boolean"
                              },
                              "description": {
                                "type": "string"
                              },
                              "overwrites": {
                                "type": "boolean"
                              }
                            }
                          },
                          "repeatable": {
                            "type": "boolean"
                          },
                          "deprecated": {
                            "type": "object",
                            "properties": {
                              "since": {
                                "type": "string"
                              },
                              "message": {
                                "type": "string"
                              },
                              "alternative": {
                                "type": "string"
                              }
                            }
                          }
                        },
                        "required": [
                          "name"
                        ]
                      },
                      {
                        "type": "object",
                        "properties": {
                          "spellings": {
                            "type": "array",
                            "items": {
                              "type": "string"
                            }
                          }
                        },
                        "required": [
                          "spellings"
                        ]
                      }
                    ]
                  }
                },
                "effects": {
                  "type": "object",
                  "properties": {
                    "risk_level": {
                      "type": "string",
                      "enum": [
                        "low",
                        "medium",
                        "high",
                        "critical"
                      ]
                    },
                    "reads": {
                      "anyOf": [
                        {
                          "type": "array",
                          "items": {
                            "type": "string"
                          }
                        },
                        {
                          "type": "array",
                          "items": {
                            "type": "object",
                            "properties": {
                              "target": {
                                "type": "string",
                                "minLength": 1
                              },
                              "description": {
                                "type": "string"
                              }
                            },
                            "required": [
                              "target"
                            ]
                          }
                        }
                      ]
                    },
                    "writes": {
                      "anyOf": [
                        {
                          "type": "array",
                          "items": {
                            "type": "string"
                          }
                        },
                        {
                          "type": "array",
                          "items": {
                            "type": "object",
                            "properties": {
                              "target": {
                                "type": "string",
                                "minLength": 1
                              },
                              "description": {
                                "type": "string"
                              },
                              "overwrite": {
                                "type": "boolean"
                              },
                              "destructive": {
                                "type": "boolean"
                              },
                              "idempotent": {
                                "type": "boolean"
                              },
                              "idempotency_key": {
                                "type": "string"
                              },
                              "idempotent_note": {
                                "type": "string"
                              }
                            },
                            "required": [
                              "target"
                            ]
                          }
                        }
                      ]
                    },
                    "network": {
                      "anyOf": [
                        {
                          "type": "boolean"
                        },
                        {
                          "type": "object",
                          "properties": {
                            "description": {
                              "type": "string"
                            },
                            "domains": {
                              "type": "array",
                              "items": {
                                "type": "string"
                              }
                            },
                            "requires_secrets": {
                              "type": "array",
                              "items": {
                                "type": "string"
                              }
                            },
                            "idempotent": {
                              "type": "boolean"
                            },
                            "idempotency_key": {
                              "type": "string"
                            },
                            "idempotent_note": {
                              "type": "string"
                            }
                          }
                        }
                      ]
                    },
                    "execution_mode": {
                      "type": "string",
                      "enum": [
                        "normal",
                        "long-running",
                        "watch",
                        "interactive",
                        "background"
                      ]
                    },
                    "requires_confirmation": {
                      "type": "boolean"
                    },
                    "description": {
                      "type": "string"
                    },
                    "overwrites": {
                      "type": "boolean"
                    }
                  }
                },
                "constraints": {
                  "type": "object",
                  "properties": {
                    "mutuallyExclusive": {
                      "type": "array",
                      "items": {
                        "type": "array",
                        "items": {
                          "type": "string"
                        }
                      }
                    },
                    "requiredOneOf": {
                      "type": "array",
                      "items": {
                        "type": "string"
                      }
                    },
                    "requiredTogether": {
                      "type": "array",
                      "items": {
                        "type": "array",
                        "items": {
                          "type": "string"
                        }
                      }
                    }
                  }
                },
                "streams": {
                  "type": "object",
                  "properties": {
                    "stdin": {
                      "type": "object",
                      "properties": {
                        "required": {
                          "type": "boolean"
                        },
                        "format": {
                          "type": "string",
                          "minLength": 1
                        },
                        "encoding": {
                          "type": "string"
                        },
                        "framing": {
                          "type": "object",
                          "properties": {
                            "type": {
                              "type": "string"
                            },
                            "delimiter": {
                              "type": "string"
                            }
                          },
                          "required": [
                            "type"
                          ]
                        },
                        "schema": {
                          "type": "object"
                        },
                        "item_schema": {
                          "type": "object"
                        },
                        "flush": {
                          "type": "object",
                          "properties": {
                            "policy": {
                              "type": "string"
                            }
                          },
                          "required": [
                            "policy"
                          ]
                        }
                      },
                      "required": [
                        "format"
                      ]
                    },
                    "stdout": {
                      "type": "object",
                      "properties": {
                        "required": {
                          "type": "boolean"
                        },
                        "format": {
                          "type": "string",
                          "minLength": 1
                        },
                        "encoding": {
                          "type": "string"
                        },
                        "framing": {
                          "type": "object",
                          "properties": {
                            "type": {
                              "type": "string"
                            },
                            "delimiter": {
                              "type": "string"
                            }
                          },
                          "required": [
                            "type"
                          ]
                        },
                        "schema": {
                          "type": "object"
                        },
                        "item_schema": {
                          "type": "object"
                        },
                        "flush": {
                          "type": "object",
                          "properties": {
                            "policy": {
                              "type": "string"
                            }
                          },
                          "required": [
                            "policy"
                          ]
                        }
                      },
                      "required": [
                        "format"
                      ]
                    },
                    "stderr": {
                      "type": "object",
                      "properties": {
                        "required": {
                          "type": "boolean"
                        },
                        "format": {
                          "type": "string",
                          "minLength": 1
                        },
                        "encoding": {
                          "type": "string"
                        },
                        "framing": {
                          "type": "object",
                          "properties": {
                            "type": {
                              "type": "string"
                            },
                            "delimiter": {
                              "type": "string"
                            }
                          },
                          "required": [
                            "type"
                          ]
                        },
                        "schema": {
                          "type": "object"
                        },
                        "item_schema": {
                          "type": "object"
                        },
                        "flush": {
                          "type": "object",
                          "properties": {
                            "policy": {
                              "type": "string"
                            }
                          },
                          "required": [
                            "policy"
                          ]
                        }
                      },
                      "required": [
                        "format"
                      ]
                    }
                  }
                },
                "signals": {
                  "type": "object",
                  "additionalProperties": {
                    "type": "object",
                    "properties": {
                      "description": {
                        "type": "string"
                      }
                    },
                    "required": [
                      "description"
                    ]
                  }
                },
                "exits": {
                  "type": "array",
                  "items": {
                    "type": "object",
                    "properties": {
                      "exit_code": {
                        "type": "integer",
                        "minimum": -9007199254740991,
                        "maximum": 9007199254740991
                      },
                      "description": {
                        "type": "string"
                      },
                      "stdout": {
                        "type": "object",
                        "properties": {
                          "required": {
                            "type": "boolean"
                          },
                          "format": {
                            "type": "string",
                            "minLength": 1
                          },
                          "schema": {
                            "type": "object"
                          },
                          "examples": {
                            "type": "object",
                            "additionalProperties": {
                              "type": "object",
                              "properties": {
                                "value": {}
                              },
                              "required": [
                                "value"
                              ]
                            }
                          }
                        },
                        "required": [
                          "format"
                        ]
                      },
                      "stderr": {
                        "type": "object",
                        "properties": {
                          "required": {
                            "type": "boolean"
                          },
                          "format": {
                            "type": "string",
                            "minLength": 1
                          },
                          "schema": {
                            "type": "object"
                          },
                          "examples": {
                            "type": "object",
                            "additionalProperties": {
                              "type": "object",
                              "properties": {
                                "value": {}
                              },
                              "required": [
                                "value"
                              ]
                            }
                          }
                        },
                        "required": [
                          "format"
                        ]
                      },
                      "files": {
                        "type": "array",
                        "items": {
                          "type": "object",
                          "properties": {
                            "path": {
                              "type": "string",
                              "minLength": 1
                            },
                            "required": {
                              "type": "boolean"
                            },
                            "media_type": {
                              "type": "string"
                            },
                            "encoding": {
                              "type": "string"
                            },
                            "schema": {
                              "type": "object"
                            },
                            "description": {
                              "type": "string"
                            }
                          },
                          "required": [
                            "path"
                          ]
                        }
                      }
                    },
                    "required": [
                      "exit_code",
                      "description"
                    ]
                  }
                },
                "examples": {
                  "type": "array",
                  "items": {
                    "type": "object",
                    "properties": {
                      "name": {
                        "type": "string"
                      },
                      "description": {
                        "type": "string"
                      },
                      "command": {
                        "type": "string"
                      },
                      "args": {
                        "type": "object"
                      },
                      "options": {
                        "type": "object"
                      },
                      "expected_exit_code": {
                        "type": "integer",
                        "minimum": -9007199254740991,
                        "maximum": 9007199254740991
                      }
                    }
                  }
                },
                "deprecated": {
                  "type": "object",
                  "properties": {
                    "since": {
                      "type": "string"
                    },
                    "message": {
                      "type": "string"
                    },
                    "alternative": {
                      "type": "string"
                    }
                  }
                },
                "extensions": {
                  "type": "object"
                }
              },
              "required": [
                "id",
                "full_id",
                "path",
                "invocation",
                "summary",
                "arguments",
                "options",
                "all_options",
                "exits",
                "extensions"
              ]
            }
          },
          "groups": {
            "description": "Parent command-group metadata, keyed by dotted-path prefix (e.g. \"components\", \"a.b\").",
            "type": "object",
            "additionalProperties": {
              "type": "object",
              "properties": {
                "summary": {
                  "type": "string"
                },
                "description": {
                  "type": "string"
                }
              }
            }
          },
          "extensions": {
            "type": "object"
          }
        },
        "required": [
          "id",
          "executable",
          "global_options",
          "env",
          "commands",
          "groups",
          "extensions"
        ]
      }
    },
    "components": {
      "type": "object",
      "properties": {
        "schemas": {
          "type": "object",
          "additionalProperties": {
            "type": "object"
          }
        },
        "examples": {
          "type": "object"
        },
        "exits": {
          "type": "object",
          "additionalProperties": {
            "type": "object",
            "properties": {
              "description": {
                "type": "string",
                "minLength": 1
              },
              "stdout": {
                "type": "object",
                "properties": {
                  "required": {
                    "type": "boolean"
                  },
                  "format": {
                    "type": "string",
                    "minLength": 1
                  },
                  "schema": {
                    "type": "object"
                  },
                  "examples": {
                    "type": "object",
                    "additionalProperties": {
                      "type": "object",
                      "properties": {
                        "value": {}
                      },
                      "required": [
                        "value"
                      ]
                    }
                  }
                },
                "required": [
                  "format"
                ]
              },
              "stderr": {
                "type": "object",
                "properties": {
                  "required": {
                    "type": "boolean"
                  },
                  "format": {
                    "type": "string",
                    "minLength": 1
                  },
                  "schema": {
                    "type": "object"
                  },
                  "examples": {
                    "type": "object",
                    "additionalProperties": {
                      "type": "object",
                      "properties": {
                        "value": {}
                      },
                      "required": [
                        "value"
                      ]
                    }
                  }
                },
                "required": [
                  "format"
                ]
              },
              "files": {
                "type": "array",
                "items": {
                  "type": "object",
                  "properties": {
                    "path": {
                      "type": "string",
                      "minLength": 1
                    },
                    "required": {
                      "type": "boolean"
                    },
                    "media_type": {
                      "type": "string"
                    },
                    "encoding": {
                      "type": "string"
                    },
                    "schema": {
                      "type": "object"
                    },
                    "description": {
                      "type": "string"
                    }
                  },
                  "required": [
                    "path"
                  ]
                }
              }
            },
            "required": [
              "description"
            ]
          }
        },
        "stream_items": {
          "type": "object"
        },
        "file_schemas": {
          "type": "object"
        }
      }
    }
  },
  "required": [
    "spec_version",
    "info",
    "command_sets",
    "components"
  ]
}
```

</details>

### NormalizedExit

Type: `object`

| Property | Type | Required | Description |
|---|---|---|---|
| `exit_code` | `integer (min: -9007199254740991, max: 9007199254740991)` | Yes |  |
| `description` | `string` | Yes |  |
| `stdout` | `object` | No |  |
| `stdout.required` | `boolean` | No |  |
| `stdout.format` | `string` | Yes |  |
| `stdout.schema` | `object` | No |  |
| `stdout.examples` | `Record<string, any>` | No |  |
| `stderr` | `object` | No |  |
| `stderr.required` | `boolean` | No |  |
| `stderr.format` | `string` | Yes |  |
| `stderr.schema` | `object` | No |  |
| `stderr.examples` | `Record<string, any>` | No |  |
| `files` | `object[]` | No |  |
| `files[].path` | `string` | Yes |  |
| `files[].required` | `boolean` | No |  |
| `files[].media_type` | `string` | No |  |
| `files[].encoding` | `string` | No |  |
| `files[].schema` | `object` | No |  |
| `files[].description` | `string` | No |  |

<details>
<summary>JSON Schema</summary>

```json
{
  "type": "object",
  "properties": {
    "exit_code": {
      "type": "integer",
      "minimum": -9007199254740991,
      "maximum": 9007199254740991
    },
    "description": {
      "type": "string"
    },
    "stdout": {
      "type": "object",
      "properties": {
        "required": {
          "type": "boolean"
        },
        "format": {
          "type": "string",
          "minLength": 1
        },
        "schema": {
          "type": "object"
        },
        "examples": {
          "type": "object",
          "additionalProperties": {
            "type": "object",
            "properties": {
              "value": {}
            },
            "required": [
              "value"
            ]
          }
        }
      },
      "required": [
        "format"
      ]
    },
    "stderr": {
      "type": "object",
      "properties": {
        "required": {
          "type": "boolean"
        },
        "format": {
          "type": "string",
          "minLength": 1
        },
        "schema": {
          "type": "object"
        },
        "examples": {
          "type": "object",
          "additionalProperties": {
            "type": "object",
            "properties": {
              "value": {}
            },
            "required": [
              "value"
            ]
          }
        }
      },
      "required": [
        "format"
      ]
    },
    "files": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "path": {
            "type": "string",
            "minLength": 1
          },
          "required": {
            "type": "boolean"
          },
          "media_type": {
            "type": "string"
          },
          "encoding": {
            "type": "string"
          },
          "schema": {
            "type": "object"
          },
          "description": {
            "type": "string"
          }
        },
        "required": [
          "path"
        ]
      }
    }
  },
  "required": [
    "exit_code",
    "description"
  ]
}
```

</details>

### NormalizedOption

An option of the document, with the spellings it is given on the command line (`--<name>`, and `--no-<name>` for a boolean whose default is true).

