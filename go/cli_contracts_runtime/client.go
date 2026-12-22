package cli_contracts_runtime

import (
	"bytes"
	"errors"
	"math"
	"os"
	"os/exec"
	"reflect"
	"strconv"
	"strings"
)

// The command wrappers' side: running a CLI with the arguments a wrapper
// built, and writing a number as an argument the way the TypeScript wrapper's
// String(value) does.

// ExecResult is the outcome of running a CLI.
type ExecResult struct {
	ExitCode int
	Stdout   string
	Stderr   string
}

// Stdio is how a CLI a command wrapper runs uses the standard streams.
type Stdio string

const (
	// StdioPipe (the default, also the empty value): the result holds what the CLI writes to stdout and stderr.
	StdioPipe Stdio = "pipe"
	// StdioInherit: the CLI reads and writes this process's stdin, stdout and stderr, and the result holds its exit code only.
	StdioInherit Stdio = "inherit"
)

// ExecOptions is how a command wrapper runs the CLI: Cwd is the working
// directory of its process (this process's when empty), and Stdio how it uses
// the standard streams.
type ExecOptions struct {
	Cwd   string
	Stdio Stdio
}

// Exec runs an executable with arguments, as the first of opts sets (the
// defaults without it). A CLI that cannot be started, or is ended by a signal,
// has exit code 1. With StdioInherit, Stdout and Stderr are empty.
func Exec(executable string, args []string, opts ...ExecOptions) ExecResult {
	var o ExecOptions
	if len(opts) > 0 {
		o = opts[0]
	}
	cmd := exec.Command(executable, args...)
	cmd.Dir = o.Cwd
	var stdout, stderr bytes.Buffer
	if o.Stdio == StdioInherit {
		cmd.Stdin, cmd.Stdout, cmd.Stderr = os.Stdin, os.Stdout, os.Stderr
	} else {
		cmd.Stdout = &stdout
		cmd.Stderr = &stderr
	}
	err := cmd.Run()
	code := 0
	if err != nil {
		code = 1
		var exitErr *exec.ExitError
		if errors.As(err, &exitErr) && exitErr.ExitCode() >= 0 {
			code = exitErr.ExitCode()
		}
	}
	return ExecResult{ExitCode: code, Stdout: stdout.String(), Stderr: stderr.String()}
}

// FormatInt writes an integer as JavaScript's String(n) does.
func FormatInt(n int64) string {
	return strconv.FormatInt(n, 10)
}

// FormatNumber writes a number as JavaScript's String(n) does
// (Number::toString: the shortest digits that read back as the number, in
// fixed notation from 1e-7 up to 1e21 and exponential notation outside).
func FormatNumber(f float64) string {
	switch {
	case math.IsNaN(f):
		return "NaN"
	case math.IsInf(f, 1):
		return "Infinity"
	case math.IsInf(f, -1):
		return "-Infinity"
	case f == 0:
		return "0"
	}
	sign := ""
	if f < 0 {
		sign = "-"
		f = -f
	}
	// d.ddde±x: the shortest digits and the exponent.
	e := strconv.FormatFloat(f, 'e', -1, 64)
	mantissa, expText, _ := strings.Cut(e, "e")
	digits := strings.Replace(mantissa, ".", "", 1)
	exp, _ := strconv.Atoi(expText)
	k := len(digits)
	n := exp + 1
	var out string
	switch {
	case k <= n && n <= 21:
		out = digits + strings.Repeat("0", n-k)
	case 0 < n && n <= 21:
		out = digits[:n] + "." + digits[n:]
	case -6 < n && n <= 0:
		out = "0." + strings.Repeat("0", -n) + digits
	default:
		expSign := "+"
		exp := n - 1
		if exp < 0 {
			expSign = "-"
			exp = -exp
		}
		m := digits[:1]
		if k > 1 {
			m += "." + digits[1:]
		}
		out = m + "e" + expSign + strconv.Itoa(exp)
	}
	return sign + out
}

// ArgString writes a value as an argument the way JavaScript's String(value)
// does: a number in JavaScript's notation, a list as its items joined by
// commas, an object as "[object Object]".
func ArgString(v any) string {
	switch x := v.(type) {
	case nil:
		return "null"
	case string:
		return x
	case bool:
		if x {
			return "true"
		}
		return "false"
	case int:
		return strconv.Itoa(x)
	case int64:
		return FormatInt(x)
	case float64:
		return FormatNumber(x)
	case Number:
		return string(x)
	case *Object, map[string]any:
		return "[object Object]"
	}
	rv := reflect.ValueOf(v)
	switch rv.Kind() {
	case reflect.Pointer, reflect.Interface:
		if rv.IsNil() {
			return "null"
		}
		return ArgString(rv.Elem().Interface())
	case reflect.Slice, reflect.Array:
		items := make([]string, rv.Len())
		for i := range items {
			item := rv.Index(i)
			if (item.Kind() == reflect.Pointer || item.Kind() == reflect.Interface) && item.IsNil() {
				continue
			}
			items[i] = ArgString(item.Interface())
		}
		return strings.Join(items, ",")
	case reflect.String:
		return rv.String()
	}
	return "[object Object]"
}

// maybeOption reports whether a CLI's parser may read a value as an option:
// two characters or more, beginning with "-".
func maybeOption(v string) bool {
	return len(v) > 1 && strings.HasPrefix(v, "-")
}

// OptionArgs is an option's flag and one value: "--name=value" when the value
// may be read as an option, "--name value" otherwise.
func OptionArgs(flag, value string) []string {
	if maybeOption(value) {
		return []string{flag + "=" + value}
	}
	return []string{flag, value}
}

// CommandArgs is the command's path, its positional arguments and its
// options. When a positional argument may be read as an option, the options
// come first and the positional arguments after "--".
func CommandArgs(path, positionals, options []string) []string {
	args := append([]string{}, path...)
	for _, p := range positionals {
		if maybeOption(p) {
			args = append(append(args, options...), "--")
			return append(args, positionals...)
		}
	}
	return append(append(args, positionals...), options...)
}
