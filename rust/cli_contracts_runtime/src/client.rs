//! The command wrappers' side: running a CLI with the arguments a wrapper
//! built, and writing a number as an argument the way the TypeScript
//! wrapper's `String(value)` does.

use std::process::Command;

/// The outcome of running a CLI.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ExecResult {
    pub exit_code: i32,
    pub stdout: String,
    pub stderr: String,
}

/// How a CLI a command wrapper runs uses the standard streams.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub enum Stdio {
    /// The result holds what the CLI writes to stdout and stderr (the default).
    #[default]
    Pipe,
    /// The CLI reads and writes this process's stdin, stdout and stderr, and
    /// the result holds its exit code only.
    Inherit,
}

/// How a command wrapper runs the CLI: `cwd` is the working directory of its
/// process (this process's when `None`), and `stdio` how it uses the standard
/// streams.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct ExecOptions {
    pub cwd: Option<String>,
    pub stdio: Stdio,
}

/// Runs an executable with arguments, with the default [`ExecOptions`].
pub fn exec(executable: &str, args: &[String]) -> ExecResult {
    exec_with(executable, args, &ExecOptions::default())
}

/// Runs an executable with arguments, as `options` sets. A CLI that cannot be
/// started, or is ended by a signal, has exit code 1. With [`Stdio::Inherit`],
/// `stdout` and `stderr` are empty.
pub fn exec_with(executable: &str, args: &[String], options: &ExecOptions) -> ExecResult {
    let mut command = Command::new(executable);
    command.args(args);
    if let Some(cwd) = &options.cwd {
        command.current_dir(cwd);
    }
    let ran = match options.stdio {
        Stdio::Pipe => command
            .output()
            .map(|output| (output.status, output.stdout, output.stderr)),
        Stdio::Inherit => command
            .status()
            .map(|status| (status, Vec::new(), Vec::new())),
    };
    match ran {
        Ok((status, stdout, stderr)) => ExecResult {
            exit_code: status.code().unwrap_or(1),
            stdout: String::from_utf8_lossy(&stdout).into_owned(),
            stderr: String::from_utf8_lossy(&stderr).into_owned(),
        },
        Err(_) => ExecResult {
            exit_code: 1,
            stdout: String::new(),
            stderr: String::new(),
        },
    }
}

/// Whether a CLI's parser may read a value as an option: two characters or
/// more, beginning with `-`.
fn maybe_option(value: &str) -> bool {
    value.len() > 1 && value.starts_with('-')
}

/// An option's flag and one value: `--name=value` when the value may be read
/// as an option, `--name value` otherwise.
pub fn option_args(flag: &str, value: String) -> Vec<String> {
    if maybe_option(&value) {
        vec![format!("{flag}={value}")]
    } else {
        vec![flag.to_string(), value]
    }
}

/// The command's path, its positional arguments and its options. When a
/// positional argument may be read as an option, the options come first and
/// the positional arguments after `--`.
pub fn command_args(path: &[&str], positionals: Vec<String>, options: Vec<String>) -> Vec<String> {
    let mut args: Vec<String> = path.iter().map(|p| p.to_string()).collect();
    if positionals.iter().any(|p| maybe_option(p)) {
        args.extend(options);
        args.push("--".to_string());
        args.extend(positionals);
    } else {
        args.extend(positionals);
        args.extend(options);
    }
    args
}

/// Writes a number as JavaScript's `String(n)` does (Number::toString: the
/// shortest digits that read back as the number, in fixed notation from 1e-7
/// up to 1e21 and exponential notation outside).
pub fn format_number(f: f64) -> String {
    if f.is_nan() {
        return "NaN".to_string();
    }
    if f.is_infinite() {
        return if f > 0.0 { "Infinity" } else { "-Infinity" }.to_string();
    }
    if f == 0.0 {
        return "0".to_string();
    }
    let sign = if f < 0.0 { "-" } else { "" };
    // d.ddde±x: the shortest digits and the exponent.
    let e = format!("{:e}", f.abs());
    let (mantissa, exp) = e.split_once('e').expect("exponential notation");
    let digits: String = mantissa.chars().filter(|c| *c != '.').collect();
    let exp: i32 = exp.parse().expect("exponent");
    let k = digits.len() as i32;
    let n = exp + 1;
    let out = if k <= n && n <= 21 {
        format!("{digits}{}", "0".repeat((n - k) as usize))
    } else if 0 < n && n <= 21 {
        format!("{}.{}", &digits[..n as usize], &digits[n as usize..])
    } else if -6 < n && n <= 0 {
        format!("0.{}{digits}", "0".repeat((-n) as usize))
    } else {
        let m = if k > 1 {
            format!("{}.{}", &digits[..1], &digits[1..])
        } else {
            digits.clone()
        };
        format!("{m}e{}{}", if n - 1 < 0 { "-" } else { "+" }, (n - 1).abs())
    };
    format!("{sign}{out}")
}

/// Writes a value as an argument the way JavaScript's `String(value)` does:
/// a list as its items joined by commas (null as nothing), an object as
/// `[object Object]`.
pub fn arg_string(value: &crate::json::Value) -> String {
    use crate::json::Value;
    match value {
        Value::Null => "null".to_string(),
        Value::Bool(b) => b.to_string(),
        Value::Number(text) => text.clone(),
        Value::String(s) => s.clone(),
        Value::Array(items) => items
            .iter()
            .map(|item| match item {
                Value::Null => String::new(),
                other => arg_string(other),
            })
            .collect::<Vec<_>>()
            .join(","),
        Value::Object(_) => "[object Object]".to_string(),
    }
}
