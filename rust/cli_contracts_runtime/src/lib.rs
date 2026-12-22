//! 生成した登録列を clap で解析し、契約の検査とハンドラーの実行を行う。

pub mod cli_parser;
pub mod cli_program;
mod parser;
pub use parser::Parser;
pub mod client;
pub mod json;
pub mod program;

pub use client::{
    arg_string, command_args, exec, exec_with, format_number, option_args, ExecOptions, ExecResult,
    Stdio,
};
pub use json::{arr, num, obj, quote, stringify, Object, Value};
pub use program::{
    introspect, Arg, Command, Dispatch, Invocation, Outcome, Program, ProgramOptions, UsageError,
    UsageErrorHandler,
};

/// The version of cli-contracts this runtime belongs to.
pub const VERSION: &str = "0.37.21";
