import { describe, expect, it } from "vitest";
import { compileSource, DiagnosticSeverity, MEGALO_VERSIONS } from "../src";

const errors = async (filter: string) => {
  const result = await compileSource(
    `variables global\n\tnetworked object o none\nend\nmap_object flt\n${filter}\nend\ntrigger general\n\taction create_object "flag" at o label flt\nend\n`,
    { version: MEGALO_VERSIONS["107-mcc"] }
  );
  return result.diagnostics
    .filter((d) => d.severity === DiagnosticSeverity.Error)
    .map((d) => d.message);
};

const NO_LABEL = "Cannot label an object with a filter that has no label.";

describe("create_object label filter", () => {
  it("allows a filter with a label", async () => {
    expect(await errors('\tlabel "x"')).toEqual([]);
    expect(await errors('\tlabel "x"\n\ttype "flag"')).toEqual([]);
  });

  it("rejects a filter with no label", async () => {
    for (const filter of ['\ttype "flag"', "", "\tuser_data 3", "\tmin 2"]) {
      expect(await errors(filter), filter).toEqual([NO_LABEL]);
    }
  });
});

describe("map_object team", () => {
  const teams = (got: string) =>
    `Expected 'none', 'defenders', 'attackers', 'third_party', 'fourth_party', 'fifth_party', 'sixth_party', 'seventh_party', 'eighth_party', 'neutral', or 'each' but got '${got}'`;

  it("lists the team names for any invalid value", async () => {
    for (const [team, got] of [
      ["0", "0"],
      ['"defenders"', "defenders"],
      ["team_0", "team_0"],
    ]) {
      expect(await errors(`\tlabel "x"\n\tteam ${team}`)).toEqual([
        teams(got!),
      ]);
    }
  });
});
