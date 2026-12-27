import { describe, expect, it } from "vitest";
import { compileSource, DiagnosticSeverity, MEGALO_VERSIONS } from "../src";

const errors = async (source: string) => {
  const result = await compileSource(source, {
    version: MEGALO_VERSIONS["107-mcc"],
  });
  return result.diagnostics
    .filter((d) => d.severity === DiagnosticSeverity.Error)
    .map((d) => d.message);
};

const trigger = (kind: string) => `trigger ${kind}\nend\n`;

describe("single-use triggers", () => {
  it("rejects a second trigger of each single-use kind", async () => {
    for (const [kind, label] of [
      ["local", "local"],
      ["pregame", "pregame"],
      ["initialization", "initialization"],
      ["local_initialization", "local initialization"],
      ["host_migration", "host migration"],
      ["double_migration", "double migration"],
      ["object_death", "object death"],
    ]) {
      expect(await errors(trigger(kind!) + trigger(kind!)), kind).toEqual([
        `Limit of 1 ${label} trigger per game engine`,
      ]);
    }
  });

  it("allows one of each kind, in any order", async () => {
    expect(
      await errors(
        [
          "local",
          "pregame",
          "initialization",
          "local_initialization",
          "host_migration",
          "double_migration",
          "object_death",
        ]
          .map(trigger)
          .join("")
      )
    ).toEqual([]);
  });

  it("allows any number of general triggers", async () => {
    expect(await errors(trigger("general").repeat(3))).toEqual([]);
  });
});
