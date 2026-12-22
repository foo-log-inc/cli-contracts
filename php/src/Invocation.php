<?php

declare(strict_types=1);

namespace CliContracts\Runtime;

/** ハンドラーに渡す位置引数、コマンド固有のオプション、グローバル値を優先して統合したオプション。 */
final class Invocation
{
    /**
     * @param list<mixed> $args
     * @param array<string, mixed> $opts
     * @param array<string, mixed> $globals
     */
    public function __construct(
        public readonly array $args,
        public readonly array $opts,
        public readonly array $globals,
    ) {
    }
}
