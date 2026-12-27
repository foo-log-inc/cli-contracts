#!/usr/bin/env node

import { VERSION } from "./package-info.js";
import { createProgram } from "./generated/program.js";

const program = createProgram(async () => (await import("./cli-handlers.js")).handlers, VERSION, {
  onUsageError(error, command) {
    // No command named (none, or `help` given an unknown name): the program's help, as the program writes it.
    if (error.code === "commander.help") {
      process.stderr.write(`${error.message}\n`);
      return error.exitCode;
    }
    // Invalid arguments of a command that declares exit 2 for them, and of the program itself: it is no command
    // of the contract (it has no exits of its own), and every command of the contract declares 2 for them.
    if (command.exitCodes.length === 0 || command.exitCodes.includes(2)) {
      process.stderr.write(JSON.stringify({ code: "INVALID_ARGS", message: error.message }, null, 2) + "\n");
      return 2;
    }
    // No exit declared for it: the program's own message and exit.
    process.stderr.write(`${error.message}\n`);
    return error.exitCode;
  },
});
export const completion = program.parse();
