import { describe, expect, it } from "vitest";
import {
  compileSource,
  DiagnosticSeverity,
  MEGALO_VERSIONS,
  type SupportedMegaloVersion,
} from "../src";

const PREGAME = "Cannot use this variable in a pre-game trigger";
const NETWORKED =
  "networked variable can't be written to in local or pregame trigger";

const PRELUDE = `string_table english
\topt_name "Opt"
\topt_desc "Desc"
\tv0 "Zero"
\tv1 "One"
end
game_options
\toption opt
\t\topt_name
\t\topt_desc
\t\t0
\t\t0 v0 ""
\t\t1 v1 ""
\tend
end
constants
\tnumber k_one 1
end
variables global
\tnetworked number n 0
\tlocal number ln 0
\tnetworked player p none
\tlocal player lp none
\tnetworked timer tm 5
end
variables player
\tnetworked number pn 0
end
`;

const errors = async (
  body: string,
  version: SupportedMegaloVersion = MEGALO_VERSIONS["107-mcc"]
) => {
  const result = await compileSource(
    `${PRELUDE}trigger pregame\n${body}\nend\n`,
    { version }
  );
  return result.diagnostics
    .filter((d) => d.severity === DiagnosticSeverity.Error)
    .map((d) => d.message);
};

const condition = (operand: string) =>
  `\tcondition if ${operand} == 1\n\taction set symmetric_gametype = true`;

describe("number references in pregame triggers", () => {
  it("allows constants, options, built-in options and symmetric_gametype", async () => {
    for (const operand of [
      "1",
      "k_one",
      "opt",
      "teams_enabled",
      "score_to_win_round",
      "symmetric_gametype",
    ]) {
      expect(await errors(condition(operand)), operand).toEqual([]);
    }
    expect(await errors("\taction set symmetric_gametype = opt")).toEqual([]);
  });

  it("rejects script numbers, member numbers and other built-ins", async () => {
    for (const operand of ["n", "ln", "p.pn", "p.score", "round_index"]) {
      expect(await errors(condition(operand)), operand).toEqual([PREGAME]);
    }
    expect(await errors("\taction set symmetric_gametype = n")).toEqual([
      PREGAME,
    ]);
    expect(await errors("\taction set ln = 1")).toEqual([PREGAME]);
  });

  it("checks nested blocks", async () => {
    expect(
      await errors(`\taction set symmetric_gametype = true
\tbegin
\t\tcondition if n == 1
\tend`)
    ).toEqual([PREGAME]);
  });

  it("does not affect other triggers", async () => {
    const result = await compileSource(
      `${PRELUDE}trigger general\n${condition("n")}\nend\n`.replace(
        "action set symmetric_gametype = true",
        "action set ln = n"
      ),
      { version: MEGALO_VERSIONS["107-mcc"] }
    );
    expect(
      result.diagnostics.filter((d) => d.severity === DiagnosticSeverity.Error)
    ).toEqual([]);
  });

  it("applies to other builds", async () => {
    expect(await errors(condition("n"), MEGALO_VERSIONS["106"])).toEqual([
      PREGAME,
    ]);
  });
});

describe("writes in pregame triggers", () => {
  it("treats pregame as local: only local variables can be written", async () => {
    expect(await errors("\taction set p = lp")).toEqual([NETWORKED]);
    expect(await errors("\taction set tm = 5")).toEqual([NETWORKED]);
    expect(await errors("\taction set lp = p")).toEqual([]);
  });

  it("still allows reading players and timers", async () => {
    expect(
      await errors(`\tcondition if p == lp
\tcondition if tm < 1
\taction set symmetric_gametype = true`)
    ).toEqual([]);
  });
});
