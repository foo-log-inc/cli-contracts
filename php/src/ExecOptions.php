<?php

declare(strict_types=1);

namespace CliContracts\Runtime;

/**
 * How a command wrapper runs the CLI: $cwd is the working directory of its
 * process (this process's when null), and $stdio is 'pipe' (the result holds
 * what the CLI writes to stdout and stderr) or 'inherit' (the CLI reads and
 * writes this process's stdin, stdout and stderr, and the result holds its
 * exit code only).
 */
final class ExecOptions
{
    public function __construct(
        public readonly ?string $cwd = null,
        public readonly string $stdio = 'pipe',
    ) {
        if ($stdio !== 'pipe' && $stdio !== 'inherit') {
            throw new \InvalidArgumentException("stdio must be 'pipe' or 'inherit'");
        }
    }
}
