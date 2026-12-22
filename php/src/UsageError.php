<?php

declare(strict_types=1);

namespace CliContracts\Runtime;

/** 引数の解析または契約の検査で返すエラー。分類できない構文エラーの code は commander.usageError。 */
final class UsageError
{
    public function __construct(
        public readonly string $code,
        public readonly string $message,
        public readonly int $exitCode = 1,
    ) {
    }
}
