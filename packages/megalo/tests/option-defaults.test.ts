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

describe("option values", () => {
  const values = (count: number) =>
    Array.from({ length: count }, (_, index) => index);

  it("allows up to 8 values in an option", async () => {
    expect(await option(0, values(8))).toEqual([]);
  });

  it("rejects more than 8 values in an option", async () => {
    expect(await option(0, values(9))).toEqual([
      "Too many values for user-defined option o; max is 8",
    ]);
  });

  it("allows values in [-500, 500]", async () => {
    expect(await option(500, [500, -500])).toEqual([]);
    expect(await ranged(0, -500, 500)).toEqual([]);
  });

  it("rejects option values outside [-500, 500]", async () => {
    expect(await option(0, [501, 0])).toEqual([
      "Option value 501 was outside the valid range[-500, 500]",
    ]);
    expect(await option(0, [0, 600])).toEqual([
      "Option value 600 was outside the valid range[-500, 500]",
    ]);
  });

  it("rejects ranged values outside [-500, 500]", async () => {
    expect(await ranged(0, -501, 0)).toEqual([
      "Option value -501 was outside the valid range[-500, 500]",
    ]);
    expect(await ranged(0, 0, 100000)).toEqual([
      "Option value 100000 was outside the valid range[-500, 500]",
    ]);
    expect(await ranged(600, 0, 10)).toEqual([
      "Option value 600 was outside the valid range[-500, 500]",
    ]);
  });
});

describe("ranged option value count", () => {
  it("rejects more than 2 values", async () => {
    expect(
      await errors("\tranged_option r opt_name opt_desc 5 0 10 20 end")
    ).toEqual(["Too many values for user-defined ranged option; max is 2"]);
    expect(
      await errors("\tranged_option r opt_name opt_desc 5 0 10 20 30 end")
    ).toEqual(["Too many values for user-defined ranged option; max is 2"]);
  });

  it("rejects fewer than 2 values", async () => {
    expect(await errors("\tranged_option r opt_name opt_desc 5 0 end")).toEqual(
      [
        "Error reading user-defined ranged option: must define minimum and maximum values",
      ]
    );
  });
});
