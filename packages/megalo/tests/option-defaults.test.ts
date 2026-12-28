import { describe, expect, it } from "vitest";
import { compileSource, DiagnosticSeverity, MEGALO_VERSIONS } from "../src";

const STRINGS =
  'string_table english\n\topt_name "Opt"\n\topt_desc "Desc"\n\tv0 "Zero"\n\tv1 "One"\nend\n';

const errors = async (options: string) => {
  const result = await compileSource(
    `${STRINGS}game_options\n${options}\nend\n`,
    { version: MEGALO_VERSIONS["107-mcc"] }
  );
  return result.diagnostics
    .filter((d) => d.severity === DiagnosticSeverity.Error)
    .map((d) => d.message);
};

const ranged = (defaultValue: number, min: number, max: number) =>
  errors(
    `\tranged_option r opt_name opt_desc ${defaultValue} ${min} ${max} end`
  );

const option = (defaultValue: number, values: number[]) =>
  errors(
    `\toption o\n\t\topt_name\n\t\topt_desc\n\t\t${defaultValue}\n${values
      .map((value, index) => `\t\t${value} v${index % 2} ""`)
      .join("\n")}\n\tend`
  );

describe("option defaults", () => {
  it("allows ranged defaults inside the range", async () => {
    expect(await ranged(5, 0, 10)).toEqual([]);
    expect(await ranged(0, 0, 10)).toEqual([]);
    expect(await ranged(10, 0, 10)).toEqual([]);
    expect(await ranged(-5, -10, 10)).toEqual([]);
  });

  it("rejects ranged defaults outside the range", async () => {
    expect(await ranged(-1, 0, 10)).toEqual([
      "Default value '-1' is not in the range [0, 10]",
    ]);
    expect(await ranged(50, 0, 10)).toEqual([
      "Default value '50' is not in the range [0, 10]",
    ]);
  });

  it("rejects a ranged minimum above the maximum", async () => {
    expect(await ranged(5, 10, 0)).toEqual([
      "Minimum value '10' is greater than maximum value '0'",
    ]);
  });

  it("allows option defaults from the value list", async () => {
    expect(await option(1, [0, 1])).toEqual([]);
    expect(await option(-1, [-1, 0, 1])).toEqual([]);
    expect(await option(0, [0, 0, 1])).toEqual([]);
  });

  it("rejects option defaults missing from the value list", async () => {
    expect(await option(5, [0, 1])).toEqual([
      "Default value was not found in the list of values.",
    ]);
  });
});
