"""argparse と生成された CliParser の接続。登録先は同期呼び出しの間だけ束縛する。"""

from __future__ import annotations

import argparse
import difflib
from contextvars import ContextVar


def _result(node, kind, message="", code=""):
    return dict(node=node, kind=kind, args=[], opts=[], globals=[], message=message, errorCode=code)


def _did_you_mean(typed, names, prefix=""):
    # 打った語と値は含めず、宣言された名前だけを添える。
    found = sorted(prefix + name for name in difflib.get_close_matches(typed, names) if name != typed)
    if not found:
        return ""
    return "\n(Did you mean " + ("one of " if len(found) > 1 else "") + ", ".join(found) + "?)"


class _Stop(Exception):
    pass


class _Parser(argparse.ArgumentParser):
    def __init__(self, *, command, add_help=True, **kwargs):
        super().__init__(**kwargs, description=command["description"], allow_abbrev=False,
                         add_help=add_help and not command["longHelp"],
                         argument_default=argparse.SUPPRESS, exit_on_error=False)
        if add_help and command["longHelp"]:
            self.add_argument("--help", action="help", help="show this help message and exit")
        self.node = command["node"]
        self.action = command["action"]
        self.positions = []
        self.prefix = None
        self.set_defaults(selected=self.node)
        if command["hasChildren"]:
            self.children = self.add_subparsers()
            if self.action:
                # 子と既定コマンドが共存する階層では global option だけを先に解決する。
                self.prefix = _Parser(prog=self.prog, command={**command, "hasChildren": False}, add_help=False)
                self.has_shadowed = False
                self.operands = _Parser(prog=self.prog, command={**command, "hasChildren": False})
                self.operands.print_help = self.print_help

    def print_help(self, file=None):
        raise _Stop(_result(self.node, "help", self.format_help()))

    def _check_value(self, action, value):
        if action is getattr(self, "children", None) and value not in action.choices:
            hint = _did_you_mean(value, list(action.choices))
            raise _Stop(_result(self.node, "usageError", "Invalid arguments" + hint, "commander.usageError"))
        super()._check_value(action, value)

    def error(self, message):
        raise _Stop(_result(self.node, "usageError", "Invalid arguments", "commander.usageError"))

    def parse_known_args(self, args=None, namespace=None):
        try:
            if self.prefix is not None:
                namespace, args = self.prefix.parse_known_args(args, namespace)
                if self.has_shadowed:
                    args.extend(vars(namespace).pop("remaining", ()))
                if not args or args[0] not in self.children.choices:
                    return self.operands.parse_known_args(args, namespace)
            return super().parse_known_args(args, namespace)
        except argparse.ArgumentError:
            self.error(None)


class _Version(argparse.Action):
    def __call__(self, parser, namespace, values, option_string=None):
        formatter = parser.formatter_class(prog=parser.prog)
        formatter.add_text(_active.get().version)
        raise _Stop(_result(parser.node, "version", formatter.format_help()))


class _Collect(argparse.Action):
    def __call__(self, parser, namespace, values, option_string=None):
        setattr(namespace, self.dest, [*getattr(namespace, self.dest, ()), values])
        _active.get().collected.setdefault(self.dest, []).append(values)


_active: ContextVar[Parser] = ContextVar("cli_parser")


class Parser:
    def __init__(self, registrations, version):
        from . import cli_parser
        self.commands = []
        self.version = version
        token = _active.set(self)
        try:
            cli_parser.register_commands(registrations["commands"])
            cli_parser.register_options(registrations["options"])
            cli_parser.register_arguments(registrations["args"])
        finally:
            _active.reset(token)

    def parse(self, argv):
        from . import cli_parser
        self.collected = {}
        token = _active.set(self)
        try:
            return cli_parser.parse(argv, self.version)
        finally:
            _active.reset(token)


def leaf_AddCommand(payload):
    c = payload["command"]
    commands = _active.get().commands
    parser = (_Parser(prog=c["name"], command=c) if c["parent"] < 0 else
              commands[c["parent"]].children.add_parser(c["name"], command=c, help=c["description"]))
    commands.append(parser)
    return {"node": c["node"]}


def leaf_AddOption(payload):
    o = payload["option"]
    commands = _active.get().commands
    flags = [f for f in (o["short"], o["long"]) if f]
    dest = ("g:" if o["global"] else "o:") + o["key"]
    kwargs = {"dest": dest, "help": o["description"].replace("%", "%%")}
    if o["kind"] == "version":
        kwargs.update(action=_Version, nargs=0)
    elif o["kind"] == "value":
        kwargs.update(action=_Collect if o["repeatable"] else "store", metavar=o["key"].upper())
    else:
        kwargs.update(action="store_false" if o["kind"] == "negate" else "store_true")
    for command in commands if o["global"] else [commands[o["node"]]]:
        if command.node == o["shadowedAt"]:
            continue
        command.add_argument(*flags, **kwargs)
        if command.prefix is not None:
            command.operands.add_argument(*flags, **kwargs)
            if o["global"]:
                command.prefix.add_argument(*flags, **kwargs)
                if o["shadowedAt"] >= 0 and not command.has_shadowed:
                    # 子の名前以降にある同名の option を親が先に消費しないようにする。
                    command.prefix.add_argument("remaining", nargs=argparse.REMAINDER)
                    command.has_shadowed = True
    return {"node": o["node"]}


def leaf_AddArgument(payload):
    a = payload["argument"]
    command = _active.get().commands[a["node"]]
    dest = "a:" + a["name"]
    nargs = ("+" if a["required"] else "*") if a["variadic"] else (None if a["required"] else "?")
    target = command.operands if command.prefix is not None else command
    target.add_argument(dest, nargs=nargs, metavar=a["name"], help=a["description"].replace("%", "%%"))
    command.positions.append((dest, a["variadic"]))
    return {"node": a["node"]}


def leaf_Parse(payload):
    commands = _active.get().commands
    try:
        args, rest = commands[0].parse_known_args(payload["argv"])
    except _Stop as stop:
        return stop.args[0]
    p = commands[args.selected]
    if rest:
        children = getattr(p, "children", None)
        if rest[0].startswith("-"):
            name = rest[0].partition("=")[0]
            longs = [s[2:] for s in p._option_string_actions if s.startswith("--")]
            hint = _did_you_mean(name[2:], longs, "--") if name.startswith("--") else ""
            return _result(p.node, "usageError", "Unknown option" + hint, "commander.unknownOption")
        hint = _did_you_mean(rest[0], list(children.choices)) if children else ""
        return _result(p.node, "usageError", "Invalid arguments" + hint, "commander.usageError")
    if not p.action:
        return _result(p.node, "none", p.format_help().rstrip("\n"))
    parsed = _result(p.node, "action")
    values = vars(args)
    for dest, many in p.positions:
        parsed["args"].append(dict(kind="strings" if many else "string" if dest in values else "none",
                                   value="" if many else values.get(dest, ""),
                                   values=values.get(dest, []) if many else []))
    for dest, value in values.items():
        if dest.startswith(("g:", "o:")):
            target = parsed["globals" if dest.startswith("g:") else "opts"]
            entry = dict(key=dest[2:], kind="bool", bool=False, strings=[], text="")
            if isinstance(value, list):
                # argparse は子の値で親の値を置き換えるので、親で受けた分を先に渡す。
                before = _active.get().collected[dest][:-len(value)]
                if before:
                    target.append({**entry, "kind": "strings", "strings": before})
                entry.update(kind="strings", strings=value)
            elif isinstance(value, str):
                entry.update(kind="string", text=value)
            else:
                entry["bool"] = value
            target.append(entry)
    return parsed
