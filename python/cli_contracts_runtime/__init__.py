"""cli-contracts が生成する Python プログラムとコマンドラッパーのランタイム。"""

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

__version__ = "0.37.20"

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
