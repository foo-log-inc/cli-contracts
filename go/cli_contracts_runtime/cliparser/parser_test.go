package cliparser

import (
	"strings"
	"testing"
)

func TestSuggestionsNameOnlyDeclaredSubcommands(t *testing.T) {
	registrations := Registrations{Commands: []CommandRegistration{
		{Name: "acme", Node: 0, Parent: -1, HasChildren: true},
		{Name: "lint", Node: 1, Parent: 0, Action: "lint", CommandId: "lint"},
	}}
	cases := []struct {
		argv []string
		want string
	}{
		{[]string{"lnt"}, "error: invalid arguments\n(Did you mean lint?)"},
		{[]string{"lnt", "SECRETVALUE"}, "error: invalid arguments\n(Did you mean lint?)"},
		{[]string{"SECRETVALUE\n(Did you mean SECRETVALUE?)"}, "error: invalid arguments"},
		{[]string{"--lnit=SECRETVALUE"}, "error: unknown option"},
	}
	for _, c := range cases {
		parsed, err := registrations.Read(c.argv, "1.0.0")
		if err != nil {
			t.Fatal(err)
		}
		if parsed.Message != c.want || strings.Contains(parsed.Message, "SECRETVALUE") {
			t.Errorf("%q: got %q, want %q", c.argv, parsed.Message, c.want)
		}
	}
}
