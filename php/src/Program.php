<?php

declare(strict_types=1);

namespace CliContracts\Runtime;

/**
 * A generated program: the command tree, the version --version writes, and
 * what --introspect and the built-in extract command write.
 *
 * How an invocation comes out is the CliProgram::parseInvocation behavior
 * (src/behaviors/cli-program.ts), generated into CliProgram.php, which follows
 * the rules of commander 14 over the command tree the generated program passes
 * in. The TypeScript program generated from the same contract is commander
 * itself; test/conformance compares the two. This class gives the behaviors
 * their inputs and carries out what they return: it writes the text, runs the
 * handler and exits. It also finds whether the files the invocation names exist.
 */
final class Program
{
    /** @var resource */
    private $stdout;
    /** @var resource */
    private $stderr;

    /**
     * @param list<\stdClass> $nodes the command tree
     * @param list<int> $levels the steps of the parse over the tree
     * @param \Closure(string, Invocation): Outcome $dispatch runs a contract command
     * @param (\Closure(UsageError, Command, resource): int)|null $onUsageError ends an invocation the
     *     program rejects: writes what the contract declares for invalid arguments to the stream
     *     it is given (the stderr the program writes its errors to, the one given to run()) and
     *     returns the exit code; without it, the program writes the error's message and exits 1
     * @param array<string, \stdClass> $policy the policy definitions by command id
     */
    public function __construct(
        private readonly array $nodes,
        private readonly array $levels,
        public readonly string $version,
        private readonly \Closure $dispatch,
        private readonly ?\Closure $onUsageError = null,
        private readonly array $policy = [],
        private readonly ?\stdClass $extract = null,
    ) {
    }

    /**
     * Parses an invocation, runs what it names and returns the exit code.
     *
     * @param list<string> $argv
     * @param resource|null $stdout
     * @param resource|null $stderr
     */
    public function run(array $argv, $stdout = null, $stderr = null): int
    {
        $this->stdout = $stdout ?? STDOUT;
        $this->stderr = $stderr ?? STDERR;
        $inv = self::withFiles(self::behaviors()::parseInvocation($this->nodes, $this->levels, $this->version, array_values($argv)));
        switch ($inv->kind) {
            case 'help':
            case 'version':
                $this->out($inv->stdout);
                $this->err($inv->stderr);
                return $inv->exitCode;
            case 'usageError':
                if ($this->onUsageError !== null) {
                    return ($this->onUsageError)(
                        new UsageError($inv->errorCode, $inv->message, $inv->exitCode),
                        new Command($inv->commandName, $inv->commandId),
                        $this->stderr,
                    );
                }
                $this->err($inv->stderr);
                return $inv->exitCode;
            case 'extract':
                return $this->runExtract(self::arguments($inv->args), $inv->opts);
            case 'introspect':
                $result = self::introspect($inv->commandId, $this->policy[$inv->commandId] ?? null, self::options($inv->globals));
                $this->out(Json::stringify($result, 2) . "\n");
                return 0;
            case 'run':
                $outcome = ($this->dispatch)(
                    $inv->commandId,
                    new Invocation(self::arguments($inv->args), self::options($inv->opts), self::options($inv->globals)),
                );
                if ($inv->showPrompt && $outcome->prompt !== null) {
                    $this->out($outcome->prompt . "\n");
                }
                return $outcome->exitCode;
        }
        return 0;
    }

    /** Runs the program with the process's arguments and exits with its exit code. */
    public function main(): never
    {
        global $argv;
        exit($this->run(array_slice($argv ?? [], 1)));
    }

    private function out(string $text): void
    {
        fwrite($this->stdout, $text);
    }

    private function err(string $text): void
    {
        fwrite($this->stderr, $text);
    }

    /**
     * The invocation once the files it names that must exist have been looked
     * for (the CliProgram::checkFiles behavior): rejected when one does not exist.
     */
    private static function withFiles(\stdClass $inv): \stdClass
    {
        if ($inv->files === []) {
            return $inv;
        }
        return self::behaviors()::checkFiles($inv, array_map(static fn (\stdClass $f): bool => file_exists($f->path), $inv->files));
    }

    /**
     * The arguments as a handler receives them.
     *
     * @param list<\stdClass> $items
     * @return list<mixed>
     */
    private static function arguments(array $items): array
    {
        return array_map(
            static fn (\stdClass $a): mixed => $a->kind === 'strings' ? array_values($a->values) : ($a->kind === 'string' ? $a->value : null),
            $items,
        );
    }

    /**
     * The option values as a handler receives them.
     *
     * @param list<\stdClass> $entries
     * @return array<string, mixed>
     */
    private static function options(array $entries): array
    {
        $values = [];
        foreach ($entries as $e) {
            $values[$e->key] = $e->kind === 'bool' ? $e->bool : ($e->kind === 'string' ? $e->text : array_values($e->strings));
        }
        return $values;
    }

    /**
     * Runs the built-in extract command: writes what the
     * CliProgram.extractDocument behavior returns, at the time of the invocation.
     *
     * @param list<mixed> $args
     * @param list<mixed> $opts the option entries
     */
    private function runExtract(array $args, array $opts): int
    {
        $ids = is_array($args[0] ?? null) ? $args[0] : [];
        $result = self::behaviors()::extractDocument($this->extract, $ids, $opts);
        $now = (new \DateTimeImmutable('now', new \DateTimeZone('UTC')))->format('Y-m-d\TH:i:s.v\Z');
        $this->out(str_replace([self::EXTRACTED_AT_JSON, self::EXTRACTED_AT], $now, $result->stdout));
        $this->err($result->stderr);
        return $result->exitCode;
    }

    // The decisions that depend on a contract alone, and not on a language, are
    // the CliProgram behaviors (src/behaviors/cli-program.ts), generated into
    // CliProgram.php, which `require` returns as an object. The rest of this class
    // is the program's side of them: it gives them their inputs and carries out
    // what they return.

    /** Stands where the time of the invocation goes in the output of the built-in extract command; the program writes the time in its place. */
    public const EXTRACTED_AT = "\0cli-contracts:extractedAt\0";
    private const EXTRACTED_AT_JSON = '\\u0000cli-contracts:extractedAt\\u0000';

    private static function behaviors(): object
    {
        static $behaviors = null;
        return $behaviors ??= require __DIR__ . '/CliProgram.php';
    }

    /** An option value as the policy derivation reads it. */
    private static function optionValue(mixed $v): \stdClass
    {
        if (is_bool($v)) {
            return (object) ['kind' => 'bool', 'bool' => $v, 'string' => null, 'strings' => []];
        }
        if (is_string($v)) {
            return (object) ['kind' => 'string', 'bool' => false, 'string' => $v, 'strings' => []];
        }
        if (is_array($v)) {
            return (object) ['kind' => 'strings', 'bool' => false, 'string' => null, 'strings' => array_values($v)];
        }
        return (object) ['kind' => 'other', 'bool' => false, 'string' => null, 'strings' => []];
    }

    /** Sets the key when the value is not null. */
    private static function put(JsonObject $o, string $key, mixed $v): void
    {
        if ($v !== null) {
            $o->set($key, $v);
        }
    }

    private static function readEffect(\stdClass $r): JsonObject
    {
        $o = new JsonObject();
        $o->set('kind', $r->kind);
        if ($r->kind === 'option-file') {
            self::put($o, 'option', $r->option);
            self::put($o, 'path', $r->path);
        } else {
            self::put($o, 'target', $r->target);
            self::put($o, 'description', $r->description);
        }
        $o->set('source', $r->source);
        return $o;
    }

    private static function writeEffect(\stdClass $w): JsonObject
    {
        $o = new JsonObject();
        $o->set('kind', $w->kind);
        if ($w->kind === 'option-file') {
            self::put($o, 'option', $w->option);
            self::put($o, 'path', $w->path);
            self::put($o, 'mode', $w->mode);
        } else {
            self::put($o, 'target', $w->target);
            self::put($o, 'description', $w->description);
            self::put($o, 'overwrite', $w->overwrite);
            self::put($o, 'destructive', $w->destructive);
            self::put($o, 'idempotent', $w->idempotent);
            self::put($o, 'idempotency_key', $w->idempotencyKey);
            self::put($o, 'idempotent_note', $w->idempotentNote);
        }
        $o->set('source', $w->source);
        return $o;
    }

    private static function networkEffect(\stdClass $n): JsonObject
    {
        $o = new JsonObject();
        self::put($o, 'description', $n->description);
        self::put($o, 'domains', $n->domains === null ? null : array_values($n->domains));
        self::put($o, 'idempotent', $n->idempotent);
        self::put($o, 'idempotency_key', $n->idempotencyKey);
        self::put($o, 'idempotent_note', $n->idempotentNote);
        $o->set('source', $n->source);
        return $o;
    }

    /**
     * The derived policy with the keys of the result a program writes. `network`
     * and `requires_secrets` are listed when not empty, `execution_mode` when set.
     */
    private static function derivedPolicy(\stdClass $p): JsonObject
    {
        $o = new JsonObject();
        $o->set('risk_level', $p->riskLevel);
        $o->set('requires_confirmation', $p->requiresConfirmation);
        $o->set('idempotent', $p->idempotent);
        $o->set('side_effects', array_values($p->sideEffects));
        $o->set('reads', array_map(self::readEffect(...), array_values($p->reads)));
        $o->set('writes', array_map(self::writeEffect(...), array_values($p->writes)));
        if ($p->network !== []) {
            $o->set('network', array_map(self::networkEffect(...), array_values($p->network)));
        }
        if ($p->executionMode !== null) {
            $o->set('execution_mode', $p->executionMode);
        }
        if ($p->requiresSecrets !== []) {
            $o->set('requires_secrets', array_values($p->requiresSecrets));
        }
        return $o;
    }

    /**
     * Derives a command's policy from the option values the program parsed for it
     * (the CliProgram.introspect behavior), as the object `--introspect` writes.
     *
     * @param array<string, mixed> $optionValues
     */
    public static function introspect(string $commandId, \stdClass $definition, array $optionValues): JsonObject
    {
        $values = new \stdClass();
        foreach ($definition->options as $opt) {
            $v = $optionValues[$opt->key] ?? null;
            if ($v !== null) {
                $values->{$opt->key} = self::optionValue($v);
            }
        }
        $result = self::behaviors()::introspect($commandId, $definition, $values);
        $o = new JsonObject();
        $o->set('command', $result->command);
        $o->set('active_options', array_values($result->activeOptions));
        $o->set('policy', self::derivedPolicy($result->policy));
        return $o;
    }
}
