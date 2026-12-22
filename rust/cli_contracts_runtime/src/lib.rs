//! The runtime of the Rust programs and command wrappers cli-contracts
//! generates from a CLI contract. A generated program holds its command tree
//! and dispatches to its handlers; this crate parses an invocation over the
//! tree by commander's rules, so the program behaves as the TypeScript program
//! generated from the same contract.

pub mod cli_program;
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
pub const VERSION: &str = "0.37.16";
