<?php

declare(strict_types=1);

namespace CliContracts\Runtime;

use Symfony\Component\Console\Application;
use Symfony\Component\Console\Command\Command as ConsoleCommand;
use Symfony\Component\Console\Exception\ExceptionInterface;
use Symfony\Component\Console\Helper\DescriptorHelper;
use Symfony\Component\Console\Input\ArgvInput;
use Symfony\Component\Console\Input\InputArgument;
use Symfony\Component\Console\Input\InputDefinition;
use Symfony\Component\Console\Input\InputOption;
use Symfony\Component\Console\Output\BufferedOutput;

/** 生成した登録列と Symfony Console を接続する。 */
final class Parser
{
    private static ?self $active = null;
    private readonly object $bc;
    private array $commands = [];
    private array $definitions = [];
    private array $children = [];
    private array $options = [];
    private array $globals = [];
    private array $shadowed = [];

    public function __construct(\stdClass $registrations)
    {
        static $bc;
        $this->bc = $bc ??= require __DIR__ . '/CliParser.php';
        $previous = self::$active;
        self::$active = $this;
        try {
            $this->bc::registerCommands($registrations->commands);
            $this->bc::registerOptions($registrations->options);
            $this->bc::registerArguments($registrations->args);
        } finally {
            self::$active = $previous;
        }
    }

    public function parse(array $argv, string $version): \stdClass
    {
        $previous = self::$active;
        self::$active = $this;
        try {
            return $this->bc::parse(array_values($argv), $version);
        } finally {
            self::$active = $previous;
        }
    }

    public static function leaf_AddCommand(array $payload): \stdClass
    {
        $p = self::$active;
        $c = $payload['command'];
        $p->commands[$c->node] = $c;
        $p->definitions[$c->node] = new InputDefinition([
            new InputOption('help', $c->longHelp ? null : 'h', InputOption::VALUE_NONE, 'Display help'),
        ]);
        if ($c->parent >= 0) {
            $p->children[$c->parent][$c->name] = $c->node;
        }
        return (object) ['node' => $c->node];
    }

    public static function leaf_AddOption(array $payload): \stdClass
    {
        $p = self::$active;
        $o = $payload['option'];
        $name = ltrim($o->long ?: $o->short, '-');
        $short = $o->short === '' ? null : ltrim($o->short, '-');
        $mode = $o->kind === 'value' ? InputOption::VALUE_REQUIRED : InputOption::VALUE_NONE;
        if ($o->repeatable) {
            $mode |= InputOption::VALUE_IS_ARRAY;
        }
        $option = new InputOption($name, $short, $mode, $o->description);
        if ($o->global) {
            $p->globals[$name] = $o;
        }
        foreach ($o->global ? $p->definitions : [$o->node => $p->definitions[$o->node]] as $node => $definition) {
            if ($node === $o->shadowedAt) {
                $p->shadowed[$node][] = $name;
                continue;
            }
            // 肯定形と否定形を同じ option として登録し、両方がある場合の順序も Symfony に任せる。
            if ($o->kind === 'negate' && $definition->hasOption(substr($name, 3))) {
                $options = $definition->getOptions();
                $positive = $options[substr($name, 3)];
                $options[$positive->getName()] = new InputOption(
                    $positive->getName(), $positive->getShortcut(), InputOption::VALUE_NEGATABLE, $positive->getDescription()
                );
                $definition->setOptions($options);
            } else {
                $definition->addOption($option);
                $p->options[$node][$name] = $o;
            }
        }
        return (object) ['node' => $o->node];
    }

    public static function leaf_AddArgument(array $payload): \stdClass
    {
        $a = $payload['argument'];
        $mode = $a->required ? InputArgument::REQUIRED : InputArgument::OPTIONAL;
        self::$active->definitions[$a->node]->addArgument(new InputArgument(
            $a->name, $mode | ($a->variadic ? InputArgument::IS_ARRAY : 0), $a->description
        ));
        return (object) ['node' => $a->node];
    }

    private function display(int $node, string $version, bool $showVersion): string
    {
        $c = $this->commands[$node];
        $name = implode(' ', [$this->commands[0]->name, ...$c->path]);
        $out = new BufferedOutput();
        $definition = $this->definitions[$node];
        if ($showVersion) {
            $out->writeln((new Application($name, $version))->getVersion());
        } else {
            if ($c->hasChildren) {
                $target = new class($name, $version) extends Application {
                    protected function getDefaultCommands(): array { return []; }
                };
                $target->setDefinition($definition);
                foreach ($this->children[$node] as $index) {
                    $child = $this->commands[$index];
                    $target->addCommands([(new ConsoleCommand($child->name))->setDescription($child->description)]);
                }
            } else {
                $target = (new ConsoleCommand($name))->setDescription($c->description)->setDefinition($definition);
            }
            (new DescriptorHelper())->describe($out, $target);
        }
        return $out->fetch();
    }

    public static function leaf_Parse(array $payload): \stdClass
    {
        $p = self::$active;
        $result = (object) [
            'kind' => 'action', 'node' => 0, 'args' => [], 'opts' => [], 'globals' => [],
            'errorCode' => '', 'message' => '',
        ];
        $input = new class($payload['argv'], $p->definitions, $p->children, $p->globals, $p->shadowed) extends ArgvInput {
            public int $node = 0;
            private bool $atPath = true;
            public array $parentOptions = [];
            private string $unknownLong = '';

            public function __construct(array $argv, private array $definitions, private array $children, private array $globals, private array $shadowed)
            {
                parent::__construct(['cli', ...$argv]);
            }

            public function read(): void
            {
                $this->bind($this->current());
            }

            private function current(): InputDefinition
            {
                $definition = $this->definitions[$this->node];
                if (isset($this->children[$this->node]) && !$definition->getArguments()) {
                    $definition = clone $definition;
                    $definition->addArgument(new InputArgument('command'));
                }
                return $definition;
            }

            protected function parseToken(string $token, bool $parseOptions): bool
            {
                if ($parseOptions && str_starts_with($token, '--') && strlen($token) > 2) {
                    $name = explode('=', substr($token, 2), 2)[0];
                    if (!$this->definition->hasOption($name) && !$this->definition->hasNegation($name)) {
                        $this->unknownLong = $name;
                    }
                }
                $more = parent::parseToken($token, $parseOptions);
                if (!$this->atPath || !isset($this->children[$this->node])) {
                    return $more;
                }
                if (!$more || array_diff_key($this->options, $this->globals) || $this->arguments) {
                    $this->atPath = false;
                    $first = reset($this->arguments);
                    $name = is_array($first) ? $first[0] : $first;
                    if ($more && is_string($name) && isset($this->children[$this->node][$name])) {
                        $this->node = $this->children[$this->node][$name];
                        // 親から引き継がない値は、子の同名オプションとは分けて保持する。
                        foreach ($this->shadowed[$this->node] ?? [] as $key) {
                            if (isset($this->options[$key])) {
                                $this->parentOptions[$key] = $this->options[$key];
                                unset($this->options[$key]);
                            }
                        }
                        $this->arguments = [];
                        $this->definition = $this->current();
                        $this->atPath = true;
                    }
                }
                return $more;
            }

            public function explicit(): array { return $this->options; }

            // 打った語と値は含めず、宣言された名前だけを添える。
            public function didYouMean(): string
            {
                if ($this->unknownLong !== '') {
                    return $this->nearest($this->unknownLong, array_keys($this->definition->getOptions()), '--');
                }
                $word = $this->getArguments()['command'] ?? null;
                return is_string($word) && !isset($this->children[$this->node][$word])
                    ? $this->nearest($word, array_keys($this->children[$this->node] ?? []))
                    : '';
            }

            /** Symfony Console が command の候補に使う基準で、宣言された名前を選ぶ。 */
            private function nearest(string $typed, array $names, string $prefix = ''): string
            {
                $found = [];
                foreach ($names as $name) {
                    $name = (string) $name;
                    if ($name !== $typed && (levenshtein($typed, $name) <= strlen($typed) / 3 || str_contains($name, $typed))) {
                        $found[] = $prefix . $name;
                    }
                }
                sort($found);
                return $found === [] ? '' : "\n(Did you mean " . (count($found) > 1 ? 'one of ' : '') . implode(', ', $found) . "?)";
            }
        };
        try {
            $input->read();
            $node = $result->node = $input->node;
            $options = $input->explicit();
            if (isset($options['help']) || isset($options['version'])) {
                $result->kind = isset($options['version']) ? 'version' : 'help';
                $result->message = $p->display($node, $payload['version'], $result->kind === 'version');
                return $result;
            }
            $definition = $p->definitions[$node];
            if (!$definition->getArguments() && ($input->getArguments()['command'] ?? null) !== null) {
                throw new \DomainException();
            }
            if ($p->commands[$node]->action === '') {
                $result->kind = 'none';
                $result->message = rtrim($p->display($node, $payload['version'], false), "\n");
                return $result;
            }
            $input->validate();
        } catch (ExceptionInterface|\DomainException) {
            $result->node = $input->node;
            $result->kind = 'usageError';
            $result->errorCode = 'commander.usageError';
            $result->message = 'Invalid arguments' . $input->didYouMean();
            return $result;
        }
        foreach ($definition->getArguments() as $a) {
            $value = $input->getArgument($a->getName());
            $result->args[] = (object) [
                'kind' => $a->isArray() ? 'strings' : ($value === null ? 'none' : 'string'),
                'value' => is_string($value) ? $value : '', 'values' => is_array($value) ? $value : [],
            ];
        }
        foreach ($input->parentOptions as $name => $value) {
            $result->globals[] = self::entry($p->globals[$name], $value);
        }
        foreach ($options as $name => $value) {
            $o = $p->options[$node][$name];
            $result->{$o->global ? 'globals' : 'opts'}[] = self::entry($o, $value);
        }
        return $result;
    }

    private static function entry(\stdClass $o, mixed $value): \stdClass
    {
        return (object) [
            'key' => $o->key, 'kind' => is_bool($value) ? 'bool' : (is_array($value) ? 'strings' : 'string'),
            'bool' => $o->kind !== 'negate' && $value === true,
            'text' => is_string($value) ? $value : '', 'strings' => is_array($value) ? $value : [],
        ];
    }
}
