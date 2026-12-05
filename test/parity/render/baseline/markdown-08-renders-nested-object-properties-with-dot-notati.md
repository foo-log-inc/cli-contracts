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
  | `meta` | `object` | Yes |  |
  | `meta.version` | `string` | Yes | API version. |
  | `meta.region` | `string` | No |  |

  <details>
  <summary>JSON Schema</summary>

  ```json
  {
    "type": "object",
    "required": [
      "meta"
    ],
    "properties": {
      "meta": {
        "type": "object",
        "required": [
          "version"
        ],
        "properties": {
          "version": {
            "type": "string",
            "description": "API version."
          },
          "region": {
            "type": "string"
          }
        }
      }
    }
  }
  ```

  </details>

---
