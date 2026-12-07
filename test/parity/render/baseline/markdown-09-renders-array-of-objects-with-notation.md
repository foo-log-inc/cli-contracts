# T

**Version:** 0.1.0

## Table of Contents

- [x](#x)
  - [list](#x-list)

---

## x

### list

List.

**Usage:**

```
x list
```

#### Exit Codes

**Exit 0:** OK.

- **stdout:** format=`json`

  | Property | Type | Required | Description |
  |---|---|---|---|
  | `items` | `object[]` | Yes |  |
  | `items[].id` | `string` | Yes |  |
  | `items[].name` | `string` | Yes | Display name. |

  <details>
  <summary>JSON Schema</summary>

  ```json
  {
    "type": "object",
    "required": [
      "items"
    ],
    "properties": {
      "items": {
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
              "type": "string",
              "description": "Display name."
            }
          }
        }
      }
    }
  }
  ```

  </details>

---
