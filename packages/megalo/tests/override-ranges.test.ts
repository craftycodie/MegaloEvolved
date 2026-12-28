import { describe, expect, it } from "vitest";
import {
  compileSource,
  DiagnosticSeverity,
  MEGALO_VERSIONS,
  type SupportedMegaloVersion,
} from "../src";
import { decodeMglo } from "../src/decode-mglo";

// Errors with strictOverrideRanges (the MegaloEvolved profile).
const errors = async (
  override: string,
  version: SupportedMegaloVersion = MEGALO_VERSIONS["107-mcc"]
) => {
  const result = await compileSource(`game_options\n\t${override}\nend\n`, {
    version,
    megacrowExtensions: { strictOverrideRanges: true },
  });
  return result.diagnostics
    .filter((d) => d.severity === DiagnosticSeverity.Error)
    .map((d) => d.message);
};

// [override, MCC max, 360 max, engine default]
const RANGES: [string, number, number, number][] = [
  ["round_time_limit", 59, 60, 8],
  ["round_count", 30, 31, 1],
  ["early_victory_win_count", 4, 5, 2],
  ["lives_per_round", 49, 50, 0],
  ["team_lives_per_round", 100, 100, 0],
  ["respawn_time", 254, 255, 5],
  ["suicide_respawn_penalty", 239, 240, 5],
  ["betrayal_respawn_penalty", 239, 240, 5],
  ["respawn_time_growth", 15, 15, 0],
  ["loadout_selection_time", 15, 15, 10],
  ["respawn_traits_duration", 59, 60, 5],
];

const message = (name: string, value: number, max: number, fallback: number) =>
  `${name} must be in [0, ${max}], got ${value}. The engine resets it to ${fallback}.`;

describe("built-in override ranges", () => {
  for (const [name, mccMax, x360Max, fallback] of RANGES) {
    it(`checks ${name} on 107-mcc`, async () => {
      expect(await errors(`override ${name} 0`)).toEqual([]);
      expect(await errors(`override ${name} ${mccMax}`)).toEqual([]);
      expect(await errors(`override ${name} ${mccMax + 1}`)).toEqual([
        message(name, mccMax + 1, mccMax, fallback),
      ]);
    });

    it(`checks ${name} on 107`, async () => {
      const version = MEGALO_VERSIONS["107"];
      expect(await errors(`override ${name} ${x360Max}`, version)).toEqual([]);
      expect(await errors(`override ${name} ${x360Max + 1}`, version)).toEqual([
        message(name, x360Max + 1, x360Max, fallback),
      ]);
    });
  }

  it("checks lock override and negative values", async () => {
    expect(await errors("lock override early_victory_win_count 5")).toEqual([
      message("early_victory_win_count", 5, 4, 2),
    ]);
    expect(await errors("override round_count -1")).toEqual([
      message("round_count", -1, 30, 1),
    ]);
  });
});

describe("alpha override ranges", () => {
  it("uses the alpha engine's round_count and respawn_time ranges", async () => {
    const version = MEGALO_VERSIONS["49"];
    expect(await errors("override round_count 10", version)).toEqual([]);
    expect(await errors("override round_count 11", version)).toEqual([
      message("round_count", 11, 10, 1),
    ]);
    expect(await errors("override respawn_time 241", version)).toEqual([
      message("respawn_time", 241, 240, 5),
    ]);
  });
});

describe("override ranges on the MegaloEdit profile", () => {
  it("warns and writes the engine default, as MegaloEdit does", async () => {
    const result = await compileSource(
      "game_options\n\toverride round_count 1000\n\toverride early_victory_win_count 5\nend\n",
      { version: MEGALO_VERSIONS["107-mcc"] }
    );
    expect(result.diagnostics.map((d) => [d.severity, d.message])).toEqual([
      [DiagnosticSeverity.Warning, message("round_count", 1000, 30, 1)],
      [DiagnosticSeverity.Warning, message("early_victory_win_count", 5, 4, 2)],
    ]);
    const gametype = decodeMglo(result.bytes!).gametype as any;
    const misc = gametype.m_base_variant.m_miscellaneous_options;
    expect(misc.m_round_limit).toBe(1);
    expect(misc.m_early_victory_win_count).toBe(2);
  });
});
