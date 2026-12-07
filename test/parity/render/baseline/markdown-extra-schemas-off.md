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

**Exit 2:** Invalid argument.

- **stderr:** format=`json`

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

**Exit 2:** Invalid input.

- **stderr:** format=`json`

**Exit 10:** Partial failure.

- **stdout:** format=`json` *(optional)*

- **stderr:** format=`json`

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

**Exit 2:** Invalid argument.

- **stderr:** format=`json`

---
