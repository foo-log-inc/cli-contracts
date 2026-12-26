package cliparser

import (
	"bytes"
	"context"
	"errors"
	"sort"
	"strconv"
	"strings"

	"github.com/spf13/cobra"
	"github.com/spf13/pflag"
)

// Registrations は生成時に親から子の順で確定した登録列。
type Registrations struct {
	Commands []CommandRegistration
	Options  []OptionRegistration
	Args     []ArgumentRegistration
}

type parserKey struct{}
type command struct {
	cmd    *cobra.Command
	args   []ArgumentRegistration
	opts   map[string]Entry
	min    int
	action bool
}
type parser struct {
	commands []*command
	indexes  map[*cobra.Command]int64
	globals  map[string]Entry
	selected *command
	operands []string
}

func (r Registrations) Read(argv []string, version string) (ParsedCommand, error) {
	p := &parser{indexes: make(map[*cobra.Command]int64), globals: make(map[string]Entry)}
	ctx := context.WithValue(context.Background(), parserKey{}, p)
	if _, err := RegisterCommands(ctx, r.Commands); err != nil {
		return ParsedCommand{}, err
	}
	if _, err := RegisterOptions(ctx, r.Options); err != nil {
		return ParsedCommand{}, err
	}
	if _, err := RegisterArguments(ctx, r.Args); err != nil {
		return ParsedCommand{}, err
	}
	return Parse(ctx, argv, version)
}

func registered(node int64) WireValue { return WireRowOf([]WireField{{"node", WireInt(node)}}) }

func Leaf_AddCommand(ctx context.Context, payload WireRow) (WireValue, error) {
	p := ctx.Value(parserKey{}).(*parser)
	in := payload.ProbeRow("command").Got
	node := in.ProbeInt("node").Got
	parent := in.ProbeInt("parent").Got
	cmd := &cobra.Command{Use: in.ProbeString("name").Got, Short: in.ProbeString("description").Got,
		SilenceErrors: true, SilenceUsage: true, SuggestionsMinimumDistance: 2,
		CompletionOptions: cobra.CompletionOptions{DisableDefaultCmd: true},
	}
	if in.ProbeBool("longHelp").Got {
		cmd.Flags().Bool("help", false, "help for "+cmd.Name())
	}
	c := &command{cmd: cmd, action: in.ProbeString("action").Got != "", opts: make(map[string]Entry)}
	p.indexes[cmd] = node
	p.commands = append(p.commands, c)
	if parent >= 0 {
		p.commands[parent].cmd.AddCommand(cmd)
	}
	// Cobra が選んだ command のみを値に変換する。handler は契約検査後に実行する。
	cmd.Run = func(_ *cobra.Command, args []string) { p.selected = c; p.operands = args }
	cmd.Args = cobra.NoArgs
	return registered(node), nil
}

func Leaf_AddOption(ctx context.Context, payload WireRow) (WireValue, error) {
	p := ctx.Value(parserKey{}).(*parser)
	in := payload.ProbeRow("option").Got
	node := in.ProbeInt("node").Got
	c := p.commands[node]
	flags, values := c.cmd.Flags(), c.opts
	shadowed := in.ProbeInt("shadowedAt").Got
	if in.ProbeBool("global").Got {
		values = p.globals
		if shadowed < 0 {
			flags = c.cmd.PersistentFlags()
		} else {
			// 子と衝突する flag は親で消費してから子に渡す。
			c.cmd.TraverseChildren = true
		}
	}
	name := strings.TrimPrefix(in.ProbeString("long").Got, "--")
	short := strings.TrimPrefix(in.ProbeString("short").Got, "-")
	key, kind := in.ProbeString("key").Got, in.ProbeString("kind").Got
	usage := in.ProbeString("description").Got
	repeat := in.ProbeBool("repeatable").Got
	switch kind {
	case "version":
		flags.BoolP(name, short, false, usage)
	case "value":
		flags.FuncP(name, short, usage, func(s string) error {
			if repeat {
				values[key] = Entry{Key: key, Kind: "strings", Strings: append(values[key].Strings, s)}
			} else {
				values[key] = Entry{Key: key, Kind: "string", Text: s}
			}
			return nil
		})
	default:
		flags.BoolFuncP(name, short, usage, func(s string) error {
			b, err := strconv.ParseBool(s)
			if err != nil {
				return err
			}
			values[key] = Entry{Key: key, Kind: "bool", Bool: b != (kind == "negate")}
			return nil
		})
	}
	if shadowed >= 0 {
		for _, child := range c.cmd.Commands() {
			if p.indexes[child] != shadowed {
				child.PersistentFlags().AddFlag(flags.Lookup(name))
			}
		}
	}
	return registered(node), nil
}

func Leaf_AddArgument(ctx context.Context, payload WireRow) (WireValue, error) {
	p := ctx.Value(parserKey{}).(*parser)
	in := payload.ProbeRow("argument").Got
	node := in.ProbeInt("node").Got
	c := p.commands[node]
	a := ArgumentRegistration{Name: in.ProbeString("name").Got, Required: in.ProbeBool("required").Got, Variadic: in.ProbeBool("variadic").Got}
	c.args = append(c.args, a)
	name := a.Name
	if a.Variadic {
		name += "..."
	}
	if !a.Required {
		name = "[" + name + "]"
	}
	c.cmd.Use += " " + name
	if a.Required {
		c.min++
	}
	if a.Variadic {
		c.cmd.Args = cobra.MinimumNArgs(c.min)
	} else {
		c.cmd.Args = cobra.RangeArgs(c.min, len(c.args))
	}
	return registered(node), nil
}

func stringsWire(values []string) WireValue {
	items := make([]WireValue, len(values))
	for i, v := range values {
		items[i] = WireStr(v)
	}
	return WireListOf(items)
}

func entriesWire(values map[string]Entry) WireValue {
	items := make([]WireValue, 0, len(values))
	for _, v := range values {
		items = append(items, WireRowOf([]WireField{{"key", WireStr(v.Key)}, {"kind", WireStr(v.Kind)}, {"bool", WireBool(v.Bool)}, {"text", WireStr(v.Text)}, {"strings", stringsWire(v.Strings)}}))
	}
	return WireListOf(items)
}

func argumentsWire(c *command, args []string) WireValue {
	items := make([]WireValue, 0, len(c.args))
	for i, a := range c.args {
		var v Argument
		switch {
		case a.Variadic:
			v.Kind = "strings"
			if i < len(args) {
				v.Values = args[i:]
			}
		case i < len(args):
			v.Kind = "string"
			v.Value = args[i]
		default:
			v.Kind = "none"
		}
		items = append(items, WireRowOf([]WireField{{"kind", WireStr(v.Kind)}, {"value", WireStr(v.Value)}, {"values", stringsWire(v.Values)}}))
	}
	return WireListOf(items)
}

func Leaf_Parse(ctx context.Context, payload WireRow) (WireValue, error) {
	p := ctx.Value(parserKey{}).(*parser)
	root := p.commands[0].cmd
	var output bytes.Buffer
	root.SetOut(&output)
	root.SetErr(&output)
	version := payload.ProbeString("version").Got
	for _, c := range p.commands {
		c.cmd.Version = version
		c.cmd.SetVersionTemplate("{{.Version}}\n")
	}
	// BC の WireList を Cobra の []string に変換する。値の解釈は Cobra が行う。
	list := payload.ProbeList("argv").Got
	argv := make([]string, list.Len())
	for i := range argv {
		argv[i] = list.ElemString(i).Got
	}
	root.SetArgs(argv)
	selected, err := root.ExecuteContextC(ctx)
	node := p.indexes[selected]
	c := p.commands[node]
	kind, code, message := "action", "", ""
	switch {
	case err != nil:
		kind, code, message = "usageError", "commander.usageError", "error: invalid arguments"
		var unknown *pflag.NotExistError
		if errors.As(err, &unknown) {
			code = "commander.unknownOption"
			message = "error: unknown option"
			if name := unknown.GetSpecifiedName(); len(name) > 1 {
				message += didYouMean(similarFlags(selected, name), "--")
			}
		} else if words := selected.Flags().Args(); len(words) > 0 && selected.HasAvailableSubCommands() {
			message += didYouMean(selected.SuggestionsFor(words[0]), "")
		}
	case p.selected == nil:
		kind = "help"
		if selected.Flags().Changed("version") {
			kind = "version"
		}
		message = output.String()
	case !c.action:
		kind = "none"
		_ = selected.Help()
		message = strings.TrimRight(output.String(), "\n")
	}
	return WireRowOf([]WireField{{"node", WireInt(node)}, {"kind", WireStr(kind)}, {"args", argumentsWire(c, p.operands)}, {"opts", entriesWire(c.opts)}, {"globals", entriesWire(p.globals)}, {"errorCode", WireStr(code)}, {"message", WireStr(message)}}), nil
}

// similarFlags は Cobra の subcommand の候補の基準を flag の名前に使う。
func similarFlags(cmd *cobra.Command, typed string) []string {
	names := &cobra.Command{SuggestionsMinimumDistance: 2}
	cmd.Flags().VisitAll(func(f *pflag.Flag) {
		if f.Name != typed && !f.Hidden {
			names.AddCommand(&cobra.Command{Use: f.Name, Run: func(*cobra.Command, []string) {}})
		}
	})
	return names.SuggestionsFor(typed)
}

// didYouMean は打った語と値を含めず、宣言された名前だけを添える。
func didYouMean(names []string, prefix string) string {
	if len(names) == 0 {
		return ""
	}
	listed := make([]string, len(names))
	for i, name := range names {
		listed[i] = prefix + name
	}
	sort.Strings(listed)
	if len(listed) == 1 {
		return "\n(Did you mean " + listed[0] + "?)"
	}
	return "\n(Did you mean one of " + strings.Join(listed, ", ") + "?)"
}
