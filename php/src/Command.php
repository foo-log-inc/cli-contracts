<?php

declare(strict_types=1);

namespace CliContracts\Runtime;

/** The command an invocation was rejected at. */
final class Command
{
    /**
     * @param string $name the command's name
     * @param string $commandId the contract command's id; empty for a group or the program
     */
    public function __construct(
        public readonly string $name,
        public readonly string $commandId = '',
    ) {
    }
}
