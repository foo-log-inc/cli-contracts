/**
 * The Behaviors of the Contract foo.log.contracts.cli.document (contracts/cli-document.contract.yaml): the semantic rules of a cli-contract.yaml
 * document, written in the vocabulary of behavior-contracts. The Contract names each method with `sourceRef`; ssot-contracts takes
 * the source of the method from this file, so the file is not compiled on its own and declares no import.
 *
 * Each invariant reports one item for each place that breaks its rule, at the JSON Pointer of that place. A name in a JSON Pointer is
 * written as its token (RFC 6901: `~` as `~0`, `/` as `~1`), which the operation commandSets gives. The commands of a command set are
 * taken in the UTF-16 order of their names (`toSorted` in behavior-contracts), except by duplicateCommandPath, whose
 * report depends on the order: it takes them in the order the document writes them, from the Instances of the Contract foo.log.contracts.cli.command (the
 * inverse Relation commands).
 *
 * behavior-contracts inlines an operation where it is called, and builds the result of a `map` or a `reduce` inside an expression by
 * copying the array at each element. So the invariants go over the commands with `filter` and `some`, which copy nothing for an element
 * that breaks no rule, and build items only for the commands that break the rule.
 */
export class CliContractsDocument {
  /**
   * Each command set: its name, its JSON Pointer and the names of its commands, and the token of each name of a command set, a group or a
   * command of the document that differs from the name (`escaped`, the names that hold `~` or `/`). This operation is the one place of the
   * rule of the tokens: the token of a name is the `token` of its entry of `escaped`, else the name itself. The table holds only the names
   * that differ from their token, as a `map` over every command inside an expression copies the array at each element.
   */
  @behavior static commandSets(self: Self): { set: string; base: string; ids: string[]; escaped: { name: string; token: string }[] }[] {
    const commands = Object.keys(self.command_sets).toSorted().map((s) => ({
      set: s,
      ids: Object.keys(self.command_sets[s]?.commands ?? {}).toSorted(),
    }));
    const names: string[] = [
      ...commands.map((cs) => cs.set),
      ...commands.map((cs) => [...Object.keys(self.command_sets[cs.set]?.groups ?? {}).toSorted(), ...cs.ids]).flat(),
    ];
    const escaped: { name: string; token: string }[] = names
      .filter((n) => /[~\/]/u.test(n))
      .map((n) => ({ name: n, token: [...n].map((ch) => (ch === "/" ? "~1" : ch === "~" ? "~0" : ch)).join("") }));
    const sets: { set: string; base: string; ids: string[]; escaped: { name: string; token: string }[] }[] = commands.map((cs) => ({
      set: cs.set,
      base: "/command_sets/" + escaped.reduce((t: string, e) => (e.name === cs.set ? e.token : t), cs.set),
      ids: cs.ids,
      escaped: escaped,
    }));
    return sets;
  }

  /**
   * Each list of options: the global options of each command set, then the options of each of its commands that has options. `set` is
   * the name of the command set, `global` whether the list is its global options, `command` the name of the command (empty for the global
   * options) and `base` the JSON Pointer of the list. The spellings of an option are the long flags it is given with on the command line:
   * `--<name>`, and `--no-<name>` for a boolean whose default is true. This operation is the one place of that rule: the invariants of the
   * options read it, and the generators read its output (src/contract-source.ts optionSpellings) as the spellings of the normalized options.
   */
  @behavior static optionLists(self: Self): {
    set: string;
    global: boolean;
    command: string;
    base: string;
    options: { name: string; aliases: string[]; spellings: string[]; isBoolean: boolean; hasDefault: boolean; defaultIsBoolean: boolean; repeatable: boolean; isArray: boolean; isObject: boolean; compoundItems: boolean }[];
  }[] {
    const sets = this.commandSets(self);
    // The lists of a command set: its global options (`global`), then each command that has options (`command`).
    const nested: {
      set: string;
      global: boolean;
      command: string;
      base: string;
      options: { name: string; aliases: string[]; spellings: string[]; isBoolean: boolean; hasDefault: boolean; defaultIsBoolean: boolean; repeatable: boolean; isArray: boolean; isObject: boolean; compoundItems: boolean }[];
    }[][] = sets.map((cs) =>
      [
        { global: true, command: "" },
        ...cs.ids
          .filter((c) => ((self.command_sets[cs.set]?.commands ?? {})[c]?.options ?? []).length > 0)
          .map((c) => ({ global: false, command: c })),
      ].map((l) => ({
        set: cs.set,
        global: l.global,
        command: l.command,
        base: l.global
          ? cs.base + "/global_options"
          : cs.base +
            "/commands/" +
            cs.escaped.reduce((t: string, e) => (e.name === l.command ? e.token : t), l.command) +
            "/options",
        options: (l.global
          ? self.command_sets[cs.set]?.global_options ?? []
          : (self.command_sets[cs.set]?.commands ?? {})[l.command]?.options ?? []
        ).map((o) => ({
          name: o.name,
          aliases: o.aliases ?? [],
          spellings:
            o.schema != null && Wire.asString(o.schema.type) === "boolean" && Wire.asBool(o.schema.default) === true
              ? ["--" + o.name, "--no-" + o.name]
              : ["--" + o.name],
          isBoolean: o.schema != null && Wire.asString(o.schema.type) === "boolean",
          hasDefault: o.schema != null && Wire.typeOf(o.schema.default) !== "null",
          defaultIsBoolean: o.schema != null && Wire.asBool(o.schema.default) !== null,
          repeatable: o.repeatable ?? false,
          isArray: o.schema != null && (Wire.asArray(o.schema.type) ?? ([o.schema.type ?? null] as WireValue[])).some((t) => Wire.asString(t) === "array"),
          isObject: o.schema != null && (Wire.asArray(o.schema.type) ?? ([o.schema.type ?? null] as WireValue[])).some((t) => Wire.asString(t) === "object"),
          compoundItems:
            o.schema != null &&
            (Wire.asArray(o.schema.items?.type ?? null) ?? ([o.schema.items?.type ?? null] as WireValue[])).some((t) => ["array", "object"].includes(Wire.asString(t) ?? "")),
        })),
      })),
    );
    const lists: {
      set: string;
      global: boolean;
      command: string;
      base: string;
      options: { name: string; aliases: string[]; spellings: string[]; isBoolean: boolean; hasDefault: boolean; defaultIsBoolean: boolean; repeatable: boolean; isArray: boolean; isObject: boolean; compoundItems: boolean }[];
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
    // the Instances of foo.log.contracts.cli.command, `commands`). A command spelled like a command before it is reported; the other one is the first
    // with that spelling.
    const nested: VerdictItem[][] = sets.map((cs) =>
      [
        commands
          .filter(
            (c) =>
              c.$commandSet === cs.set &&
              ((self.command_sets[cs.set]?.commands ?? {})[c.$name]?.path != null || c.$name.indexOf(" ") >= 0),
          )
          .map((c) =>
            (self.command_sets[cs.set]?.commands ?? {})[c.$name]?.path == null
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
                  (self.command_sets[cs.set]?.commands ?? {})[c.$name]?.path == null
                    ? [...c.$name].map((ch) => (ch === "." ? " " : ch)).join("")
                    : ((self.command_sets[cs.set]?.commands ?? {})[c.$name]?.path ?? []).join(" "),
                ),
            )
            .map((c) => ({
              id: c.$name,
              spelled:
                (self.command_sets[cs.set]?.commands ?? {})[c.$name]?.path == null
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
                          path: cs.base + "/commands/" + cs.escaped.reduce((t: string, e) => (e.name === v.id ? e.token : t), v.id),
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
        Object.keys(self.command_sets[cs.set]?.groups ?? {}).toSorted()
          .filter(
            (g) =>
              !cs.ids.some((c) =>
                (self.command_sets[cs.set]?.commands ?? {})[c]?.path == null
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
            path: cs.base + "/groups/" + cs.escaped.reduce((t: string, e) => (e.name === g ? e.token : t), g),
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
    // The Schema admits one to three digits as the key of an exit, so the invalid range is 256 through 999.
    const nested: VerdictItem[][] = sets.map((cs) =>
      cs.ids.reduce(
        (acc: VerdictItem[], c) => [
          ...acc,
          ...Object.keys((self.command_sets[cs.set]?.commands ?? {})[c]?.exits ?? {}).toSorted()
            .filter((code) => /^(25[6-9]|2[6-9][0-9]|[3-9][0-9][0-9])$/u.test(code))
            .map((code) => ({
              path: cs.base + "/commands/" + cs.escaped.reduce((t: string, e) => (e.name === c ? e.token : t), c) + "/exits/" + code,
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
        .filter((c) => (self.command_sets[cs.set]?.commands ?? {})[c]?.constraints != null)
        .reduce(
          (acc: VerdictItem[], c) => [
            ...acc,
            ...[(self.command_sets[cs.set]?.commands ?? {})[c] ?? null].reduce(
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
                                      path: `${cs.base}/commands/${cs.escaped.reduce((t: string, e) => (e.name === c ? e.token : t), c)}/constraints/mutuallyExclusive/${g.i as Int}/${n.j as Int}`,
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
                    // requiredOneOf is one group of names, or a list of groups: an entry that is an array is a group.
                    ...(cmd?.constraints?.requiredOneOf ?? []).reduce(
                      (g: { i: Int; items: VerdictItem[] }, entry) => ({
                        i: (g.i + 1) as Int,
                        items: [
                          ...g.items,
                          ...(Wire.asArray(entry) ?? [entry]).reduce(
                            (n: { j: Int; items: VerdictItem[] }, member) => ({
                              j: (n.j + 1) as Int,
                              items: known.includes(Wire.asString(member) ?? "")
                                ? n.items
                                : [
                                    ...n.items,
                                    {
                                      path:
                                        `${cs.base}/commands/${cs.escaped.reduce((t: string, e) => (e.name === c ? e.token : t), c)}/constraints/requiredOneOf/${g.i as Int}` +
                                        (Wire.asArray(entry) === null ? "" : `/${n.j as Int}`),
                                      reason: `Constraint references unknown option/argument name "${Wire.asString(member) ?? ""}"; it does not match any option, alias, or argument on this command`,
                                    },
                                  ],
                            }),
                            { j: 0 as Int, items: [] as VerdictItem[] },
                          ).items,
                        ],
                      }),
                      { i: 0 as Int, items: [] as VerdictItem[] },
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
                                      path: `${cs.base}/commands/${cs.escaped.reduce((t: string, e) => (e.name === c ? e.token : t), c)}/constraints/requiredTogether/${g.i as Int}/${n.j as Int}`,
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
                        path: `${cs.base}/commands/${cs.escaped.reduce((t: string, e) => (e.name === c ? e.token : t), c)}/arguments/${a.i as Int}`,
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
                              path: `${cs.base}/commands/${cs.escaped.reduce((t: string, e) => (e.name === c ? e.token : t), c)}/arguments/${a.i as Int}`,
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

  @behavior static argumentValueType(self: Self): VerdictWithItems {
    const sets = this.commandSets(self);
    const nested: VerdictItem[][] = sets.map((cs) =>
      cs.ids
        .filter((c) => ((self.command_sets[cs.set]?.commands ?? {})[c]?.arguments ?? []).some((a) => a.schema != null))
        .reduce(
          (acc: VerdictItem[], c) => [
            ...acc,
            ...[(self.command_sets[cs.set]?.commands ?? {})[c]?.arguments ?? []].reduce(
              (_none: VerdictItem[], args) =>
                args
                  .map((arg) => ({
                    name: arg.name,
                    isArray:
                      arg.schema != null &&
                      !(arg.variadic ?? false) &&
                      (Wire.asArray(arg.schema.type) ?? ([arg.schema.type ?? null] as WireValue[])).some((t) => Wire.asString(t) === "array"),
                    isObject: arg.schema != null && (Wire.asArray(arg.schema.type) ?? ([arg.schema.type ?? null] as WireValue[])).some((t) => Wire.asString(t) === "object"),
                  }))
                  .reduce(
                    (a: { i: Int; items: VerdictItem[] }, arg) => ({
                      i: (a.i + 1) as Int,
                      items:
                        arg.isArray || arg.isObject
                          ? [
                              ...a.items,
                              {
                                path: `${cs.base}/commands/${cs.escaped.reduce((t: string, e) => (e.name === c ? e.token : t), c)}/arguments/${a.i as Int}/schema/type`,
                                reason: arg.isObject
                                  ? `Each value of argument "${arg.name}" must be a string, a number or a boolean, not an object`
                                  : `Argument "${arg.name}" takes one value, but the type of its schema is array: set variadic: true to take more than one`,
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
    // Two options of a list cannot share a long flag: the flag could not mean both. A spelling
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

  @behavior static optionValueType(self: Self): VerdictWithItems {
    const lists = this.optionLists(self);
    // An option is given one text for each value: the program gets back the values of an array only when it is given one at a time, and no object.
    const nested: VerdictItem[][] = lists.map(
      (l) =>
        l.options.reduce(
          (a: { i: Int; items: VerdictItem[] }, o) => ({
            i: (a.i + 1) as Int,
            items:
              o.isObject || (o.isArray && (!o.repeatable || o.compoundItems))
                ? [
                    ...a.items,
                    {
                      path: `${l.base}/${a.i as Int}/schema${o.repeatable && !o.isObject ? "/items" : ""}/type`,
                      reason: o.repeatable || o.isObject
                        ? `Each value of option "${o.name}" must be a string, a number or a boolean, not an array or an object`
                        : `Option "${o.name}" takes one value, but the type of its schema is array: set repeatable: true to take more than one`,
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

  @behavior static globalOptionOverlap(self: Self): VerdictWithItems {
    const lists = this.optionLists(self);
    // A global option is an option of every command of its command set, so an option of a command cannot use its alias or a long flag.
    const nested: VerdictItem[][] = lists
      .filter((l) => !l.global)
      .map(
        (l) =>
          l.options.reduce(
            (a: { i: Int; items: VerdictItem[] }, o) => ({
              i: (a.i + 1) as Int,
              items: [
                ...a.items,
                ...lists
                  .filter((g) => g.global && g.set === l.set)
                  .map((g) => g.options)
                  .flat()
                  .map((g) => ({
                    global: g.name,
                    used: [
                      ...o.aliases.filter((x) => g.aliases.includes(x)).map((x) => "-" + x),
                      ...o.spellings.filter((x) => g.spellings.includes(x)),
                    ],
                  }))
                  .filter((u) => u.used.length > 0)
                  .map((u) => ({
                    path: `${l.base}/${a.i as Int}`,
                    reason: `Option "${o.name}" of the command "${l.command}" uses ${u.used.join(", ")}, which the global option "${u.global}" of the command set "${l.set}" uses; a global option is an option of every command of the command set: rename the option of the command, or remove it and use the global option`,
                  })),
              ],
            }),
            { i: 0 as Int, items: [] as VerdictItem[] },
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
        .filter((c) => (self.command_sets[cs.set]?.commands ?? {})[c]?.["x-agent"]?.risk_level != null)
        .reduce(
          (acc: VerdictItem[], c) => [
            ...acc,
            ...[(self.command_sets[cs.set]?.commands ?? {})[c] ?? null].reduce(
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
                    path: cs.base + "/commands/" + cs.escaped.reduce((t: string, e) => (e.name === c ? e.token : t), c) + "/x-agent/risk_level",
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
          path: cs.base + "/commands/" + cs.escaped.reduce((t: string, e) => (e.name === c ? e.token : t), c) + "/x-agent",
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
            (self.command_sets[cs.set]?.commands ?? {})[c]?.["x-agent"]?.idempotent == null,
        )
        .map((c) => ({
          path: cs.base + "/commands/" + cs.escaped.reduce((t: string, e) => (e.name === c ? e.token : t), c) + "/x-agent",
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
            (self.command_sets[cs.set]?.commands ?? {})[c]?.["x-agent"] != null &&
            ((self.command_sets[cs.set]?.commands ?? {})[c]?.effects != null ||
              ((self.command_sets[cs.set]?.commands ?? {})[c]?.options ?? []).some((o) => o.effects != null)),
        )
        .reduce(
          (acc: VerdictItem[], c) => [
            ...acc,
            ...[(self.command_sets[cs.set]?.commands ?? {})[c]?.["x-agent"] ?? null].reduce(
              (_none: VerdictItem[], x) =>
                [
                  { field: "risk_level", use: "effects.risk_level + max aggregation", has: x?.risk_level != null },
                  { field: "side_effects", use: "effects.writes / effects.network + file.mode", has: x?.side_effects != null },
                  { field: "sideEffectNote", use: "effects.writes[].description", has: x != null && Wire.typeOf(x.sideEffectNote) !== "null" },
                  { field: "requires_confirmation", use: "risk_level >= high (auto-derived from effects)", has: x?.requires_confirmation != null },
                  { field: "requiresConfirmationWhen", use: "option-level effects", has: x != null && Wire.typeOf(x.requiresConfirmationWhen) !== "null" },
                  { field: "dangerousOptions", use: "option-level effects.risk_level", has: x != null && Wire.typeOf(x.dangerousOptions) !== "null" },
                  { field: "safe_dry_run_option", use: "--introspect global option", has: x?.safe_dry_run_option != null },
                  { field: "requires_network", use: "effects.network", has: x?.requires_network != null },
                  { field: "requires_secrets", use: "env[].sensitive", has: x?.requires_secrets != null },
                  { field: "reads", use: "effects.reads / file.mode", has: x?.reads != null },
                  { field: "writes", use: "effects.writes / file.mode", has: x?.writes != null },
                  { field: "idempotent", use: "effects.writes[].idempotent / effects.network.idempotent", has: x?.idempotent != null },
                  {
                    field: "idempotent_note",
                    use: "effects.writes[].idempotent_note / effects.network.idempotent_note",
                    has: x != null && Wire.typeOf(x.idempotent_note) !== "null",
                  },
                ]
                  .filter((r) => r.has)
                  .map((r) => ({
                    path: cs.base + "/commands/" + cs.escaped.reduce((t: string, e) => (e.name === c ? e.token : t), c) + "/x-agent/" + r.field,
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
              (self.command_sets[cs.set]?.commands ?? {})[c]?.effects?.risk_level != null ||
              ((self.command_sets[cs.set]?.commands ?? {})[c]?.effects?.description ?? "") !== ""
            ),
        )
        .map((c) => ({
          path: cs.base + "/commands/" + cs.escaped.reduce((t: string, e) => (e.name === c ? e.token : t), c) + "/memory_ref",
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
      self.artifact_slots != null
        ? ([] as VerdictItem[])
        : cs.ids
            .filter(
              (c) =>
                (((self.command_sets[cs.set]?.commands ?? {})[c]?.effects?.reads ?? ([] as WireValue[])).length > 0 &&
                  Wire.typeOf(((self.command_sets[cs.set]?.commands ?? {})[c]?.effects?.reads ?? ([] as WireValue[]))[0] ?? null) === "string") ||
                (((self.command_sets[cs.set]?.commands ?? {})[c]?.effects?.writes ?? ([] as WireValue[])).length > 0 &&
                  Wire.typeOf(((self.command_sets[cs.set]?.commands ?? {})[c]?.effects?.writes ?? ([] as WireValue[]))[0] ?? null) === "string"),
            )
            .map((c) => ({
              path: cs.base + "/commands/" + cs.escaped.reduce((t: string, e) => (e.name === c ? e.token : t), c) + "/effects",
              reason: "Effects use slot references but artifact_slots is not declared on the document",
            })),
    );
    const items: VerdictItem[] = nested.flat();
    return items.length === 0
      ? { valid: true, reason: "", items: [] as VerdictItem[] }
      : { valid: false, reason: "", items: items };
  }
}
