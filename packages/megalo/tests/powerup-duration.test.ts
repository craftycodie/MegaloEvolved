import { describe, expect, it } from "vitest";
import { compileSource, DiagnosticSeverity, MEGALO_VERSIONS } from "../src";

const errors = async (override: string) => {
  const result = await compileSource(`game_options\n\t${override}\nend\n`, {
    version: MEGALO_VERSIONS["107-mcc"],
  });
  return result.diagnostics
    .filter((d) => d.severity === DiagnosticSeverity.Error)
    .map((d) => d.message);
};

describe("powerup duration overrides", () => {
  for (const [color, label] of [
    ["red", "Red"],
    ["blue", "Blue"],
    ["yellow", "Yellow"],
  ] as const) {
    it(`allows ${color} durations in [0, 120]`, async () => {
      for (const value of [0, 1, 120]) {
        expect(
          await errors(`override ${color}_powerup_duration ${value}`)
        ).toEqual([]);
      }
    });

    it(`rejects ${color} durations outside [0, 120]`, async () => {
      for (const value of [121, 128, -1]) {
        expect(
          await errors(`override ${color}_powerup_duration ${value}`)
        ).toEqual([
          `${label} powerup duration was out of range, maximum 120 seconds, got ${value}!`,
        ]);
      }
    });
  }

  it("checks lock override too", async () => {
    expect(await errors("lock override red_powerup_duration 121")).toEqual([
      "Red powerup duration was out of range, maximum 120 seconds, got 121!",
    ]);
  });
});
