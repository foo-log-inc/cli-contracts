#!/bin/sh
# The CLI the command wrapper calls that set how it runs (ClientCase.exec in cases.ts) run: writes the name of its
# working directory and each argument it receives on its own line, a line to stderr, and exits 4.
printf 'cwd=%s\n' "$(basename "$(pwd)")"
for a in "$@"; do printf '<%s>\n' "$a"; done
echo "stderr line" >&2
exit 4
