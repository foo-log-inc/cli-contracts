//! The program's side of the `CliProgram` behaviors (cli-contracts
//! `src/behaviors/cli-program.ts`), generated into `cli_program`.
//!
//! How an invocation comes out is the `parseInvocation` behavior, which follows
//! the rules of commander 14 over the command tree the generated program passes
//! in. The TypeScript program generated from the same contract is commander
//! itself; test/conformance compares the two. This module gives the behaviors
//! their inputs and carries out what they return: it writes the text, runs the
//! handler and exits. It also finds whether the files the invocation names exist.

use std::collections::{BTreeMap, HashMap};
use std::io::Write;
use std::time::{SystemTime, UNIX_EPOCH};

use crate::cli_program;
use crate::cli_program::{Entry, ExtractSpec, NodeSpec, OptionValue, PolicyDef};
use crate::json::{stringify, Object, Value};

/// An invocation the program rejects: an unknown option or command, an option
/// without its value, a missing or an excess argument, a value outside the
/// contract's enum or that does not match its pattern, a broken constraint, a
/// file that must exist and does not, no subcommand of a command that has
/// subcommands (code `commander.help`, the command's help as the message).
/// `code` is commander's code for the error.
#[derive(Debug, Clone, PartialEq)]
pub struct UsageError {
    pub code: String,
    pub message: String,
    pub exit_code: i32,
}

/// The command an invocation was rejected at.
#[derive(Debug, Clone, PartialEq)]
pub struct Command {
    pub name: String,
    /// The contract command's id; empty for a group or the program.
    pub command_id: String,
}

/// Ends an invocation the program rejects: writes what the contract declares
/// for invalid arguments to the writer given (the stderr the program writes its
/// errors to, the one given to `run`) and returns the exit code. The program
/// then writes nothing of its own.
pub type UsageErrorHandler = Box<dyn FnMut(&UsageError, &Command, &mut dyn Write) -> i32>;

/// The options of a program.
#[derive(Default)]
pub struct ProgramOptions {
    /// Without it, the program writes the error's message and exits 1.
    pub on_usage_error: Option<UsageErrorHandler>,
}

/// The value a handler receives for an argument.
#[derive(Debug, Clone, PartialEq)]
pub enum Arg {
    /// An optional argument not given.
    Absent,
    One(String),
    /// A variadic argument's values (empty when none is given).
    Many(Vec<String>),
}

impl Arg {
    /// A required argument's value.
    pub fn value(&self) -> String {
        match self {
            Arg::One(s) => s.clone(),
            _ => String::new(),
        }
    }

    /// An optional argument's value, `None` when it is not given.
    pub fn optional(&self) -> Option<String> {
        match self {
            Arg::One(s) => Some(s.clone()),
            _ => None,
        }
    }

    /// A variadic argument's values.
    pub fn values(&self) -> Vec<String> {
        match self {
            Arg::Many(v) => v.clone(),
            _ => Vec::new(),
        }
    }
}

/// What a command's handler receives.
#[derive(Debug, Clone, PartialEq)]
pub struct Invocation {
    pub args: Vec<Arg>,
    /// The command's own option values (commander's `opts()`).
    pub opts: Object,
    /// The option values of the command and its ancestors, an ancestor's value
    /// replacing the command's (commander's `optsWithGlobals()`).
    pub globals: Object,
}

/// What a handler returns: the exit code, and for a command that takes
/// `--adapter`, the prompt it built (written with `--show-prompt`).
#[derive(Debug, Clone, PartialEq, Default)]
pub struct Outcome {
    pub exit_code: i32,
    pub prompt: Option<String>,
}

/// A generated program: its command tree (`nodes`, and the `levels` of steps to
/// parse it in), the version `--version` writes, and what `--introspect` and the
/// built-in extract command write.
pub struct Program {
    pub nodes: Vec<NodeSpec>,
    pub levels: Vec<i64>,
    pub version: String,
    pub options: ProgramOptions,
    /// The policy definitions by command id.
    pub policy: HashMap<String, PolicyDef>,
    pub extract: Option<ExtractSpec>,
}

/// Runs a contract command: given its id and invocation, returns the outcome.
pub type Dispatch<'a> = dyn FnMut(&str, &Invocation) -> Outcome + 'a;

impl Program {
    /// Parses an invocation, runs what it names and returns the exit code.
    pub fn run(
        &mut self,
        argv: &[String],
        stdout: &mut dyn Write,
        stderr: &mut dyn Write,
        dispatch: &mut Dispatch<'_>,
    ) -> i32 {
        let inv = with_files(
            cli_program::parseInvocation(
                self.nodes.clone(),
                self.levels.clone(),
                self.version.clone(),
                argv.to_vec(),
            )
            .expect("the behavior is total over its input"),
        );
        let code = match inv.kind.as_str() {
            "help" | "version" => {
                let _ = stdout.write_all(inv.stdout.as_bytes());
                let _ = stderr.write_all(inv.stderr.as_bytes());
                inv.exitCode as i32
            }
            "usageError" => match self.options.on_usage_error.as_mut() {
                Some(handler) => handler(
                    &UsageError {
                        code: inv.errorCode.clone(),
                        message: inv.message.clone(),
                        exit_code: inv.exitCode as i32,
                    },
                    &Command {
                        name: inv.commandName.clone(),
                        command_id: inv.commandId.clone(),
                    },
                    stderr,
                ),
                None => {
                    let _ = stderr.write_all(inv.stderr.as_bytes());
                    inv.exitCode as i32
                }
            },
            "extract" => self.run_extract(&arguments(&inv.args), inv.opts.clone(), stdout, stderr),
            "introspect" => {
                let definition = self
                    .policy
                    .get(&inv.commandId)
                    .expect("a command that introspects has a policy definition");
                let result = introspect(&inv.commandId, definition, &options(&inv.globals));
                let _ = stdout.write_all(format!("{}\n", stringify(&result, 2)).as_bytes());
                0
            }
            "run" => {
                let outcome = dispatch(
                    &inv.commandId,
                    &Invocation {
                        args: arguments(&inv.args),
                        opts: options(&inv.opts),
                        globals: options(&inv.globals),
                    },
                );
                if inv.showPrompt {
                    if let Some(prompt) = outcome.prompt {
                        let _ = stdout.write_all(format!("{prompt}\n").as_bytes());
                    }
                }
                outcome.exit_code
            }
            _ => 0,
        };
        let _ = stdout.flush();
        let _ = stderr.flush();
        code
    }

    /// Runs the built-in extract command: writes what the
    /// `CliProgram.extractDocument` behavior returns, at the time of the
    /// invocation.
    fn run_extract(
        &self,
        args: &[Arg],
        opts: Vec<cli_program::Entry>,
        stdout: &mut dyn Write,
        stderr: &mut dyn Write,
    ) -> i32 {
        let spec = self
            .extract
            .as_ref()
            .expect("the program has the built-in extract command");
        let result = cli_program::extractDocument(
            spec.clone(),
            args.first().map(|a| a.values()).unwrap_or_default(),
            opts,
        )
        .expect("the behavior is total over its input");
        let now = iso_now();
        let out = result
            .stdout
            .replace(EXTRACTED_AT_JSON, &now)
            .replace(EXTRACTED_AT, &now);
        let _ = stdout.write_all(out.as_bytes());
        let _ = stderr.write_all(result.stderr.as_bytes());
        result.exitCode as i32
    }
}

/// The invocation once the files it names that must exist have been looked for
/// (the checkFiles behavior): rejected when one does not exist.
fn with_files(inv: cli_program::Invocation) -> cli_program::Invocation {
    if inv.files.is_empty() {
        return inv;
    }
    let present = inv
        .files
        .iter()
        .map(|f| std::path::Path::new(&f.path).exists())
        .collect();
    cli_program::checkFiles(inv, present).expect("the behavior is total over its input")
}

/// The arguments as a handler receives them.
fn arguments(items: &[cli_program::Argument]) -> Vec<Arg> {
    items
        .iter()
        .map(|a| match a.kind.as_str() {
            "strings" => Arg::Many(a.values.clone()),
            "string" => Arg::One(a.value.clone()),
            _ => Arg::Absent,
        })
        .collect()
}

/// The option values as a handler receives them.
fn options(entries: &[Entry]) -> Object {
    let mut o = Object::new();
    for e in entries {
        let value = match e.kind.as_str() {
            "bool" => Value::Bool(e.bool),
            "string" => Value::String(e.text.clone()),
            _ => Value::from(e.strings.clone()),
        };
        o.set(&e.key, value);
    }
    o
}

/// Stands where the time of the invocation goes in the output of the built-in
/// extract command; the program writes the time in its place.
pub const EXTRACTED_AT: &str = "\u{0}cli-contracts:extractedAt\u{0}";
/// `EXTRACTED_AT` as it appears inside a JSON string.
const EXTRACTED_AT_JSON: &str = "\\u0000cli-contracts:extractedAt\\u0000";

/// The time as JavaScript's `Date.prototype.toISOString` writes it.
fn iso_now() -> String {
    let elapsed = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default();
    let millis = elapsed.subsec_millis();
    let secs = elapsed.as_secs() as i64;
    let days = secs.div_euclid(86_400);
    let rem = secs.rem_euclid(86_400);
    // Civil date from days since 1970-01-01 (Howard Hinnant's algorithm).
    let z = days + 719_468;
    let era = z.div_euclid(146_097);
    let doe = z.rem_euclid(146_097);
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let day = doy - (153 * mp + 2) / 5 + 1;
    let month = if mp < 10 { mp + 3 } else { mp - 9 };
    let year = yoe + era * 400 + i64::from(month <= 2);
    format!(
        "{year:04}-{month:02}-{day:02}T{:02}:{:02}:{:02}.{millis:03}Z",
        rem / 3600,
        rem % 3600 / 60,
        rem % 60
    )
}

/// An option value as the policy derivation reads it.
fn option_value(v: &Value) -> OptionValue {
    match v {
        Value::Bool(b) => OptionValue {
            kind: "bool".to_string(),
            bool: *b,
            ..Default::default()
        },
        Value::String(s) => OptionValue {
            kind: "string".to_string(),
            string: Some(s.clone()),
            ..Default::default()
        },
        Value::Array(items) => OptionValue {
            kind: "strings".to_string(),
            strings: items
                .iter()
                .filter_map(|item| match item {
                    Value::String(s) => Some(s.clone()),
                    _ => None,
                })
                .collect(),
            ..Default::default()
        },
        _ => OptionValue {
            kind: "other".to_string(),
            ..Default::default()
        },
    }
}

fn strings(items: &[String]) -> Value {
    Value::Array(items.iter().cloned().map(Value::String).collect())
}

/// Sets the key when the value is present.
fn put(o: &mut Object, key: &str, v: Option<Value>) {
    if let Some(v) = v {
        o.set(key, v);
    }
}

fn put_string(o: &mut Object, key: &str, v: &Option<String>) {
    put(o, key, v.clone().map(Value::String));
}

fn put_bool(o: &mut Object, key: &str, v: &Option<bool>) {
    put(o, key, v.map(Value::Bool));
}

fn read_effect(r: &cli_program::ReadEffect) -> Value {
    let mut o = Object::new();
    o.set("kind", Value::String(r.kind.clone()));
    if r.kind == "option-file" {
        put_string(&mut o, "option", &r.option);
        put_string(&mut o, "path", &r.path);
    } else {
        put_string(&mut o, "target", &r.target);
        put_string(&mut o, "description", &r.description);
    }
    o.set("source", Value::String(r.source.clone()));
    Value::Object(o)
}

fn write_effect(w: &cli_program::WriteEffect) -> Value {
    let mut o = Object::new();
    o.set("kind", Value::String(w.kind.clone()));
    if w.kind == "option-file" {
        put_string(&mut o, "option", &w.option);
        put_string(&mut o, "path", &w.path);
        put_string(&mut o, "mode", &w.mode);
    } else {
        put_string(&mut o, "target", &w.target);
        put_string(&mut o, "description", &w.description);
        put_bool(&mut o, "overwrite", &w.overwrite);
        put_bool(&mut o, "destructive", &w.destructive);
        put_bool(&mut o, "idempotent", &w.idempotent);
        put_string(&mut o, "idempotency_key", &w.idempotencyKey);
        put_string(&mut o, "idempotent_note", &w.idempotentNote);
    }
    o.set("source", Value::String(w.source.clone()));
    Value::Object(o)
}

fn network_effect(n: &cli_program::NetworkEffect) -> Value {
    let mut o = Object::new();
    put_string(&mut o, "description", &n.description);
    put(&mut o, "domains", n.domains.as_deref().map(strings));
    put_bool(&mut o, "idempotent", &n.idempotent);
    put_string(&mut o, "idempotency_key", &n.idempotencyKey);
    put_string(&mut o, "idempotent_note", &n.idempotentNote);
    o.set("source", Value::String(n.source.clone()));
    Value::Object(o)
}

/// The derived policy with the keys of the result a program writes. `network`
/// and `requires_secrets` are listed when not empty, `execution_mode` when set.
fn derived_policy(p: &cli_program::DerivedPolicy) -> Value {
    let mut o = Object::new();
    o.set("risk_level", Value::String(p.riskLevel.clone()));
    o.set("requires_confirmation", Value::Bool(p.requiresConfirmation));
    o.set("idempotent", Value::Bool(p.idempotent));
    o.set("side_effects", strings(&p.sideEffects));
    o.set(
        "reads",
        Value::Array(p.reads.iter().map(read_effect).collect()),
    );
    o.set(
        "writes",
        Value::Array(p.writes.iter().map(write_effect).collect()),
    );
    if !p.network.is_empty() {
        o.set(
            "network",
            Value::Array(p.network.iter().map(network_effect).collect()),
        );
    }
    if let Some(mode) = &p.executionMode {
        o.set("execution_mode", Value::String(mode.clone()));
    }
    if !p.requiresSecrets.is_empty() {
        o.set("requires_secrets", strings(&p.requiresSecrets));
    }
    Value::Object(o)
}

/// Derives a command's policy from the option values the program parsed for it
/// (the `CliProgram.introspect` behavior), as the object `--introspect` writes.
pub fn introspect(command_id: &str, definition: &PolicyDef, option_values: &Object) -> Value {
    let values: BTreeMap<String, OptionValue> = definition
        .options
        .iter()
        .filter_map(|opt| match option_values.get(&opt.key) {
            None | Some(Value::Null) => None,
            Some(v) => Some((opt.key.clone(), option_value(v))),
        })
        .collect();
    let result = cli_program::introspect(command_id.to_string(), definition.clone(), values)
        .expect("the behavior is total over its input");
    let mut o = Object::new();
    o.set("command", Value::String(result.command.clone()));
    o.set("active_options", strings(&result.activeOptions));
    o.set("policy", derived_policy(&result.policy));
    Value::Object(o)
}
