# cli-contracts Go runtime

[cli-contracts](https://github.com/foo-log-inc/cli-contracts) の `builtin:go` が生成するプログラムと wrapper の runtime。Go 1.21 以上で Cobra v1.10.2 と pflag v1.0.9 を使用する。生成器と対応する版に更新し、プログラムを再生成する。

子の option は子の名前の後に指定する。親子に同名の flag がある場合、Cobra は子の名前の前に指定した値も子に渡す。親だけの flag を子に指定するとエラーになる。文字列の位置引数が `-` で始まるときは `--` の後に置く。詳細は [構文の互換性](../README.md#構文の互換性) を参照。

## Usage

Generate the package (`cli-contracts.config.yaml`):

```yaml
generators:
  go:
    enabled: true
    output: ./internal/cli
    templates: builtin:go
    options:
      package: cli
```

Implement the handlers and run the program:

```go
package main

import (
	"fmt"
	"io"

	"example.com/tool/internal/cli"
	rt "github.com/foo-log-inc/cli-contracts/go/cli_contracts_runtime"
)

type handlers struct{}

// One method per command of the contract; it returns the exit code.
func (handlers) UsersImport(file string, options cli.UsersImportHandlerOptions, parentOpts *rt.Object) int {
	if options.DryRun != nil && *options.DryRun {
		fmt.Println("dry run:", file)
	}
	return 0
}

func main() {
	cli.NewProgram(handlers{}, "1.0.0", rt.ProgramOptions{
		// Optional: for an invocation the program rejects, writes what the contract declares for invalid arguments and returns the exit code.
		OnUsageError: func(err rt.UsageError, command *rt.Command, stderr io.Writer) int {
			fmt.Fprintf(stderr, "{\"code\":\"INVALID_ARGS\",\"message\":%s}\n", rt.Quote(err.Message))
			return 2
		},
	}).Main()
}
```

An option a handler receives is nil when it is not given and has no default. `parentOpts` holds the option values of the command and its ancestors, keyed as the program keys them (`dry-run` → `dryRun`). A command that takes `--adapter` returns `(exitCode, prompt)`; the program writes the prompt with `--show-prompt`.

`NewProgram` returns a `*cli_contracts_runtime.Program`; its `Run(argv, stdout, stderr)` runs an invocation (`argv` without the program name) without exiting and returns its exit code.

## License

MIT
