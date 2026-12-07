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
  | `status` | `"active" \| "inactive"` | Yes |  |

  <details>
  <summary>JSON Schema</summary>

  ```json
  {
    "type": "object",
    "required": [
      "status"
    ],
    "properties": {
      "status": {
        "type": "string",
        "enum": [
          "active",
          "inactive"
        ]
      }
    }
  }
  ```

  </details>

---
