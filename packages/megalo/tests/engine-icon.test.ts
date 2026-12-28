import { describe, expect, it } from "vitest";
import { compileSource, DiagnosticSeverity, MEGALO_VERSIONS } from "../src";

const errors = async (icon: string, prefix = "") => {
  const result = await compileSource(
    `${prefix}engine_data\n\ticon ${icon}\nend\n`,
    { version: MEGALO_VERSIONS["107-mcc"] }
  );
  return result.diagnostics
    .filter((d) => d.severity === DiagnosticSeverity.Error)
    .map((d) => d.message);
};

describe("engine_data icon", () => {
  it("allows -1 to 30, constants and booleans", async () => {
    for (const icon of ["-1", "0", "30", "true", "false"]) {
      expect(await errors(icon), icon).toEqual([]);
    }
    expect(
      await errors("my_icon", "constants\n\tnumber my_icon 5\nend\n")
    ).toEqual([]);
  });

  it("rejects values outside [-1, 31)", async () => {
    for (const icon of [-2, 31, 32, 100]) {
      expect(await errors(String(icon))).toEqual([
        `icon index ${icon} out of range [-1, 31)`,
      ]);
    }
  });

  it("checks a constant's value", async () => {
    expect(
      await errors("my_icon", "constants\n\tnumber my_icon 40\nend\n")
    ).toEqual(["icon index 40 out of range [-1, 31)"]);
  });
});
