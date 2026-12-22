"""The runtime of the Python programs and command wrappers cli-contracts
generates from a CLI contract. A generated program holds its command tree
and dispatches to its handlers; this package parses an invocation over the
tree by commander's rules (the CliProgram behaviors, generated into
cli_program.py), so the program behaves as the TypeScript program generated
from the same contract."""

from .client import ExecOptions, ExecResult, arg_string, command_args, exec_cli, format_number, option_args

from .jsonvalue import Number, quote, stringify

from .typing_compat import NotRequired
from .program import (
    Command,
    Invocation,
    Outcome,
    introspect,
    Program,
    UsageError,
    outcome,
)

__version__ = "0.37.19"

__all__ = [
    "Command",
    "ExecOptions",
    "ExecResult",
    "Invocation",
    "NotRequired",
    "Number",
    "Outcome",
    "Program",
    "UsageError",
    "arg_string",
    "command_args",
    "exec_cli",
    "format_number",
    "introspect",
    "option_args",
    "outcome",
    "quote",
    "stringify",
    "__version__",
]
