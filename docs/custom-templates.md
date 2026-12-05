# Custom templates (Handlebars)

A generator whose `templates` is a directory renders Handlebars templates of your own from the normalized contract. The directory holds a manifest, `generator.yaml`, and the templates it lists.

```
templates/go/
  generator.yaml
  types.go.hbs
  command.go.hbs
```

```yaml
name: go
description: Generate Go command wrappers.
entrypoints:
  - template: types.go.hbs
    output: '{{options.packageName}}/types.go'
  - template: command.go.hbs
    output: '{{options.packageName}}/{{commandSet.id}}_commands.go'
    each: command_sets
```

With `options: { packageName: cli }` and the command sets `my-tool` and `admin`, this writes `cli/types.go`, `cli/my-tool_commands.go` and `cli/admin_commands.go` below the `output` of the generator.

## Entries

| Key | Meaning |
| --- | --- |
| `template` | The template file, relative to the directory of the manifest. |
| `output` | The path of the file to write, relative to the `output` of the generator. |
| `each` | The list of the contract to write one file for. Without it the entry writes one file. |

### `each`

`each` names a list of the normalized contract. The spelling is the name of the field of the contract, `command_sets`, or the same name in camelCase, `commandSets`; the template reads both as the variable `commandSet`. Any other value is an error, and the error lists the names that are accepted.

| `each` | The list | Variable of the template |
| --- | --- | --- |
| `command_sets` or `commandSets` | `command_sets` | `commandSet` |

The entry writes one file for each element, so its `output` has to hold a value of the element (`{{commandSet.id}}`); two files with the same path are an error.

## The data of a template

The template reads the normalized contract (`spec_version`, `info`, `command_sets`, `components`), the generator's `options` as `options`, and for an entry with `each` the element as its variable. The shape of the normalized contract is the Schema `schemas/cli-reference-view.schema.json`.

An entry without `each` has two more members in its data, `entry` (the value of `info`) and, when its `output` holds no `{{ }}` value, `outputFile`. They carry what the output path needs from the rendering of ssot-contracts.

Values written with `{{ }}` are escaped like HTML (`&`, `<`, `>`, `"`, `'`, `` ` `` and `=`); `{{{ }}}` writes the value as it is. Line breaks of a template are written as LF.

## The output path

The `output` is a path with values: `{{options.packageName}}`, `{{commandSet.id}}` or any other `{{name}}` and `{{name.member}}` of the data of the template. A value has to be a string or an integer. The path after the values are filled has to be relative and without an empty segment, `.` or `..`; a value may hold `/`, which makes a directory. Other Handlebars expressions (helpers, blocks) are not accepted in an output path.

## Helpers

A template calls the Handlebars built-ins (`if`, `unless`, `each`, `with`, `lookup`) and the standard helpers of ssot-contracts. The helpers that cli-contracts has always given to a template are among them:

| Helper | Result |
| --- | --- |
| `eq`, `ne` | `a === b`, `a !== b` |
| `json` | the value as JSON with a 2-space indent |
| `pascalCase`, `camelCase`, `snakeCase` | the text as `PascalCase`, `camelCase`, `snake_case` |
| `upper`, `lower` | the text in upper case, in lower case |
| `join` | the elements of a list joined with the separator (`, ` when it is not a string; an empty text when the value is not a list) |

Other helpers cannot be registered by a template.
