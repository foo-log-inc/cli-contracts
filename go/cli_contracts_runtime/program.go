package cli_contracts_runtime

import (
	"context"
	"io"
	"os"
	"strings"
	"time"

	"github.com/foo-log-inc/cli-contracts/go/cli_contracts_runtime/cliparser"
	"github.com/foo-log-inc/cli-contracts/go/cli_contracts_runtime/cliprogram"
)

// UsageError is an invocation the program rejects: an unknown option or
// command, an option without its value, a missing or an excess argument, a
// value outside the contract's enum or that does not match its pattern, a
// broken constraint, a file that must exist and does not, no subcommand of a
// command that has subcommands (code commander.help, the command's help as
// the message). 分類できない構文エラーの Code は commander.usageError。
type UsageError struct {
	Code     string
	Message  string
	ExitCode int
}

// Command is the command an invocation was rejected at.
type Command struct {
	Name string
	// CommandID is the contract command's id; empty for a group or the program.
	CommandID string
}

// ProgramOptions configure a program.
type ProgramOptions struct {
	// OnUsageError ends an invocation the program rejects: it writes what the
	// contract declares for invalid arguments to stderr, the writer the
	// program writes its errors to (the one given to Run), and returns the
	// exit code. The program then writes nothing of its own. Without it, the
	// program writes its message and exits 1.
	OnUsageError func(err UsageError, command *Command, stderr io.Writer) int
}

// Arg is the value a handler receives for an argument.
type Arg struct {
	// Present is false for an optional argument not given.
	Present bool
	Value   string
	// Values holds a variadic argument's values (empty when none is given).
	Values []string
}

// Optional returns an optional argument's value, nil when it is not given.
func (a Arg) Optional() *string {
	if !a.Present {
		return nil
	}
	v := a.Value
	return &v
}

// Invocation is what a command's handler receives.
type Invocation struct {
	Args []Arg
	// Opts holds the command's own option values (commander's opts()).
	Opts *Object
	// Globals holds the option values of the command and its ancestors, an
	// ancestor's value replacing the command's (commander's optsWithGlobals()).
	Globals *Object
}

// Outcome is what a handler returns: the exit code, and for a command that
// takes `--adapter`, the prompt it built (written with `--show-prompt`).
type Outcome struct {
	ExitCode int
	Prompt   *string
}

// Handler runs a contract command.
type Handler func(inv *Invocation) Outcome

// Program is a generated program.
type Program struct {
	Nodes         []cliprogram.NodeSpec
	Global        cliprogram.NodeSpec
	Registrations cliparser.Registrations
	// Handlers run the contract's commands, by command id.
	Handlers map[string]Handler
	Version  string
	Options  ProgramOptions
	// Policy holds the policy definitions by command id, for `--introspect`.
	Policy map[string]cliprogram.PolicyDef
	// Extract holds the output of the built-in extract command.
	Extract *cliprogram.ExtractSpec
}

// NewProgram returns the program.
func NewProgram(nodes []cliprogram.NodeSpec, global cliprogram.NodeSpec, registrations cliparser.Registrations, handlers map[string]Handler, version string, options ProgramOptions, policy map[string]cliprogram.PolicyDef, extract *cliprogram.ExtractSpec) *Program {
	return &Program{Nodes: nodes, Global: global, Registrations: registrations, Handlers: handlers, Version: version, Options: options, Policy: policy, Extract: extract}
}

// Main runs the program with the process's arguments and exits with its exit code.
func (p *Program) Main() {
	os.Exit(p.Run(os.Args[1:], os.Stdout, os.Stderr))
}

// Run parses an invocation, runs what it names and returns the exit code.
func (p *Program) Run(argv []string, stdout, stderr io.Writer) int {
	parsed, err := p.Registrations.Read(argv, p.Version)
	if err != nil {
		panic(err)
	}
	args := make([]cliprogram.Argument, len(parsed.Args))
	for i, arg := range parsed.Args {
		args[i] = cliprogram.Argument(arg)
	}
	entries := func(values []cliparser.Entry) []cliprogram.Entry {
		out := make([]cliprogram.Entry, len(values))
		for i, e := range values {
			out[i] = cliprogram.Entry(e)
		}
		return out
	}
	inv, err := cliprogram.ResolveInvocation(context.Background(), p.Nodes[parsed.Node], p.Global, parsed.Kind, args, entries(parsed.Opts), entries(parsed.Globals), parsed.ErrorCode, parsed.Message)
	if err != nil {
		panic(err) // the behavior is total over its input
	}
	inv = withFiles(inv)
	switch inv.Kind {
	case "help", "version":
		io.WriteString(stdout, inv.Stdout)
		io.WriteString(stderr, inv.Stderr)
		return int(inv.ExitCode)
	case "usageError":
		if p.Options.OnUsageError != nil {
			return p.Options.OnUsageError(
				UsageError{Code: inv.ErrorCode, Message: inv.Message, ExitCode: int(inv.ExitCode)},
				&Command{Name: inv.CommandName, CommandID: inv.CommandId},
				stderr,
			)
		}
		io.WriteString(stderr, inv.Stderr)
		return int(inv.ExitCode)
	case "extract":
		return p.extract(handlerArgs(inv.Args), inv.Opts, stdout, stderr)
	case "introspect":
		io.WriteString(stdout, Stringify(Introspect(inv.CommandId, p.Policy[inv.CommandId], object(inv.Globals)), 2)+"\n")
		return 0
	case "run":
		outcome := p.Handlers[inv.CommandId](&Invocation{Args: handlerArgs(inv.Args), Opts: object(inv.Opts), Globals: object(inv.Globals)})
		if inv.ShowPrompt && outcome.Prompt != nil {
			io.WriteString(stdout, *outcome.Prompt+"\n")
		}
		return outcome.ExitCode
	}
	return 0
}

// withFiles is the invocation once the files it names that must exist have
// been looked for (the CheckFiles behavior): rejected when one does not exist.
func withFiles(inv cliprogram.Invocation) cliprogram.Invocation {
	if len(inv.Files) == 0 {
		return inv
	}
	present := make([]bool, len(inv.Files))
	for i, f := range inv.Files {
		_, err := os.Stat(f.Path)
		present[i] = err == nil
	}
	checked, err := cliprogram.CheckFiles(context.Background(), inv, present)
	if err != nil {
		panic(err) // the behavior is total over its input
	}
	return checked
}

// handlerArgs are the arguments as a handler receives them.
func handlerArgs(items []cliprogram.Argument) []Arg {
	out := make([]Arg, len(items))
	for i, a := range items {
		switch a.Kind {
		case "strings":
			out[i] = Arg{Present: true, Values: append([]string{}, a.Values...)}
		case "string":
			out[i] = Arg{Present: true, Value: a.Value}
		}
	}
	return out
}

// object holds option values as a handler receives them.
func object(entries []cliprogram.Entry) *Object {
	o := NewObject()
	for _, e := range entries {
		switch e.Kind {
		case "bool":
			o.Set(e.Key, e.Bool)
		case "string":
			o.Set(e.Key, e.Text)
		default:
			o.Set(e.Key, append([]string{}, e.Strings...))
		}
	}
	return o
}

// ExtractedAt stands where the time of the invocation goes in the output of the
// built-in extract command; the program writes the time in its place.
const ExtractedAt = "\x00cli-contracts:extractedAt\x00"

// extractedAtJSON is ExtractedAt as it appears inside a JSON string.
const extractedAtJSON = `\u0000cli-contracts:extractedAt\u0000`

// isoNow is the time as JavaScript's Date.prototype.toISOString writes it.
func isoNow() string {
	return time.Now().UTC().Format("2006-01-02T15:04:05.000Z")
}

// extract runs the built-in extract command: it writes what the
// CliProgram.extractDocument behavior returns, at the time of the invocation.
func (p *Program) extract(args []Arg, opts []cliprogram.Entry, stdout, stderr io.Writer) int {
	result, err := cliprogram.ExtractDocument(context.Background(), *p.Extract, args[0].Values, opts)
	if err != nil {
		panic(err) // the behavior is total over its input
	}
	now := isoNow()
	io.WriteString(stdout, strings.ReplaceAll(strings.ReplaceAll(result.Stdout, extractedAtJSON, now), ExtractedAt, now))
	io.WriteString(stderr, result.Stderr)
	return int(result.ExitCode)
}

// optionValue is an option value as the policy derivation reads it.
func optionValue(v Value) cliprogram.OptionValue {
	switch x := v.(type) {
	case bool:
		return cliprogram.OptionValue{Kind: "bool", Bool: x, Strings: []string{}}
	case string:
		return cliprogram.OptionValue{Kind: "string", String: &x, Strings: []string{}}
	case []string:
		return cliprogram.OptionValue{Kind: "strings", Strings: x}
	}
	return cliprogram.OptionValue{Kind: "other", Strings: []string{}}
}

// Introspect derives a command's policy from the option values the program
// parsed for it (the CliProgram.introspect behavior), as the JSON object
// `--introspect` writes: a field that has no value is left out.
func Introspect(commandID string, definition cliprogram.PolicyDef, optionValues *Object) *Object {
	values := map[string]cliprogram.OptionValue{}
	for _, opt := range definition.Options {
		if v, ok := optionValues.Get(opt.Key); ok && v != nil {
			values[opt.Key] = optionValue(v)
		}
	}
	result, err := cliprogram.Introspect(context.Background(), commandID, definition, values)
	if err != nil {
		panic(err) // the behavior is total over its input
	}
	out := NewObject()
	out.Set("command", result.Command)
	out.Set("active_options", append([]string{}, result.ActiveOptions...))
	out.Set("policy", policyObject(result.Policy))
	return out
}

func setString(o *Object, key string, v *string) {
	if v != nil {
		o.Set(key, *v)
	}
}

func setBool(o *Object, key string, v *bool) {
	if v != nil {
		o.Set(key, *v)
	}
}

func readEffectObject(r cliprogram.ReadEffect) *Object {
	o := NewObject()
	o.Set("kind", r.Kind)
	if r.Kind == "option-file" {
		setString(o, "option", r.Option)
		setString(o, "path", r.Path)
	} else {
		setString(o, "target", r.Target)
		setString(o, "description", r.Description)
	}
	o.Set("source", r.Source)
	return o
}

func writeEffectObject(w cliprogram.WriteEffect) *Object {
	o := NewObject()
	o.Set("kind", w.Kind)
	if w.Kind == "option-file" {
		setString(o, "option", w.Option)
		setString(o, "path", w.Path)
		setString(o, "mode", w.Mode)
	} else {
		setString(o, "target", w.Target)
		setString(o, "description", w.Description)
		setBool(o, "overwrite", w.Overwrite)
		setBool(o, "destructive", w.Destructive)
		setBool(o, "idempotent", w.Idempotent)
		setString(o, "idempotency_key", w.IdempotencyKey)
		setString(o, "idempotent_note", w.IdempotentNote)
	}
	o.Set("source", w.Source)
	return o
}

func networkEffectObject(n cliprogram.NetworkEffect) *Object {
	o := NewObject()
	setString(o, "description", n.Description)
	if n.Domains != nil {
		o.Set("domains", append([]string{}, *n.Domains...))
	}
	setBool(o, "idempotent", n.Idempotent)
	setString(o, "idempotency_key", n.IdempotencyKey)
	setString(o, "idempotent_note", n.IdempotentNote)
	o.Set("source", n.Source)
	return o
}

// policyObject is the derived policy with the keys of the result a program
// writes. `network` and `requires_secrets` are listed when not empty,
// `execution_mode` when set.
func policyObject(p cliprogram.DerivedPolicy) *Object {
	reads := []Value{}
	for _, r := range p.Reads {
		reads = append(reads, readEffectObject(r))
	}
	writes := []Value{}
	for _, w := range p.Writes {
		writes = append(writes, writeEffectObject(w))
	}
	o := NewObject()
	o.Set("risk_level", p.RiskLevel)
	o.Set("requires_confirmation", p.RequiresConfirmation)
	o.Set("idempotent", p.Idempotent)
	o.Set("side_effects", append([]string{}, p.SideEffects...))
	o.Set("reads", reads)
	o.Set("writes", writes)
	if len(p.Network) > 0 {
		network := []Value{}
		for _, n := range p.Network {
			network = append(network, networkEffectObject(n))
		}
		o.Set("network", network)
	}
	if p.ExecutionMode != nil {
		o.Set("execution_mode", *p.ExecutionMode)
	}
	if len(p.RequiresSecrets) > 0 {
		o.Set("requires_secrets", append([]string{}, p.RequiresSecrets...))
	}
	return o
}
