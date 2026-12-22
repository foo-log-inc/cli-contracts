# cli-contracts-runtime

[cli-contracts](https://github.com/foo-log-inc/cli-contracts) の `builtin:python` が生成するプログラムとコマンドの wrapper 用のパッケージ。Python 3.10 以上の標準ライブラリ `argparse` で引数を解析する。生成器と対応する版に更新し、プログラムを再生成する。

```bash
pip install cli-contracts-runtime
```

ヘルプは `prog cmd --help` で表示する。`help` という疑似コマンドは登録しない。負の指数表記は `--weight=-5E-1` のように `=` で渡す。ハイフンで始まる位置引数は `--` の後に置く。

## Usage

Generate the package (`cli-contracts.config.yaml`):

```yaml
generators:
  python:
    enabled: true
    output: ./tool/cli
    templates: builtin:python
```

Implement the handlers and run the program:

```python
import cli_contracts_runtime

from tool import cli


class Handlers:
    # One method per command of the contract; it returns the exit code (None for 0).
    def users_import(self, file, options, parent_opts):
        if options.get("dryRun"):
            print("dry run:", file)
        return 0


def on_usage_error(err, command, stderr):
    # Optional: for an invocation the program rejects, writes what the contract declares for invalid arguments and returns the exit code.
    stderr.write('{"code":"INVALID_ARGS","message":%s}\n' % cli_contracts_runtime.quote(err.message))
    return 2


if __name__ == "__main__":
    cli.create_program(Handlers(), "1.0.0", on_usage_error).main()
```

The options a handler receives are a dict of the options given or defaulted, keyed as the program keys them (`dry-run` → `dryRun`); `parent_opts` holds those of the command and its ancestors. A command that takes `--adapter` may return the prompt it built, or `(exit_code, prompt)`; the program writes the prompt with `--show-prompt`.

`create_program` returns a `cli_contracts_runtime.Program`; its `run(argv, stdout, stderr)` runs an invocation (`argv` without the program name) without exiting and returns its exit code.

## License

MIT
