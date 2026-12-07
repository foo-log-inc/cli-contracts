/**
 * The Behaviors of the Contract cli.document (contracts/cli-document.contract.yaml): the semantic rules of a cli-contract.yaml
 * document, written in the vocabulary of behavior-contracts. The Contract names each method with `sourceRef`; ssot-contracts takes
 * the source of the method from this file, so the file is not compiled on its own and declares no import.
 *
 * Each invariant reports one item for each place that breaks its rule, at the JSON Pointer of that place. A name in a JSON Pointer is
 * escaped as a token (RFC 6901: `~` as `~0`, `/` as `~1`). The commands of a command set are taken in the code point order of their
 * names (the order of `Object.keys` in behavior-contracts), except by duplicateCommandPath, whose report depends on the order: it takes
 * them in the order the document writes them, from the Instances of the Contract cli.command (the inverse Relation commands).
 *
 * behavior-contracts inlines an operation where it is called, and builds the result of a `map` or a `reduce` inside an expression by
 * copying the array at each element. So the invariants go over the commands with `filter` and `some`, which copy nothing for an element
 * that breaks no rule, and build items only for the commands that break the rule.
 */
export class CliContractsDocument {
  /** Each command set: its name, its JSON Pointer and the names of its commands. */
  @behavior static commandSets(self: Self): { set: string; base: string; ids: string[] }[] {
    const sets: { set: string; base: string; ids: string[] }[] = Object.keys(self.command_sets).map((s) => ({
      set: s,
      base: "/command_sets/" + (/[~\/]/.test(s) ? [...s].map((ch) => (ch === "/" ? "~1" : ch === "~" ? "~0" : ch)).join("") : s),
      ids: Object.keys(self.command_sets[s]?.commands ?? {}),
    }));
    return sets;
  }

  /**
   * Each list of options: the global options of each command set, then the options of each of its commands that has options. `base` is
   * the JSON Pointer of the list. The spellings of an option are the long flags it is given with: `--<name>`, and `--no-<name>` for a
   * boolean whose default is true.
   */
  @behavior static optionLists(self: Self): {
    base: string;
    options: { name: string; aliases: string[]; spellings: string[]; isBoolean: boolean; hasDefault: boolean; defaultIsBoolean: boolean }[];
  }[] {
    const sets = this.commandSets(self);
    const nested: {
      base: string;
      options: { name: string; aliases: string[]; spellings: string[]; isBoolean: boolean; hasDefault: boolean; defaultIsBoolean: boolean }[];
    }[][] = sets.map((cs) => [
      {
        base: cs.base + "/global_options",
        options: (self.command_sets[cs.set]?.global_options ?? []).map((o) => ({
          name: o.name,
          aliases: o.aliases ?? [],
          spellings:
            o.schema !== null && Wire.asString(o.schema.type) === "boolean" && Wire.asBool(o.schema.default) === true
              ? ["--" + o.name, "--no-" + o.name]
              : ["--" + o.name],
          isBoolean: o.schema !== null && Wire.asString(o.schema.type) === "boolean",
          hasDefault: o.schema !== null && Wire.typeOf(o.schema.default) !== "null",
          defaultIsBoolean: o.schema !== null && Wire.asBool(o.schema.default) !== null,
        })),
      },
      ...cs.ids
        .filter((c) => ((self.command_sets[cs.set]?.commands ?? {})[c]?.options ?? []).length > 0)
        .map((c) => ({
          base: cs.base + "/commands/" + (/[~\/]/.test(c) ? [...c].map((ch) => (ch === "/" ? "~1" : ch === "~" ? "~0" : ch)).join("") : c) + "/options",
          options: ((self.command_sets[cs.set]?.commands ?? {})[c]?.options ?? []).map((o) => ({
            name: o.name,
            aliases: o.aliases ?? [],
            spellings:
              o.schema !== null && Wire.asString(o.schema.type) === "boolean" && Wire.asBool(o.schema.default) === true
                ? ["--" + o.name, "--no-" + o.name]
                : ["--" + o.name],
            isBoolean: o.schema !== null && Wire.asString(o.schema.type) === "boolean",
            hasDefault: o.schema !== null && Wire.typeOf(o.schema.default) !== "null",
            defaultIsBoolean: o.schema !== null && Wire.asBool(o.schema.default) !== null,
          })),
        })),
    ]);
    const lists: {
      base: string;
      options: { name: string; aliases: string[]; spellings: string[]; isBoolean: boolean; hasDefault: boolean; defaultIsBoolean: boolean }[];
    }[] = nested.flat();
    return lists;
  }

  @behavior static emptyCommands(self: Self): VerdictWithItems {
    const sets = this.commandSets(self);
    const items: VerdictItem[] = sets
      .filter((cs) => cs.ids.length === 0)
      .map((cs) => ({ path: cs.base + "/commands", reason: "Command set \"" + cs.set + "\" has no commands" }));
    return items.length === 0
      ? { valid: true, reason: "", items: [] as VerdictItem[] }
      : { valid: false, reason: "", items: items };
  }

  @behavior static duplicateCommandPath(self: Self, commands: CliCommandElement[]): VerdictWithItems {
    const sets = this.commandSets(self);
    // The spelling of a command is its path joined with spaces, else its name with the dots replaced by spaces. Replacing the dots is
    // one-to-one on the names without a space, so only a command with a path or with a space in its name can share its spelling with
    // another command: the commands whose spelling is one of theirs are compared, in the order the document writes them (the order of
    // the Instances of cli.command, `commands`). A command spelled like a command before it is reported; the other one is the first
    // with that spelling.
    const nested: VerdictItem[][] = sets.map((cs) =>
      [
        commands
          .filter(
            (c) =>
              c.$commandSet === cs.set &&
              ((self.command_sets[cs.set]?.commands ?? {})[c.$name]?.path !== null || c.$name.indexOf(" ") >= 0),
          )
          .map((c) =>
            (self.command_sets[cs.set]?.commands ?? {})[c.$name]?.path === null
              ? [...c.$name].map((ch) => (ch === "." ? " " : ch)).join("")
              : ((self.command_sets[cs.set]?.commands ?? {})[c.$name]?.path ?? []).join(" "),
          ),
      ].reduce(
        (_none: VerdictItem[], special) =>
          commands
            .filter(
              (c) =>
                c.$commandSet === cs.set &&
                special.includes(
                  (self.command_sets[cs.set]?.commands ?? {})[c.$name]?.path === null
                    ? [...c.$name].map((ch) => (ch === "." ? " " : ch)).join("")
                    : ((self.command_sets[cs.set]?.commands ?? {})[c.$name]?.path ?? []).join(" "),
                ),
            )
            .map((c) => ({
              id: c.$name,
              spelled:
                (self.command_sets[cs.set]?.commands ?? {})[c.$name]?.path === null
                  ? [...c.$name].map((ch) => (ch === "." ? " " : ch)).join("")
                  : ((self.command_sets[cs.set]?.commands ?? {})[c.$name]?.path ?? []).join(" "),
            }))
            .reduce(
              (acc: { seen: { spelled: string; id: string }[]; items: VerdictItem[] }, v) =>
                acc.seen.some((e) => e.spelled === v.spelled)
                  ? {
                      seen: acc.seen,
                      items: [
                        ...acc.items,
                        {
                          path: cs.base + "/commands/" + (/[~\/]/.test(v.id) ? [...v.id].map((ch) => (ch === "/" ? "~1" : ch === "~" ? "~0" : ch)).join("") : v.id),
                          reason:
                            "Duplicate command path \"" +
                            v.spelled +
                            "\" (conflicts with \"" +
                            acc.seen.filter((e) => e.spelled === v.spelled).map((e) => e.id).join("") +
                            "\")",
                        },
                      ],
                    }
                  : { seen: [...acc.seen, { spelled: v.spelled, id: v.id }], items: acc.items },
              { seen: [] as { spelled: string; id: string }[], items: [] as VerdictItem[] },
            ).items,
        [] as VerdictItem[],
      ),
    );
    const items: VerdictItem[] = nested.flat();
    return items.length === 0
      ? { valid: true, reason: "", items: [] as VerdictItem[] }
      : { valid: false, reason: "", items: items };
  }

  @behavior static orphanGroup(self: Self): VerdictWithItems {
    const sets = this.commandSets(self);
    // A group of a command set that has commands, under which no command of the set is nested: no command has a path whose proper
    // prefix (its first segments joined with dots) is the group, and no command without a path has a name that starts with the group
    // and a dot.
    const nested: VerdictItem[][] = sets
      .filter((cs) => cs.ids.length > 0)
      .map((cs) =>
        Object.keys(self.command_sets[cs.set]?.groups ?? {})
          .filter(
            (g) =>
              !cs.ids.some((c) =>
                (self.command_sets[cs.set]?.commands ?? {})[c]?.path === null
                  ? c.startsWith(g + ".")
                  : ((self.command_sets[cs.set]?.commands ?? {})[c]?.path ?? [])
                      .reduce(
                        (p: { first: boolean; cur: string; out: string[] }, seg) => ({
                          first: false,
                          cur: p.first ? seg : p.cur + "." + seg,
                          out: p.first ? p.out : [...p.out, p.cur],
                        }),
                        { first: true, cur: "", out: [] as string[] },
                      )
                      .out.includes(g),
              ),
          )
          .map((g) => ({
            path: cs.base + "/groups/" + (/[~\/]/.test(g) ? [...g].map((ch) => (ch === "/" ? "~1" : ch === "~" ? "~0" : ch)).join("") : g),
            reason: "Group \"" + g + "\" has no commands nested under it; the group description will not be emitted",
          })),
      );
    const items: VerdictItem[] = nested.flat();
    return items.length === 0
      ? { valid: true, reason: "", items: [] as VerdictItem[] }
      : { valid: false, reason: "", items: items };
  }

  @behavior static invalidExitCode(self: Self): VerdictWithItems {
    const sets = this.commandSets(self);
    // The Schema admits one to three digits as the key of an exit, so a code above 255 has three digits and is greater than "255".
    const nested: VerdictItem[][] = sets.map((cs) =>
      cs.ids.reduce(
        (acc: VerdictItem[], c) => [
          ...acc,
          ...Object.keys((self.command_sets[cs.set]?.commands ?? {})[c]?.exits ?? {})
            .filter((code) => code.length === 3 && code > "255")
            .map((code) => ({
              path: cs.base + "/commands/" + (/[~\/]/.test(c) ? [...c].map((ch) => (ch === "/" ? "~1" : ch === "~" ? "~0" : ch)).join("") : c) + "/exits/" + code,
              reason: "Invalid exit code \"" + code + "\" (must be integer 0-255)",
            })),
        ],
        [] as VerdictItem[],
      ),
    );
    const items: VerdictItem[] = nested.flat();
    return items.length === 0
      ? { valid: true, reason: "", items: [] as VerdictItem[] }
      : { valid: false, reason: "", items: items };
  }

  @behavior static constraintUnknownReference(self: Self): VerdictWithItems {
    const sets = this.commandSets(self);
    // The names a constraint of a command may reference: its arguments, and its options and the global options with their aliases.
    const nested: VerdictItem[][] = sets.map((cs) =>
      cs.ids
        .filter((c) => (self.command_sets[cs.set]?.commands ?? {})[c]?.constraints !== null)
        .reduce(
          (acc: VerdictItem[], c) => [
            ...acc,
            ...[(self.command_sets[cs.set]?.commands ?? {})[c]].reduce(
              (_none: VerdictItem[], cmd) =>
                [
                  [
                    ...(cmd?.arguments ?? []).map((a) => a.name),
                    ...(cmd?.options ?? []).map((o) => [o.name, ...(o.aliases ?? [])]).flat(),
                    ...(self.command_sets[cs.set]?.global_options ?? []).map((o) => [o.name, ...(o.aliases ?? [])]).flat(),
                  ],
                ].reduce(
                  (_unknown: VerdictItem[], known) => [
                    ...(cmd?.constraints?.mutuallyExclusive ?? []).reduce(
                      (g: { i: Int; items: VerdictItem[] }, group) => ({
                        i: (g.i + 1) as Int,
                        items: [
                          ...g.items,
                          ...group.reduce(
                            (n: { j: Int; items: VerdictItem[] }, name) => ({
                              j: (n.j + 1) as Int,
                              items: known.includes(name)
                                ? n.items
                                : [
                                    ...n.items,
                                    {
                                      path: `${cs.base}/commands/${/[~\/]/.test(c) ? [...c].map((ch) => (ch === "/" ? "~1" : ch === "~" ? "~0" : ch)).join("") : c}/constraints/mutuallyExclusive/${g.i as Int}/${n.j as Int}`,
                                      reason: `Constraint references unknown option/argument name "${name}"; it does not match any option, alias, or argument on this command`,
                                    },
                                  ],
                            }),
                            { j: 0 as Int, items: [] as VerdictItem[] },
                          ).items,
                        ],
                      }),
                      { i: 0 as Int, items: [] as VerdictItem[] },
                    ).items,
                    ...(cmd?.constraints?.requiredOneOf ?? []).reduce(
                      (n: { j: Int; items: VerdictItem[] }, name) => ({
                        j: (n.j + 1) as Int,
                        items: known.includes(name)
                          ? n.items
                          : [
                              ...n.items,
                              {
                                path: `${cs.base}/commands/${/[~\/]/.test(c) ? [...c].map((ch) => (ch === "/" ? "~1" : ch === "~" ? "~0" : ch)).join("") : c}/constraints/requiredOneOf/${n.j as Int}`,
                                reason: `Constraint references unknown option/argument name "${name}"; it does not match any option, alias, or argument on this command`,
                              },
                            ],
                      }),
                      { j: 0 as Int, items: [] as VerdictItem[] },
                    ).items,
                    ...(cmd?.constraints?.requiredTogether ?? []).reduce(
                      (g: { i: Int; items: VerdictItem[] }, group) => ({
                        i: (g.i + 1) as Int,
                        items: [
                          ...g.items,
                          ...group.reduce(
                            (n: { j: Int; items: VerdictItem[] }, name) => ({
                              j: (n.j + 1) as Int,
                              items: known.includes(name)
                                ? n.items
                                : [
                                    ...n.items,
                                    {
                                      path: `${cs.base}/commands/${/[~\/]/.test(c) ? [...c].map((ch) => (ch === "/" ? "~1" : ch === "~" ? "~0" : ch)).join("") : c}/constraints/requiredTogether/${g.i as Int}/${n.j as Int}`,
                                      reason: `Constraint references unknown option/argument name "${name}"; it does not match any option, alias, or argument on this command`,
                                    },
                                  ],
                            }),
                            { j: 0 as Int, items: [] as VerdictItem[] },
                          ).items,
                        ],
                      }),
                      { i: 0 as Int, items: [] as VerdictItem[] },
                    ).items,
                  ],
                  [] as VerdictItem[],
                ),
              [] as VerdictItem[],
            ),
          ],
          [] as VerdictItem[],
        ),
    );
    const items: VerdictItem[] = nested.flat();
    return items.length === 0
      ? { valid: true, reason: "", items: [] as VerdictItem[] }
      : { valid: false, reason: "", items: items };
  }

  @behavior static duplicateArgumentName(self: Self): VerdictWithItems {
    const sets = this.commandSets(self);
    const nested: VerdictItem[][] = sets.map((cs) =>
      cs.ids
        .filter((c) => ((self.command_sets[cs.set]?.commands ?? {})[c]?.arguments ?? []).length > 1)
        .reduce(
          (acc: VerdictItem[], c) => [
            ...acc,
            ...((self.command_sets[cs.set]?.commands ?? {})[c]?.arguments ?? []).reduce(
              (a: { i: Int; names: string[]; items: VerdictItem[] }, arg) => ({
                i: (a.i + 1) as Int,
                names: [...a.names, arg.name],
                items: a.names.includes(arg.name)
                  ? [
                      ...a.items,
                      {
                        path: `${cs.base}/commands/${/[~\/]/.test(c) ? [...c].map((ch) => (ch === "/" ? "~1" : ch === "~" ? "~0" : ch)).join("") : c}/arguments/${a.i as Int}`,
                        reason: `Duplicate argument name "${arg.name}"`,
                      },
                    ]
                  : a.items,
              }),
              { i: 0 as Int, names: [] as string[], items: [] as VerdictItem[] },
            ).items,
          ],
          [] as VerdictItem[],
        ),
    );
    const items: VerdictItem[] = nested.flat();
    return items.length === 0
      ? { valid: true, reason: "", items: [] as VerdictItem[] }
      : { valid: false, reason: "", items: items };
  }

  @behavior static variadicNotLast(self: Self): VerdictWithItems {
    const sets = this.commandSets(self);
    const nested: VerdictItem[][] = sets.map((cs) =>
      cs.ids
        .filter((c) => ((self.command_sets[cs.set]?.commands ?? {})[c]?.arguments ?? []).some((a) => a.variadic ?? false))
        .reduce(
          (acc: VerdictItem[], c) => [
            ...acc,
            ...[(self.command_sets[cs.set]?.commands ?? {})[c]?.arguments ?? []].reduce(
              (_none: VerdictItem[], args) =>
                args.reduce(
                  (a: { i: Int; items: VerdictItem[] }, arg) => ({
                    i: (a.i + 1) as Int,
                    items:
                      (arg.variadic ?? false) && a.i < args.length - 1
                        ? [
                            ...a.items,
                            {
                              path: `${cs.base}/commands/${/[~\/]/.test(c) ? [...c].map((ch) => (ch === "/" ? "~1" : ch === "~" ? "~0" : ch)).join("") : c}/arguments/${a.i as Int}`,
                              reason: `Variadic argument "${arg.name}" must be the last argument`,
                            },
                          ]
                        : a.items,
                  }),
                  { i: 0 as Int, items: [] as VerdictItem[] },
                ).items,
              [] as VerdictItem[],
            ),
          ],
          [] as VerdictItem[],
        ),
    );
    const items: VerdictItem[] = nested.flat();
    return items.length === 0
      ? { valid: true, reason: "", items: [] as VerdictItem[] }
      : { valid: false, reason: "", items: items };
  }

  @behavior static duplicateOptionName(self: Self): VerdictWithItems {
    const lists = this.optionLists(self);
    const nested: VerdictItem[][] = lists.map(
      (l) =>
        l.options.reduce(
          (a: { i: Int; names: string[]; items: VerdictItem[] }, o) => ({
            i: (a.i + 1) as Int,
            names: [...a.names, o.name],
            items: a.names.includes(o.name)
              ? [...a.items, { path: `${l.base}/${a.i as Int}`, reason: `Duplicate option name "${o.name}"` }]
              : a.items,
          }),
          { i: 0 as Int, names: [] as string[], items: [] as VerdictItem[] },
        ).items,
    );
    const items: VerdictItem[] = nested.flat();
    return items.length === 0
      ? { valid: true, reason: "", items: [] as VerdictItem[] }
      : { valid: false, reason: "", items: items };
  }

  @behavior static conflictingOptionFlag(self: Self): VerdictWithItems {
    const lists = this.optionLists(self);
    // Two options of a list cannot share a long flag: commander refuses the second one, and the flag could not mean both. A spelling
    // belongs to the first option that uses it; an option of the same name is a duplicate name (duplicateOptionName), not a conflict.
    const nested: VerdictItem[][] = lists.map(
      (l) =>
        l.options.reduce(
          (a: { i: Int; owners: { spelling: string; owner: string }[]; items: VerdictItem[] }, o) => ({
            i: (a.i + 1) as Int,
            owners: [
              ...a.owners,
              ...o.spellings.filter((sp) => !a.owners.some((e) => e.spelling === sp)).map((sp) => ({ spelling: sp, owner: o.name })),
            ],
            items: [
              ...a.items,
              ...o.spellings
                .filter((sp) => a.owners.some((e) => e.spelling === sp && e.owner !== o.name))
                .map((sp) => ({
                  path: `${l.base}/${a.i as Int}`,
                  reason: `Option "${o.name}" uses ${sp}, which option "${a.owners.filter((e) => e.spelling === sp).map((e) => e.owner).join("")}" already uses`,
                })),
            ],
          }),
          { i: 0 as Int, owners: [] as { spelling: string; owner: string }[], items: [] as VerdictItem[] },
        ).items,
    );
    const items: VerdictItem[] = nested.flat();
    return items.length === 0
      ? { valid: true, reason: "", items: [] as VerdictItem[] }
      : { valid: false, reason: "", items: items };
  }

  @behavior static optionDefaultType(self: Self): VerdictWithItems {
    const lists = this.optionLists(self);
    // The program passes a boolean option's value as true or false and any other option's as the string given, so a default is one of them too.
    const nested: VerdictItem[][] = lists.map(
      (l) =>
        l.options.reduce(
          (a: { i: Int; items: VerdictItem[] }, o) => ({
            i: (a.i + 1) as Int,
            items:
              o.hasDefault && o.isBoolean !== o.defaultIsBoolean
                ? [
                    ...a.items,
                    {
                      path: `${l.base}/${a.i as Int}/schema/default`,
                      reason: o.isBoolean
                        ? `The default of boolean option "${o.name}" must be true or false`
                        : `Option "${o.name}" takes a value; its default must not be true or false`,
                    },
                  ]
                : a.items,
          }),
          { i: 0 as Int, items: [] as VerdictItem[] },
        ).items,
    );
    const items: VerdictItem[] = nested.flat();
    return items.length === 0
      ? { valid: true, reason: "", items: [] as VerdictItem[] }
      : { valid: false, reason: "", items: items };
  }

  @behavior static duplicateOptionAlias(self: Self): VerdictWithItems {
    const lists = this.optionLists(self);
    // An alias belongs to the first option of the list that gives it; a later use, in another option or in the same one, is a duplicate.
    // The fold over the aliases of an option starts with the index of the next option, so the option's own index is `i - 1`.
    const nested: VerdictItem[][] = lists.map(
      (l) =>
        l.options.reduce(
          (a: { i: Int; seen: { alias: string; owner: string }[]; items: VerdictItem[] }, o) =>
            o.aliases.reduce(
              (b: { i: Int; seen: { alias: string; owner: string }[]; items: VerdictItem[] }, alias) =>
                b.seen.some((e) => e.alias === alias)
                  ? {
                      i: b.i,
                      seen: b.seen,
                      items: [
                        ...b.items,
                        {
                          path: `${l.base}/${(b.i - 1) as Int}`,
                          reason: `Duplicate alias "${alias}" (already used by "${b.seen.filter((e) => e.alias === alias).map((e) => e.owner).join("")}")`,
                        },
                      ],
                    }
                  : { i: b.i, seen: [...b.seen, { alias: alias, owner: o.name }], items: b.items },
              { i: (a.i + 1) as Int, seen: a.seen, items: a.items },
            ),
          { i: 0 as Int, seen: [] as { alias: string; owner: string }[], items: [] as VerdictItem[] },
        ).items,
    );
    const items: VerdictItem[] = nested.flat();
    return items.length === 0
      ? { valid: true, reason: "", items: [] as VerdictItem[] }
      : { valid: false, reason: "", items: items };
  }

  @behavior static xagentEffectsContradiction(self: Self): VerdictWithItems {
    const sets = this.commandSets(self);
    // The risk level of the x-agent is below the highest risk level of the effects of the command and of its options (the levels in
    // the order low, medium, high, critical).
    const nested: VerdictItem[][] = sets.map((cs) =>
      cs.ids
        .filter((c) => (self.command_sets[cs.set]?.commands ?? {})[c]?.["x-agent"]?.risk_level !== null)
        .reduce(
          (acc: VerdictItem[], c) => [
            ...acc,
            ...[(self.command_sets[cs.set]?.commands ?? {})[c]].reduce(
              (_none: VerdictItem[], cmd) =>
                [
                  {
                    risk: cmd?.["x-agent"]?.risk_level ?? "",
                    level: [cmd?.effects?.risk_level ?? "", ...(cmd?.options ?? []).map((o) => o.effects?.risk_level ?? "")]
                      .filter((r) => r !== "")
                      .reduce(
                        (max: string, r) =>
                          (r === "critical" ? 3 : r === "high" ? 2 : r === "medium" ? 1 : 0) >
                          (max === "critical" ? 3 : max === "high" ? 2 : max === "medium" ? 1 : 0)
                            ? r
                            : max,
                        "",
                      ),
                  },
                ]
                  .filter(
                    (d) =>
                      d.level !== "" &&
                      (d.level === "critical" ? 3 : d.level === "high" ? 2 : d.level === "medium" ? 1 : 0) >
                        (d.risk === "critical" ? 3 : d.risk === "high" ? 2 : d.risk === "medium" ? 1 : 0),
                  )
                  .map((d) => ({
                    path: cs.base + "/commands/" + (/[~\/]/.test(c) ? [...c].map((ch) => (ch === "/" ? "~1" : ch === "~" ? "~0" : ch)).join("") : c) + "/x-agent/risk_level",
                    reason: `x-agent.risk_level "${d.risk}" contradicts effects-derived risk_level "${d.level}"`,
                  })),
              [] as VerdictItem[],
            ),
          ],
          [] as VerdictItem[],
        ),
    );
    const items: VerdictItem[] = nested.flat();
    return items.length === 0
      ? { valid: true, reason: "", items: [] as VerdictItem[] }
      : { valid: false, reason: "", items: items };
  }

  @behavior static xagentHighRiskNoConfirmation(self: Self): VerdictWithItems {
    const sets = this.commandSets(self);
    const nested: VerdictItem[][] = sets.map((cs) =>
      cs.ids
        .filter(
          (c) =>
            ((self.command_sets[cs.set]?.commands ?? {})[c]?.["x-agent"]?.risk_level === "high" ||
              (self.command_sets[cs.set]?.commands ?? {})[c]?.["x-agent"]?.risk_level === "critical") &&
            (self.command_sets[cs.set]?.commands ?? {})[c]?.["x-agent"]?.requires_confirmation !== true,
        )
        .map((c) => ({
          path: cs.base + "/commands/" + (/[~\/]/.test(c) ? [...c].map((ch) => (ch === "/" ? "~1" : ch === "~" ? "~0" : ch)).join("") : c) + "/x-agent",
          reason: `risk_level is "${(self.command_sets[cs.set]?.commands ?? {})[c]?.["x-agent"]?.risk_level ?? ""}" but requires_confirmation is not true`,
        })),
    );
    const items: VerdictItem[] = nested.flat();
    return items.length === 0
      ? { valid: true, reason: "", items: [] as VerdictItem[] }
      : { valid: false, reason: "", items: items };
  }

  @behavior static xagentSideEffectsNoIdempotent(self: Self): VerdictWithItems {
    const sets = this.commandSets(self);
    const nested: VerdictItem[][] = sets.map((cs) =>
      cs.ids
        .filter(
          (c) =>
            ((self.command_sets[cs.set]?.commands ?? {})[c]?.["x-agent"]?.side_effects ?? []).length > 0 &&
            (self.command_sets[cs.set]?.commands ?? {})[c]?.["x-agent"]?.idempotent === null,
        )
        .map((c) => ({
          path: cs.base + "/commands/" + (/[~\/]/.test(c) ? [...c].map((ch) => (ch === "/" ? "~1" : ch === "~" ? "~0" : ch)).join("") : c) + "/x-agent",
          reason: "Command has side_effects but idempotent is not declared",
        })),
    );
    const items: VerdictItem[] = nested.flat();
    return items.length === 0
      ? { valid: true, reason: "", items: [] as VerdictItem[] }
      : { valid: false, reason: "", items: items };
  }

  @behavior static xagentDeprecatedField(self: Self): VerdictWithItems {
    const sets = this.commandSets(self);
    // The members of the x-agent that the effects replace (when the command or one of its options declares effects), what replaces
    // each of them, and whether the x-agent has it.
    const nested: VerdictItem[][] = sets.map((cs) =>
      cs.ids
        .filter(
          (c) =>
            (self.command_sets[cs.set]?.commands ?? {})[c]?.["x-agent"] !== null &&
            ((self.command_sets[cs.set]?.commands ?? {})[c]?.effects !== null ||
              ((self.command_sets[cs.set]?.commands ?? {})[c]?.options ?? []).some((o) => o.effects !== null)),
        )
        .reduce(
          (acc: VerdictItem[], c) => [
            ...acc,
            ...[(self.command_sets[cs.set]?.commands ?? {})[c]?.["x-agent"]].reduce(
              (_none: VerdictItem[], x) =>
                [
                  { field: "risk_level", use: "effects.risk_level + max aggregation", has: x?.risk_level !== null },
                  { field: "side_effects", use: "effects.writes / effects.network + file.mode", has: x?.side_effects !== null },
                  { field: "sideEffectNote", use: "effects.writes[].description", has: x !== null && Wire.typeOf(x.sideEffectNote) !== "null" },
                  { field: "requires_confirmation", use: "risk_level >= high (auto-derived from effects)", has: x?.requires_confirmation !== null },
                  { field: "requiresConfirmationWhen", use: "option-level effects", has: x !== null && Wire.typeOf(x.requiresConfirmationWhen) !== "null" },
                  { field: "dangerousOptions", use: "option-level effects.risk_level", has: x !== null && Wire.typeOf(x.dangerousOptions) !== "null" },
                  { field: "safe_dry_run_option", use: "--introspect global option", has: x?.safe_dry_run_option !== null },
                  { field: "requires_network", use: "effects.network", has: x?.requires_network !== null },
                  { field: "requires_secrets", use: "env[].sensitive", has: x?.requires_secrets !== null },
                  { field: "reads", use: "effects.reads / file.mode", has: x?.reads !== null },
                  { field: "writes", use: "effects.writes / file.mode", has: x?.writes !== null },
                  { field: "idempotent", use: "effects.writes[].idempotent / effects.network.idempotent", has: x?.idempotent !== null },
                  {
                    field: "idempotent_note",
                    use: "effects.writes[].idempotent_note / effects.network.idempotent_note",
                    has: x !== null && Wire.typeOf(x.idempotent_note) !== "null",
                  },
                ]
                  .filter((r) => r.has)
                  .map((r) => ({
                    path: cs.base + "/commands/" + (/[~\/]/.test(c) ? [...c].map((ch) => (ch === "/" ? "~1" : ch === "~" ? "~0" : ch)).join("") : c) + "/x-agent/" + r.field,
                    reason: `x-agent.${r.field} is deprecated when effects are declared; use ${r.use} instead`,
                  })),
              [] as VerdictItem[],
            ),
          ],
          [] as VerdictItem[],
        ),
    );
    const items: VerdictItem[] = nested.flat();
    return items.length === 0
      ? { valid: true, reason: "", items: [] as VerdictItem[] }
      : { valid: false, reason: "", items: items };
  }

  @behavior static memoryRefOutputNoSideEffects(self: Self): VerdictWithItems {
    const sets = this.commandSets(self);
    // A command declares side effects with a non-empty side_effects or writes of its x-agent, or with effects that have reads, writes,
    // a network effect (true, or an object), a risk level or a description. The reads and the writes of the effects are a list of slot
    // names or a list of objects, whose elements are opaque values: only their number is read.
    const nested: VerdictItem[][] = sets.map((cs) =>
      cs.ids
        .filter(
          (c) =>
            (self.command_sets[cs.set]?.commands ?? {})[c]?.memory_ref?.output === true &&
            !(
              ((self.command_sets[cs.set]?.commands ?? {})[c]?.["x-agent"]?.side_effects ?? []).length > 0 ||
              ((self.command_sets[cs.set]?.commands ?? {})[c]?.["x-agent"]?.writes ?? []).length > 0 ||
              ((self.command_sets[cs.set]?.commands ?? {})[c]?.effects?.writes ?? ([] as WireValue[])).length > 0 ||
              ((self.command_sets[cs.set]?.commands ?? {})[c]?.effects?.reads ?? ([] as WireValue[])).length > 0 ||
              Wire.asBool((self.command_sets[cs.set]?.commands ?? {})[c]?.effects?.network) === true ||
              Wire.typeOf((self.command_sets[cs.set]?.commands ?? {})[c]?.effects?.network) === "object" ||
              (self.command_sets[cs.set]?.commands ?? {})[c]?.effects?.risk_level !== null ||
              ((self.command_sets[cs.set]?.commands ?? {})[c]?.effects?.description ?? "") !== ""
            ),
        )
        .map((c) => ({
          path: cs.base + "/commands/" + (/[~\/]/.test(c) ? [...c].map((ch) => (ch === "/" ? "~1" : ch === "~" ? "~0" : ch)).join("") : c) + "/memory_ref",
          reason:
            "memory_ref.output is true but no side-effect declaration found; declare effects or x-agent side_effects for external memory store writes",
        })),
    );
    const items: VerdictItem[] = nested.flat();
    return items.length === 0
      ? { valid: true, reason: "", items: [] as VerdictItem[] }
      : { valid: false, reason: "", items: items };
  }

  @behavior static slotReferenceWithoutArtifactSlots(self: Self): VerdictWithItems {
    const sets = this.commandSets(self);
    // The effects of a command use slot references when its reads or its writes are a non-empty list whose first element is a string
    // (a slot name; the other form is a list of objects). The elements are opaque values, read by their index and Wire.typeOf.
    const nested: VerdictItem[][] = sets.map((cs) =>
      self.artifact_slots !== null
        ? ([] as VerdictItem[])
        : cs.ids
            .filter(
              (c) =>
                (((self.command_sets[cs.set]?.commands ?? {})[c]?.effects?.reads ?? ([] as WireValue[])).length > 0 &&
                  Wire.typeOf(((self.command_sets[cs.set]?.commands ?? {})[c]?.effects?.reads ?? ([] as WireValue[]))[0]) === "string") ||
                (((self.command_sets[cs.set]?.commands ?? {})[c]?.effects?.writes ?? ([] as WireValue[])).length > 0 &&
                  Wire.typeOf(((self.command_sets[cs.set]?.commands ?? {})[c]?.effects?.writes ?? ([] as WireValue[]))[0]) === "string"),
            )
            .map((c) => ({
              path: cs.base + "/commands/" + (/[~\/]/.test(c) ? [...c].map((ch) => (ch === "/" ? "~1" : ch === "~" ? "~0" : ch)).join("") : c) + "/effects",
              reason: "Effects use slot references but artifact_slots is not declared on the document",
            })),
    );
    const items: VerdictItem[] = nested.flat();
    return items.length === 0
      ? { valid: true, reason: "", items: [] as VerdictItem[] }
      : { valid: false, reason: "", items: items };
  }
}
