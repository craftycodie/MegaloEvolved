import { describe, expect, it } from "vitest";
import { compileSource, DiagnosticSeverity, MEGALO_VERSIONS } from "../src";

const VARIABLES =
  "variables global\n\tnetworked number x 0\n\tnetworked timer y 0\nend\n";

// Replacement arguments for the english (or first) text: %n -> x, %s -> y.
const replacementArgs = (text: string) =>
  [...text.replace(/%%/g, "").matchAll(/%([ns])/g)]
    .map(([, token]) => (token === "n" ? " x" : " y"))
    .join("");

const compile = async (tables: [string, string][], use = true) => {
  const strings = tables
    .map(([language, text]) => `string_table ${language}\n\ts "${text}"\nend\n`)
    .join("");
  const english = tables.find(([language]) => language === "english")?.[1];
  const args = replacementArgs(english ?? tables[0]![1]);
  const trigger = use
    ? `trigger general\n\taction hud_post_message everyone none s${args}\nend\n`
    : "";
  const result = await compileSource(VARIABLES + strings + trigger, {
    version: MEGALO_VERSIONS["107-mcc"],
  });
  return result.diagnostics.filter(
    (d) => d.severity === DiagnosticSeverity.Error
  );
};

const errors = async (tables: [string, string][], use = true) =>
  (await compile(tables, use)).map((d) => d.message);

const differ = (language: string) =>
  `String (s) has different replacement tokens for language ${language} than for other languages`;

describe("string replacement tokens", () => {
  it("allows matching tokens across languages", async () => {
    expect(
      await errors([
        ["english", "%n kills"],
        ["japanese", "%n キル"],
      ])
    ).toEqual([]);
    expect(
      await errors([
        ["english", "kills"],
        ["japanese", "キル"],
      ])
    ).toEqual([]);
  });

  it("ignores unknown letters and %% escapes", async () => {
    expect(
      await errors([
        ["english", "%z"],
        ["japanese", "z"],
      ])
    ).toEqual([]);
    expect(
      await errors([
        ["english", "%%n"],
        ["japanese", "n"],
      ])
    ).toEqual([]);
  });

  it("rejects different kind, count or order", async () => {
    for (const japanese of ["%s", "%n %n", "", "%n %s"]) {
      expect(
        await errors([
          ["english", "%n"],
          ["japanese", japanese],
        ]),
        japanese
      ).toEqual([differ("japanese")]);
    }
    expect(
      await errors([
        ["english", "%n %s"],
        ["japanese", "%s %n"],
      ])
    ).toEqual([differ("japanese")]);
  });

  it("reports each language that differs from english", async () => {
    expect(
      await errors([
        ["japanese", "%n %n"],
        ["english", "%n"],
        ["french", "%n"],
        ["german", "%t"],
      ])
    ).toEqual([differ("japanese"), differ("german")]);
  });

  it("reports on the mismatching language's declaration", async () => {
    const [error] = await compile([
      ["english", "%n"],
      ["japanese", "%s"],
    ]);
    expect(error?.location).toMatchObject({ start: { line: 9 } });
  });

  it("skips unused strings", async () => {
    expect(
      await errors(
        [
          ["english", "%n"],
          ["japanese", "%s"],
        ],
        false
      )
    ).toEqual([]);
  });
});

describe("strings without english text", () => {
  const source = `${VARIABLES}string_table japanese\n\ts "%n キル"\nend\ntrigger general\n\taction hud_post_message everyone none s x\nend\n`;
  const message =
    "String (s) has no english text, so MegaloEdit ignores its replacement tokens and won't accept the values after it";

  const diagnostics = async (nonEnglishStringTokens: boolean) =>
    (
      await compileSource(source, {
        version: MEGALO_VERSIONS["107-mcc"],
        megacrowExtensions: { nonEnglishStringTokens },
      })
    ).diagnostics.map((d) => [d.severity, d.message]);

  it("errors on the MegaloEdit profile", async () => {
    expect(await diagnostics(false)).toEqual([
      [DiagnosticSeverity.Error, message],
    ]);
  });

  it("warns with the extension", async () => {
    expect(await diagnostics(true)).toEqual([
      [DiagnosticSeverity.Warning, message],
    ]);
  });
});
