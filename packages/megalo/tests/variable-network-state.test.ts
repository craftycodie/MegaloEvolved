import { describe, expect, it } from "vitest";
import { compileSource, DiagnosticSeverity, MEGALO_VERSIONS } from "../src";

const errors = async (declaration: string, scope = "global") => {
  const result = await compileSource(
    `variables ${scope}\n\t${declaration}\nend\n`,
    { version: MEGALO_VERSIONS["107-mcc"] }
  );
  return result.diagnostics
    .filter((d) => d.severity === DiagnosticSeverity.Error)
    .map((d) => d.message);
};

describe("variable network state", () => {
  it("only allows networked timers", async () => {
    expect(await errors("networked timer x 0")).toEqual([]);
    for (const scope of ["global", "player", "object", "team"]) {
      for (const state of ["local", "networked_high"]) {
        expect(
          await errors(`${state} timer x 0`, scope),
          `${scope} ${state}`
        ).toEqual(["Timer variables must be networked"]);
      }
    }
  });

  it("requires the network keyword", async () => {
    for (const type of ["number", "timer", "team", "player", "object"]) {
      const initial = type === "number" || type === "timer" ? "0" : "none";
      expect(await errors(`${type} x ${initial}`), type).toEqual([
        `Expected 'local', 'networked', 'networked_high', or 'end' but got '${type}'`,
      ]);
    }
  });
});
