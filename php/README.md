# cli-contracts PHP runtime

[cli-contracts](https://github.com/foo-log-inc/cli-contracts) の `builtin:php` が生成するプログラムとコマンドの wrapper 用のパッケージ。PHP 8.1 以上と `ext-mbstring` が必要で、Symfony Console（`^6.4.51 || ^7.4 || ^8.2`）の `ArgvInput` で引数を解析する。生成器と対応する版に更新し、プログラムを再生成する。

ヘルプは `prog cmd --help` で表示する。`help` という疑似コマンドは登録しない。オプションの負数は `--limit=-5` のように `=` で渡す。ハイフンで始まる位置引数は `--` の後に置く。

Packagist には公開していない。Composer の path リポジトリにこのリポジトリの `php` ディレクトリを指定する。

```json
{
    "repositories": [{ "type": "path", "url": "../cli-contracts/php" }],
    "require": { "cli-contracts/runtime": "*@dev" },
    "autoload": { "psr-4": { "App\\Cli\\": "src/Cli/" } }
}
```

## Usage

Generate the classes (`cli-contracts.config.yaml`):

```yaml
generators:
  php:
    enabled: true
    output: ./src/Cli
    templates: builtin:php
    options:
      namespace: App\Cli
```

Implement the handlers and run the program:

```php
<?php

require __DIR__ . '/vendor/autoload.php';

use App\Cli\CommandHandlers;
use App\Cli\Program;
use CliContracts\Runtime as Rt;

final class Handlers implements CommandHandlers
{
    // One method per command of the contract; it returns the exit code (null for 0).
    public function usersImport(string $file, array $options, array $parentOpts): ?int
    {
        if (($options['dryRun'] ?? false) === true) {
            echo "dry run: {$file}\n";
        }
        return 0;
    }
}

Program::create(new Handlers(), '1.0.0', static function (Rt\UsageError $err, Rt\Command $command, $stderr): int {
    // Optional: for an invocation the program rejects, writes what the contract declares for invalid arguments and returns the exit code.
    fwrite($stderr, '{"code":"INVALID_ARGS","message":' . Rt\Json::quote($err->message) . "}\n");
    return 2;
})->main();
```

The options a handler receives are the options given or defaulted, keyed as the program keys them (`dry-run` → `dryRun`); `$parentOpts` holds those of the command and its ancestors. A command that takes `--adapter` may return the prompt it built, or `[exitCode, prompt]`; the program writes the prompt with `--show-prompt`.

`Program::create()` returns a `CliContracts\Runtime\Program`; its `run($argv, $stdout, $stderr)` runs an invocation (`$argv` without the program name) without exiting and returns its exit code.

## License

MIT
