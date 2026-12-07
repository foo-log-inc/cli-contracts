# Test CLI

Test CLI for unit tests.

**Version:** 1.0.0

## Table of Contents

- [test-cli](#test-cli)
  - [users.list](#test-cli-users-list)
  - [users.import](#test-cli-users-import)
  - [logs.filter](#test-cli-logs-filter)
- [test-admin](#test-admin)
  - [tenants.create](#test-admin-tenants-create)

---

## test-cli

Test CLI tool.

### Global Options

| Option | Aliases | Required | Default | Description |
|---|---|---|---|---|
| `--verbose` | -v | No | `false` |  |

### users.list

List all users.

**Usage:**

```
test-cli users list [--format] [--limit]
```

#### Options

| Option | Aliases | Required | Default | Description |
|---|---|---|---|---|
| `--format` | -f | No | `"json"` | Output format. |
| `--limit` | -l | No | `100` | Maximum number of results. |

#### Exit Codes

**Exit 0:** Success.

- **stdout:** format=`json`

  | Property | Type | Required | Description |
  |---|---|---|---|
  | `users` | `object[]` | Yes |  |
  | `users[].id` | `string` | Yes |  |
  | `users[].name` | `string` | Yes |  |
  | `total` | `integer (min: 0)` | Yes |  |

  <details>
  <summary>JSON Schema</summary>

  ```json
  {
    "type": "object",
    "required": [
      "users",
      "total"
    ],
    "properties": {
      "users": {
        "type": "array",
        "items": {
          "type": "object",
          "required": [
            "id",
            "name"
          ],
          "properties": {
            "id": {
              "type": "string"
            },
            "name": {
              "type": "string"
            }
          }
        }
      },
      "total": {
        "type": "integer",
        "minimum": 0
      }
    }
  }
  ```

  </details>

**Exit 2:** Invalid argument.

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

### users.import

Import users from CSV.

Reads a UTF-8 CSV file and imports users.

**Usage:**

```
test-cli users import <input> [--dry-run]
```

#### Arguments

| Name | Required | Description |
|---|---|---|
| `input` | Yes | Input CSV file. |

#### Options

| Option | Aliases | Required | Default | Description |
|---|---|---|---|---|
| `--dry-run` | -n | No | `false` | Validate only. |

#### Exit Codes

**Exit 0:** Import succeeded.

- **stdout:** format=`json`

  | Property | Type | Required | Description |
  |---|---|---|---|
  | `status` | `"success" \| "partial"` | Yes |  |
  | `importedCount` | `integer (min: 0)` | Yes |  |

  <details>
  <summary>JSON Schema</summary>

  ```json
  {
    "type": "object",
    "required": [
      "status",
      "importedCount"
    ],
    "properties": {
      "status": {
        "type": "string",
        "enum": [
          "success",
          "partial"
        ]
      },
      "importedCount": {
        "type": "integer",
        "minimum": 0
      }
    }
  }
  ```

  </details>

**Exit 2:** Invalid input.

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

**Exit 10:** Partial failure.

- **stdout:** format=`json` *(optional)*

  | Property | Type | Required | Description |
  |---|---|---|---|
  | `status` | `"success" \| "partial"` | Yes |  |
  | `importedCount` | `integer (min: 0)` | Yes |  |

  <details>
  <summary>JSON Schema</summary>

  ```json
  {
    "type": "object",
    "required": [
      "status",
      "importedCount"
    ],
    "properties": {
      "status": {
        "type": "string",
        "enum": [
          "success",
          "partial"
        ]
      },
      "importedCount": {
        "type": "integer",
        "minimum": 0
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
  risk_level: high
  requires_confirmation: true
  idempotent: false
  side_effects:
    - database_write
```

---

### logs.filter

Filter log events from stdin.

**Usage:**

```
test-cli logs filter
```

#### Streams

**stdin:**

- Format: `ndjson`
- Encoding: `utf-8`
- Required: Yes
- Framing: `line-delimited`
- Delimiter: `\n`

**stdout:**

- Format: `ndjson`
- Encoding: `utf-8`
- Framing: `line-delimited`
- Delimiter: `\n`
- Flush: `perItem`

#### Signals

| Signal | Description |
|---|---|
| `SIGINT` | Gracefully stops filtering. |
| `SIGTERM` | Immediately terminates. |

#### Exit Codes

**Exit 0:** Stream processed successfully.

**Exit 130:** Interrupted by SIGINT.

---

## test-admin

Admin CLI.

### tenants.create

Create a tenant.

**Usage:**

```
test-admin tenants create <name>
```

#### Arguments

| Name | Required | Description |
|---|---|---|
| `name` | Yes |  |

#### Exit Codes

**Exit 0:** Tenant created.

- **stdout:** format=`json`

  | Property | Type | Required | Description |
  |---|---|---|---|
  | `id` | `string` | Yes |  |
  | `name` | `string` | Yes |  |

  <details>
  <summary>JSON Schema</summary>

  ```json
  {
    "type": "object",
    "required": [
      "id",
      "name"
    ],
    "properties": {
      "id": {
        "type": "string"
      },
      "name": {
        "type": "string"
      }
    }
  }
  ```

  </details>

**Exit 2:** Invalid argument.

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

---

## Schemas

### UserList

Type: `object`

| Property | Type | Required | Description |
|---|---|---|---|
| `users` | `object[]` | Yes |  |
| `users[].id` | `string` | Yes |  |
| `users[].name` | `string` | Yes |  |
| `total` | `integer (min: 0)` | Yes |  |

<details>
<summary>JSON Schema</summary>

```json
{
  "type": "object",
  "required": [
    "users",
    "total"
  ],
  "properties": {
    "users": {
      "type": "array",
      "items": {
        "type": "object",
        "required": [
          "id",
          "name"
        ],
        "properties": {
          "id": {
            "type": "string"
          },
          "name": {
            "type": "string"
          }
        }
      }
    },
    "total": {
      "type": "integer",
      "minimum": 0
    }
  }
}
```

</details>

### ImportResult

Type: `object`

| Property | Type | Required | Description |
|---|---|---|---|
| `status` | `"success" \| "partial"` | Yes |  |
| `importedCount` | `integer (min: 0)` | Yes |  |

<details>
<summary>JSON Schema</summary>

```json
{
  "type": "object",
  "required": [
    "status",
    "importedCount"
  ],
  "properties": {
    "status": {
      "type": "string",
      "enum": [
        "success",
        "partial"
      ]
    },
    "importedCount": {
      "type": "integer",
      "minimum": 0
    }
  }
}
```

</details>

### LogEvent

Type: `object`

| Property | Type | Required | Description |
|---|---|---|---|
| `timestamp` | `string (format: date-time)` | Yes |  |
| `level` | `"debug" \| "info" \| "warn" \| "error"` | Yes |  |
| `message` | `string` | Yes |  |

<details>
<summary>JSON Schema</summary>

```json
{
  "type": "object",
  "required": [
    "timestamp",
    "level",
    "message"
  ],
  "properties": {
    "timestamp": {
      "type": "string",
      "format": "date-time"
    },
    "level": {
      "type": "string",
      "enum": [
        "debug",
        "info",
        "warn",
        "error"
      ]
    },
    "message": {
      "type": "string"
    }
  }
}
```

</details>

### Tenant

Type: `object`

| Property | Type | Required | Description |
|---|---|---|---|
| `id` | `string` | Yes |  |
| `name` | `string` | Yes |  |

<details>
<summary>JSON Schema</summary>

```json
{
  "type": "object",
  "required": [
    "id",
    "name"
  ],
  "properties": {
    "id": {
      "type": "string"
    },
    "name": {
      "type": "string"
    }
  }
}
```

</details>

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
