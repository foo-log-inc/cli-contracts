# T

**Version:** 0.1.0

## Table of Contents

- [x](#x)
  - [hello](#x-hello)

---

## x

### hello

Hello.

**Usage:**

```
x hello
```

#### Exit Codes

**Exit 0:** OK.

- **stdout:** format=`json`

  | Property | Type | Required | Description |
  |---|---|---|---|
  | `status` | `string` | Yes | Result status. |
  | `count` | `integer (min: 0)` | Yes | Number of items. |

  <details>
  <summary>JSON Schema</summary>

  ```json
  {
    "type": "object",
    "required": [
      "status",
      "count"
    ],
    "properties": {
      "status": {
        "type": "string",
        "description": "Result status."
      },
      "count": {
        "type": "integer",
        "minimum": 0,
        "description": "Number of items."
      }
    }
  }
  ```

  </details>

---
