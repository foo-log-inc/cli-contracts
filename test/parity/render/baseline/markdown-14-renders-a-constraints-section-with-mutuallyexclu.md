# T

**Version:** 0.1.0

## Table of Contents

- [x](#x)
  - [run](#x-run)

---

## x

### run

Run.

**Usage:**

```
x run [contract] [--file] [--json] [--yaml] [--user] [--token]
```

#### Arguments

| Name | Required | Description |
|---|---|---|
| `contract` | No |  |

#### Options

| Option | Aliases | Required | Default | Description |
|---|---|---|---|---|
| `--file` |  | No |  |  |
| `--json` |  | No |  |  |
| `--yaml` |  | No |  |  |
| `--user` |  | No |  |  |
| `--token` |  | No |  |  |

#### Constraints

| Rule | Members |
|---|---|
| Mutually exclusive | `contract`, `file` |
| Mutually exclusive | `json`, `yaml` |
| Required one of | `json`, `yaml` |
| Required together | `user`, `token` |

#### Exit Codes

**Exit 0:** OK.

---
