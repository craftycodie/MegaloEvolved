import { describe, expect, it } from "vitest";
import { compileSource, DiagnosticSeverity, MEGALO_VERSIONS } from "../src";

const errors = async (condition: string, timerComparisons: boolean) => {
  const result = await compileSource(
    `variables global\n\tnetworked timer t 30\n\tnetworked timer u 30\n\tnetworked number n 0\nend\ntrigger general\n\tcondition if ${condition}\n\taction set n = 1\nend\n`,
    {
      version: MEGALO_VERSIONS["107-mcc"],
      megacrowExtensions: { timerComparisons },
    }
  );
  return result.diagnostics
    .filter((d) => d.severity === DiagnosticSeverity.Error)
    .map((d) => d.message);
};

const OPERATOR = (got: string) =>
  `Expected 'less_than', 'greater_than', '<', or '>' when comparing a timer, but got '${got}'. MegaloEdit only takes these; the engine runs the others on whole displayed seconds.`;
const RIGHT_EQUALS =
  "MegaloEdit can't compare a number '==' a timer. Put the timer on the left with '<' or '>', or use '!='.";

describe("timer comparisons on the MegaloEdit profile", () => {
  it("allows what MegaloEdit allows", async () => {
    for (const condition of [
      "t < 5",
      "t > n",
      "t < u",
      "n < t",
      "5 < t",
      "n != t",
      "n <= t",
      "n >= t",
    ]) {
      expect(await errors(condition, false), condition).toEqual([]);
    }
  });

  it("only takes < and > with a timer on the left", async () => {
    for (const op of ["==", "!=", "<=", ">="]) {
      expect(await errors(`t ${op} 5`, false), op).toEqual([OPERATOR(op)]);
    }
  });

  it("refuses == with a timer only on the right", async () => {
    expect(await errors("n == t", false)).toEqual([RIGHT_EQUALS]);
    expect(await errors("5 == t", false)).toEqual([RIGHT_EQUALS]);
  });
});

describe("timer comparisons with the timerComparisons extension", () => {
  it("allows every comparison", async () => {
    for (const condition of [
      "t == 5",
      "t != 5",
      "t <= u",
      "5 == t",
      "n == t",
    ]) {
      expect(await errors(condition, true), condition).toEqual([]);
    }
  });
});
