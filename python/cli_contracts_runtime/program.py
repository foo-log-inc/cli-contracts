"""The program's side of the CliProgram behaviors (cli-contracts
``src/behaviors/cli-program.ts``), generated into ``cli_program.py``.

How an invocation comes out is the ``parse_invocation`` behavior, which follows
the rules of commander 14 over the command tree the generated program passes
in. The TypeScript program generated from the same contract is commander
itself; test/conformance compares the two. This module gives the behaviors
their inputs and carries out what they return: it writes the text, runs the
handler and exits. It also finds whether the files the invocation names exist.
"""

from __future__ import annotations

import os
import sys
from dataclasses import dataclass
from datetime import datetime, timezone
from typing import IO, Any, Callable, Dict, List, Optional

from .cli_program import check_files, extract_document, parse_invocation
from .cli_program import introspect as _introspect
from .jsonvalue import stringify


@dataclass
class UsageError:
    """An invocation the program rejects. ``code`` is commander's code for the error."""

    code: str
    message: str
    exit_code: int = 1


@dataclass
class Command:
    """The command an invocation was rejected at. ``command_id`` is the contract
    command's id; empty for a group or the program."""

    name: str
    command_id: str = ""


@dataclass
class Invocation:
    """What a command's handler receives: the argument values (a string, None
    for an optional argument not given, a list for a variadic one), the
    command's own option values (commander's ``opts()``) and those of the
    command and its ancestors, an ancestor's value replacing the command's
    (``optsWithGlobals()``)."""

    args: List[Any]
    opts: Dict[str, Any]
    globals: Dict[str, Any]


@dataclass
class Outcome:
    exit_code: int = 0
    prompt: Optional[str] = None


Dispatch = Callable[[str, Invocation], Outcome]
# Ends an invocation the program rejects: writes what the contract declares for
# invalid arguments to the stream given (the stderr the program writes its errors
# to, the one given to ``run``) and returns the exit code.
UsageErrorHandler = Callable[[UsageError, Command, IO[str]], int]


def _with_files(inv: Dict[str, Any]) -> Dict[str, Any]:
    """The invocation once the files it names that must exist have been looked
    for (the check_files behavior): rejected when one does not exist."""
    if not inv["files"]:
        return inv
    return check_files(inv, [os.path.exists(f["path"]) for f in inv["files"]])


def _arguments(items: List[Dict[str, Any]]) -> List[Any]:
    """The arguments as a handler receives them."""
    return [list(a["values"]) if a["kind"] == "strings" else a["value"] if a["kind"] == "string" else None for a in items]


def _options(entries: List[Dict[str, Any]]) -> Dict[str, Any]:
    """The option values as a handler receives them."""
    return {
        e["key"]: e["bool"] if e["kind"] == "bool" else e["text"] if e["kind"] == "string" else list(e["strings"])
        for e in entries
    }


class Program:
    """A generated program: the command tree (``nodes``, and the ``levels`` of
    steps to parse it in), the version ``--version`` writes, and what
    ``--introspect`` and the built-in extract command write."""

    def __init__(
        self,
        nodes: List[Dict[str, Any]],
        levels: List[int],
        version: str,
        dispatch: Dispatch,
        on_usage_error: Optional[UsageErrorHandler] = None,
        policy: Optional[Dict[str, Any]] = None,
        extract: Any = None,
    ) -> None:
        self.nodes = nodes
        self.levels = levels
        self.version = version
        self.dispatch = dispatch
        self.on_usage_error = on_usage_error
        self.policy = policy or {}
        self.extract = extract

    def run(self, argv: List[str], stdout: Optional[IO[str]] = None, stderr: Optional[IO[str]] = None) -> int:
        """Parses an invocation, runs what it names and returns the exit code."""
        out = stdout or sys.stdout
        err = stderr or sys.stderr
        inv = _with_files(parse_invocation(self.nodes, self.levels, self.version, list(argv)))
        kind = inv["kind"]
        if kind in ("help", "version"):
            out.write(inv["stdout"])
            err.write(inv["stderr"])
            return int(inv["exitCode"])
        if kind == "usageError":
            if self.on_usage_error is not None:
                return self.on_usage_error(
                    UsageError(code=inv["errorCode"], message=inv["message"], exit_code=int(inv["exitCode"])),
                    Command(name=inv["commandName"], command_id=inv["commandId"]),
                    err,
                )
            err.write(inv["stderr"])
            return int(inv["exitCode"])
        if kind == "extract":
            return self._run_extract(_arguments(inv["args"]), inv["opts"], out, err)
        if kind == "introspect":
            result = introspect(inv["commandId"], self.policy.get(inv["commandId"]), _options(inv["globals"]))
            out.write(stringify(result, 2) + "\n")
            return 0
        if kind == "run":
            outcome = self.dispatch(
                inv["commandId"],
                Invocation(args=_arguments(inv["args"]), opts=_options(inv["opts"]), globals=_options(inv["globals"])),
            )
            if inv["showPrompt"] and outcome.prompt is not None:
                out.write(outcome.prompt + "\n")
            return outcome.exit_code
        return 0

    def main(self) -> None:
        """Runs the program with the process's arguments and exits with its exit code."""
        sys.exit(self.run(sys.argv[1:]))

    def _run_extract(self, args: List[Any], opts: List[Dict[str, Any]], out: IO[str], err: IO[str]) -> int:
        """Runs the built-in extract command: writes what the CliProgram.extract_document
        behavior returns, at the time of the invocation."""
        ids = list(args[0]) if args and isinstance(args[0], list) else []
        result = extract_document(self.extract, ids, opts)
        now = _iso_now()
        out.write(result["stdout"].replace(_EXTRACTED_AT_JSON, now).replace(EXTRACTED_AT, now))
        err.write(result["stderr"])
        return int(result["exitCode"])


EXTRACTED_AT = "\x00cli-contracts:extractedAt\x00"
"""Stands where the time of the invocation goes in the output of the built-in
extract command; the program writes the time in its place."""
_EXTRACTED_AT_JSON = "\\u0000cli-contracts:extractedAt\\u0000"


def _iso_now() -> str:
    """The time as JavaScript's ``Date.prototype.toISOString`` writes it."""
    now = datetime.now(timezone.utc)
    return now.strftime("%Y-%m-%dT%H:%M:%S.") + f"{now.microsecond // 1000:03d}Z"


def _option_value(v: Any) -> Dict[str, Any]:
    """An option value as the policy derivation reads it."""
    if isinstance(v, bool):
        return {"kind": "bool", "bool": v, "string": None, "strings": []}
    if isinstance(v, str):
        return {"kind": "string", "bool": False, "string": v, "strings": []}
    if isinstance(v, list):
        return {"kind": "strings", "bool": False, "string": None, "strings": list(v)}
    return {"kind": "other", "bool": False, "string": None, "strings": []}


def _put(out: Dict[str, Any], key: str, v: Any) -> None:
    if v is not None:
        out[key] = v


def _read_effect(r: Dict[str, Any]) -> Dict[str, Any]:
    out: Dict[str, Any] = {"kind": r["kind"]}
    if r["kind"] == "option-file":
        _put(out, "option", r["option"])
        _put(out, "path", r["path"])
    else:
        _put(out, "target", r["target"])
        _put(out, "description", r["description"])
    out["source"] = r["source"]
    return out


def _write_effect(w: Dict[str, Any]) -> Dict[str, Any]:
    out: Dict[str, Any] = {"kind": w["kind"]}
    if w["kind"] == "option-file":
        _put(out, "option", w["option"])
        _put(out, "path", w["path"])
        _put(out, "mode", w["mode"])
    else:
        _put(out, "target", w["target"])
        _put(out, "description", w["description"])
        _put(out, "overwrite", w["overwrite"])
        _put(out, "destructive", w["destructive"])
        _put(out, "idempotent", w["idempotent"])
        _put(out, "idempotency_key", w["idempotencyKey"])
        _put(out, "idempotent_note", w["idempotentNote"])
    out["source"] = w["source"]
    return out


def _network_effect(n: Dict[str, Any]) -> Dict[str, Any]:
    out: Dict[str, Any] = {}
    _put(out, "description", n["description"])
    _put(out, "domains", None if n["domains"] is None else list(n["domains"]))
    _put(out, "idempotent", n["idempotent"])
    _put(out, "idempotency_key", n["idempotencyKey"])
    _put(out, "idempotent_note", n["idempotentNote"])
    out["source"] = n["source"]
    return out


def _derived_policy(p: Dict[str, Any]) -> Dict[str, Any]:
    """The derived policy with the keys of the result a program writes. ``network``
    and ``requires_secrets`` are listed when not empty, ``execution_mode`` when set."""
    out: Dict[str, Any] = {
        "risk_level": p["riskLevel"],
        "requires_confirmation": p["requiresConfirmation"],
        "idempotent": p["idempotent"],
        "side_effects": list(p["sideEffects"]),
        "reads": [_read_effect(r) for r in p["reads"]],
        "writes": [_write_effect(w) for w in p["writes"]],
    }
    if p["network"]:
        out["network"] = [_network_effect(n) for n in p["network"]]
    if p["executionMode"] is not None:
        out["execution_mode"] = p["executionMode"]
    if p["requiresSecrets"]:
        out["requires_secrets"] = list(p["requiresSecrets"])
    return out


def introspect(command_id: str, definition: Dict[str, Any], option_values: Dict[str, Any]) -> Dict[str, Any]:
    """Derives a command's policy from the option values the program parsed for
    it (the CliProgram.introspect behavior), as the object ``--introspect`` writes."""
    values = {
        opt["key"]: _option_value(option_values[opt["key"]])
        for opt in definition["options"]
        if option_values.get(opt["key"]) is not None
    }
    result = _introspect(command_id, definition, values)
    return {
        "command": result["command"],
        "active_options": list(result["activeOptions"]),
        "policy": _derived_policy(result["policy"]),
    }


def outcome(result: Any) -> Outcome:
    """The outcome of what a handler returned: None (exit 0), an exit code, a
    prompt (exit 0; written with ``--show-prompt``), or an exit code and a
    prompt."""
    if result is None:
        return Outcome()
    if isinstance(result, bool):
        raise TypeError("a handler returns an exit code, not a bool")
    if isinstance(result, int):
        return Outcome(exit_code=result)
    if isinstance(result, str):
        return Outcome(prompt=result)
    if isinstance(result, tuple) and len(result) == 2:
        return Outcome(exit_code=result[0], prompt=result[1])
    raise TypeError(f"a handler returns None, an exit code or a prompt, not {result!r}")
