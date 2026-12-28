//! clap と CliParser の同期 Leaf を接続する。
use crate::cli_parser::{self as bc, BehaviorError, WireList, WireRow, WireValue as V};
use clap::{
    error::{ContextKind, ContextValue, ErrorKind},
    parser::ValueSource,
    Arg, ArgAction, ArgMatches, Command,
};
use std::{
    cell::RefCell,
    collections::HashMap,
    convert::Infallible,
    mem,
    sync::{Arc, Mutex},
};

type Reply = Result<V, BehaviorError>;

fn row<const N: usize>(fields: [(&'static str, V); N]) -> V {
    V::Row(WireRow {
        entries: fields.into_iter().map(|(k, v)| (k.into(), v)).collect(),
    })
}
fn list(items: Vec<V>) -> V {
    V::List(WireList { items })
}
fn text(value: impl Into<String>) -> V {
    V::Str(value.into().into())
}
fn string(value: V) -> String {
    let V::Str(s) = value else { unreachable!() };
    s.into_owned()
}
fn strings(value: V) -> Vec<String> {
    let V::List(l) = value else { unreachable!() };
    l.items.into_iter().map(string).collect()
}

struct Node {
    path: Vec<String>,
    children: HashMap<String, usize>,
    action: bool,
}

#[derive(Default)]
pub struct Parser {
    root: Command,
    nodes: Vec<Node>,
    has_shadowed: bool,
    /// 集める global の id と、受け取った値。clap は子の値で親の値を置き換える。
    collected: Vec<(String, Arc<Mutex<Vec<String>>>)>,
}

// BC の同期呼び出しにはレシーバーがない。所有権は呼び出しの間だけ移す。
thread_local! { static ACTIVE: RefCell<Parser> = RefCell::default(); }

struct Binding<'a>(&'a mut Parser);
impl Drop for Binding<'_> {
    fn drop(&mut self) {
        ACTIVE.with_borrow_mut(|p| mem::swap(p, self.0));
    }
}
impl Parser {
    fn bind(&mut self) -> Binding<'_> {
        ACTIVE.with_borrow_mut(|p| mem::swap(p, self));
        Binding(self)
    }
    pub fn new(
        commands: Vec<bc::CommandRegistration>,
        options: Vec<bc::OptionRegistration>,
        args: Vec<bc::ArgumentRegistration>,
        version: &str,
    ) -> Self {
        let mut parser = Self::default();
        {
            let _binding = parser.bind();
            bc::registerCommands(commands).expect("command registrations");
            bc::registerOptions(options).expect("option registrations");
            bc::registerArguments(args).expect("argument registrations");
        }
        parser.root = parser
            .root
            .version(version.to_owned())
            .propagate_version(true);
        parser
    }
    pub fn parse(&mut self, argv: &[String]) -> bc::ParsedCommand {
        let version = self.root.get_version().unwrap_or_default().to_owned();
        let _binding = self.bind();
        bc::parse(argv.to_vec(), version).expect("parsed command")
    }
    fn command(&mut self, node: usize) -> &mut Command {
        let mut cmd = &mut self.root;
        for name in &self.nodes[node].path {
            cmd = cmd.find_subcommand_mut(name).unwrap();
        }
        cmd
    }
}

fn register(
    mut input: WireRow,
    field: &str,
    add: impl FnOnce(&mut Parser, usize, &mut WireRow),
) -> Reply {
    let Some(V::Row(mut r)) = input.take(field) else {
        unreachable!()
    };
    let node = r.take("node").unwrap().int_or_none().unwrap();
    ACTIVE.with_borrow_mut(|p| add(p, node as usize, &mut r));
    Ok(row([("node", V::Int(node))]))
}

#[allow(non_snake_case)]
pub fn leaf_AddCommand(input: WireRow) -> Reply {
    register(input, "command", |p, node, r| {
        let name = string(r.take("name").unwrap());
        let action = !string(r.take("action").unwrap()).is_empty();
        let mut cmd = Command::new(name.clone())
            .about(string(r.take("description").unwrap()))
            .args_override_self(true)
            .disable_version_flag(true);
        if r.take("longHelp").unwrap().bool_or_none().unwrap() {
            cmd = cmd.disable_help_flag(true).arg(
                Arg::new("help")
                    .long("help")
                    .action(ArgAction::Help)
                    .help("Print help"),
            );
        }
        if node == 0 {
            p.root = cmd.no_binary_name(true);
        } else {
            let parent = r.take("parent").unwrap().int_or_none().unwrap() as usize;
            p.nodes[parent].children.insert(name, node);
            let current = p.command(parent);
            *current = mem::take(current).subcommand(cmd);
        }
        p.nodes.push(Node {
            path: strings(r.take("path").unwrap()),
            action,
            children: HashMap::new(),
        });
    })
}

#[allow(non_snake_case)]
pub fn leaf_AddOption(input: WireRow) -> Reply {
    register(input, "option", |p, node, r| {
        let key = string(r.take("key").unwrap());
        let short = string(r.take("short").unwrap());
        let long = string(r.take("long").unwrap());
        let global = r.take("global").unwrap().bool_or_none().unwrap();
        let kind = string(r.take("kind").unwrap());
        let scope = if global { "g" } else { "o" };
        let id = format!("{scope}:{key}");
        let repeatable = r.take("repeatable").unwrap().bool_or_none().unwrap();
        let seen = Arc::new(Mutex::new(Vec::new()));
        if global && repeatable {
            p.collected.push((id.clone(), seen.clone()));
        }
        let cmd = p.command(node);
        let mut arg = match kind.as_str() {
            "version" => Arg::new(id).action(ArgAction::Version),
            "negate" => {
                let mut no = Arg::new(format!("{scope}!{key}")).action(ArgAction::SetFalse);
                if cmd.get_arguments().any(|a| a.get_id().as_str() == id) {
                    no = no.overrides_with(id);
                }
                no
            }
            "value" => Arg::new(id).value_name(key).action(
                if repeatable {
                    ArgAction::Append
                } else {
                    ArgAction::Set
                },
            ),
            _ => Arg::new(id).action(ArgAction::SetTrue),
        };
        if global && repeatable {
            arg = arg.value_parser(move |value: &str| {
                seen.lock().unwrap().push(value.to_owned());
                Ok::<_, Infallible>(value.to_owned())
            });
        }
        if let Some(c) = short.strip_prefix('-').and_then(|s| s.chars().next()) {
            arg = arg.short(c);
        }
        if let Some(s) = long.strip_prefix("--") {
            arg = arg.long(s.to_owned());
        }
        let shadowed = r.take("shadowedAt").unwrap().int_or_none().unwrap();
        arg = arg
            .allow_negative_numbers(r.take("numeric").unwrap().bool_or_none().unwrap())
            .help(string(r.take("description").unwrap()));
        if shadowed >= 0 {
            p.has_shadowed = true;
            let skip = &p.nodes[shadowed as usize].path[0];
            for child in p.root.get_subcommands_mut() {
                if child.get_name() != skip {
                    *child = mem::take(child).arg(arg.clone().global(true));
                }
            }
            p.root = mem::take(&mut p.root).arg(arg);
        } else {
            *cmd = mem::take(cmd).arg(arg.global(global));
        }
    })
}

#[allow(non_snake_case)]
pub fn leaf_AddArgument(input: WireRow) -> Reply {
    register(input, "argument", |p, node, r| {
        let name = string(r.take("name").unwrap());
        let required = r.take("required").unwrap().bool_or_none().unwrap();
        let mut arg = Arg::new(format!("a:{name}"))
            .value_name(name)
            .required(required)
            .allow_negative_numbers(r.take("numeric").unwrap().bool_or_none().unwrap())
            .help(string(r.take("description").unwrap()));
        if r.take("variadic").unwrap().bool_or_none().unwrap() {
            arg = arg.num_args(1..).action(ArgAction::Append);
        }
        let cmd = p.command(node);
        *cmd = mem::take(cmd).arg(arg);
    })
}

fn values(m: &ArgMatches, id: &str) -> V {
    list(
        m.get_many::<String>(id)
            .into_iter()
            .flatten()
            .map(text)
            .collect(),
    )
}
#[derive(Default)]
struct Output {
    node: usize,
    kind: &'static str,
    code: &'static str,
    message: String,
    args: Vec<V>,
    opts: Vec<V>,
    globals: Vec<V>,
}
impl Output {
    fn wire(self) -> V {
        row([
            ("node", V::Int(self.node as i64)),
            ("kind", text(self.kind)),
            ("errorCode", text(self.code)),
            ("message", text(self.message)),
            ("args", list(self.args)),
            ("opts", list(self.opts)),
            ("globals", list(self.globals)),
        ])
    }
    fn matched(mut self, cmd: &Command, m: &ArgMatches) -> Self {
        self.kind = "action";
        for arg in cmd.get_arguments() {
            let id = arg.get_id().as_str();
            let explicit = m.value_source(id) == Some(ValueSource::CommandLine);
            let many = matches!(arg.get_action(), ArgAction::Append);
            if arg.is_positional() {
                self.args.push(row([
                    (
                        "kind",
                        text(if many {
                            "strings"
                        } else if explicit {
                            "string"
                        } else {
                            "none"
                        }),
                    ),
                    (
                        "value",
                        text(if explicit && !many {
                            m.get_one::<String>(id).unwrap().as_str()
                        } else {
                            ""
                        }),
                    ),
                    ("values", if many { values(m, id) } else { list(vec![]) }),
                ]));
            } else if explicit {
                let dst = if id.starts_with('g') {
                    &mut self.globals
                } else {
                    &mut self.opts
                };
                dst.push(option_entry(arg, m));
            }
        }
        self
    }
}

fn option_entry(arg: &Arg, m: &ArgMatches) -> V {
    let id = arg.get_id().as_str();
    let many = matches!(arg.get_action(), ArgAction::Append);
    let single = matches!(arg.get_action(), ArgAction::Set);
    row([
        ("key", text(&id[2..])),
        (
            "kind",
            text(if many {
                "strings"
            } else if single {
                "string"
            } else {
                "bool"
            }),
        ),
        ("bool", V::Bool(!many && !single && m.get_flag(id))),
        (
            "text",
            text(if single {
                m.get_one::<String>(id).unwrap().as_str()
            } else {
                ""
            }),
        ),
        ("strings", if many { values(m, id) } else { list(vec![]) }),
    ])
}

/// 打った語と値は含めず、clap が挙げる宣言された名前だけを添える。
fn did_you_mean(error: &clap::Error) -> String {
    let mut names: Vec<String> = [ContextKind::SuggestedSubcommand, ContextKind::SuggestedArg]
        .into_iter()
        .filter_map(|kind| error.get(kind))
        .flat_map(|value| match value {
            ContextValue::String(name) => vec![name.clone()],
            ContextValue::Strings(names) => names.clone(),
            _ => Vec::new(),
        })
        .collect();
    names.sort();
    names.dedup();
    match names.as_slice() {
        [] => String::new(),
        [name] => format!("\n(Did you mean {name}?)"),
        _ => format!("\n(Did you mean one of {}?)", names.join(", ")),
    }
}

#[allow(non_snake_case)]
pub fn leaf_Parse(mut input: WireRow) -> Reply {
    let argv = strings(input.take("argv").unwrap());
    Ok(ACTIVE.with_borrow_mut(|p| {
        let mut out = Output::default();
        for (_, seen) in &p.collected {
            seen.lock().unwrap().clear();
        }
        let matches = match p.root.try_get_matches_from_mut(argv) {
            Ok(m) => m,
            Err(e) => {
                match e.kind() {
                    ErrorKind::DisplayHelp => {
                        out.kind = "help";
                        out.message = e.to_string();
                    }
                    ErrorKind::DisplayVersion => {
                        out.kind = "version";
                        out.message = e.to_string();
                    }
                    kind => {
                        out.kind = "usageError";
                        out.code = match kind {
                            ErrorKind::InvalidSubcommand => "commander.unknownCommand",
                            ErrorKind::MissingRequiredArgument => "commander.missingArgument",
                            // UnknownArgument は余分な位置引数も含み、TooManyValues はフラグの値にも使われる。
                            _ => "commander.usageError",
                        };
                        out.message = format!("Invalid arguments{}", did_you_mean(&e));
                    }
                }
                return out.wire();
            }
        };
        let mut m = &matches;
        while let Some((name, child)) = m.subcommand() {
            // 子の起動時に親専用の明示値を黙って破棄しない。
            if m.ids().any(|id| {
                id.as_str().starts_with('o')
                    && m.value_source(id.as_str()) == Some(ValueSource::CommandLine)
            }) {
                out.kind = "usageError";
                out.code = "commander.usageError";
                out.message = "Invalid arguments".into();
                return out.wire();
            }
            out.node = p.nodes[out.node].children[name];
            m = child;
        }
        if p.has_shadowed && out.node != 0 {
            // 衝突のため自動伝播しない global は、子で上書きされていない親の明示値を残す。
            for arg in p.root.get_arguments().filter(|a| !a.is_global_set()) {
                let id = arg.get_id().as_str();
                if id.starts_with('g')
                    && matches.value_source(id) == Some(ValueSource::CommandLine)
                    && !(m.try_contains_id(id).is_ok()
                        && m.value_source(id) == Some(ValueSource::CommandLine))
                {
                    out.globals.push(option_entry(arg, &matches));
                }
            }
        }
        for (id, seen) in &p.collected {
            if m.try_contains_id(id).is_ok()
                && m.value_source(id) == Some(ValueSource::CommandLine)
            {
                // 子の値で置き換わった、親で受けた分を先に渡す。
                let seen = seen.lock().unwrap();
                let before = seen.len() - m.get_many::<String>(id).unwrap().len();
                if before > 0 {
                    out.globals.push(row([
                        ("key", text(&id[2..])),
                        ("kind", text("strings")),
                        ("bool", V::Bool(false)),
                        ("text", text("")),
                        ("strings", list(seen[..before].iter().map(text).collect())),
                    ]));
                }
            }
        }
        let action = p.nodes[out.node].action;
        let cmd = p.command(out.node);
        if action {
            out.matched(cmd, m).wire()
        } else {
            out.kind = "none";
            out.message = cmd
                .render_help()
                .to_string()
                .trim_end_matches('\n')
                .to_owned();
            out.wire()
        }
    }))
}
