# string_table

<AvailabilityCard reach="yes" halo4="yes" h2a="yes">


</AvailabilityCard>

Localized UI strings, organized by language.

```megalo
string_table english
	slayer_title "Slayer"
	slayer_description "Score points by killing players on the opposing team."
end
```

Each block names a language identifier. String names are referenced by symbol elsewhere in the script (e.g. `engine_data name slayer_title`).

Only strings that are actually referenced in the script are written into the compiled gametype. Symbols defined in `string_table` but never used elsewhere are omitted from the output and do not count toward the limits below.

A compiled gametype may contain at most **112** string entries and **19,456** bytes of string data total across all languages.

String tables are usually included through wrapper files — see [include](/language/elements/include).

## Supported languages

MegaloEdit accepts these language identifiers after `string_table`:

- `english`
- `japanese`
- `german`
- `french`
- `spanish`
- `mexican_spanish`
- `italian`
- `korean`
- `traditional_chinese`
- `simplified_chinese`
- `portuguese`
- `polish`

## Duplicate symbols

Within a single `string_table` block, each symbol may appear only once.

Across separate `string_table` blocks for the same language, MegaloEdit rejects duplicate symbols when both definitions are actually parsed. If an [`include`](/language/elements/include) file was already loaded earlier in the same script, a second `include` of that path is skipped entirely (MegaloEdit tracks included paths case-insensitively), so shared string files such as `strings/slayer_strings.txt` are not merged twice when multiple wrappers reference them.

```text
String table for language english already has a string for token foo defined
```

Shipped Reach scripts avoid this by defining each symbol once across their include tree. Re-defining a symbol in a later block or include is a compile error, not a silent override.

## Replacement tokens across languages

When a string is defined in more than one language, every translation must use the same replacement tokens (`%n`, `%p`, `%t`, `%o`, `%s`) in the same order. Other `%` letters and `%%` don't count. The check only covers strings the script uses, and each translation is compared with english (or the first declared language when there is no english).

```text
String (kills) has different replacement tokens for language japanese than for other languages
```

MegaloEdit reads a string's replacement tokens from its english text only. A string with no english text is treated as having no tokens, so MegaloEdit refuses the values written after it. MegaCrow reads the first declared language instead. This is an error on the MegaloEdit profile and a warning on MegaloEvolved.

## Base-derived scripts

`string_table` and string [`include`](/language/elements/include) directives can appear in [base-derived scripts](/language/base-files) to add localized strings.

## See also

- [include](/language/elements/include)
