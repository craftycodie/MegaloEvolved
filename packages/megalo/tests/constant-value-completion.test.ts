import { describe, expect, it } from "vitest";
import {
  analyzeDocument,
  completionsAtPosition,
} from "../src/language-service";
import { ALL_MEGACROW_EXTENSIONS } from "../src/megacrow-extensions";
import { MEGALO_VERSIONS } from "../src/version";

const PRELUDE = `constants
\tnumber k_my_constant 3
end
variables global
\tnetworked number my_number 0
end
`;

/** Labels offered at the `|` in `block`, which follows the prelude. */
const labelsAt = async (block: string): Promise<string[]> => {
  const marked = `${PRELUDE}${block}\n`;
  const before = marked.slice(0, marked.indexOf("|")).split("\n");
  const snapshot = await analyzeDocument(marked.replace("|", ""), {
    version: MEGALO_VERSIONS["107-mcc"],
    megacrowExtensions: ALL_MEGACROW_EXTENSIONS,
  });
  return completionsAtPosition(snapshot, {
    line: before.length - 1,
    character: before.at(-1)!.length,
  }).map((item) => item.label);
};

const expectConstantsOnly = (labels: string[]) => {
  expect(labels).toContain("k_my_constant");
  expect(labels).not.toContain("my_number");
  expect(labels).not.toContain("dead_player_voice_enabled");
  expect(new Set(labels).size).toBe(labels.length);
};

describe("values that must be constant", () => {
  it.each([
    ["engine_data icon", "engine_data\n\ticon |\nend"],
    ["map_permissions exception", "map_permissions\n\texception |\nend"],
    ["player_rating", "player_rating\n\trating_scale |\nend"],
    ["constants", "constants\n\tnumber k_other |\nend"],
    [
      "constants before another entry",
      "constants\n\tnumber k_other |\n\tnumber k_next 1\nend",
    ],
    [
      "player trait",
      "game_options\n\tplayer_traits t a b\n\t\tspeed |\n\tend\nend",
    ],
  ])("offers constants without game options or variables for %s", async (_, block) => {
    const labels = await labelsAt(block);
    expectConstantsOnly(labels);
    expect(labels).not.toContain("true");
  });

  it.each([
    ["map_permissions default", "map_permissions\n\tdefault |\nend"],
    ["show_in_scoreboard", "player_rating\n\tshow_in_scoreboard |\nend"],
    ["override", "game_options\n\toverride dead_player_voice_enabled |\nend"],
    [
      "boolean trait",
      "game_options\n\tplayer_traits t a b\n\t\tinfinite_ammo |\n\tend\nend",
    ],
  ])("also offers true and false for %s", async (_, block) => {
    const labels = await labelsAt(block);
    expectConstantsOnly(labels);
    expect(labels).toEqual(expect.arrayContaining(["true", "false"]));
  });

  it("replaces a wrong icon value", async () => {
    const labels = await labelsAt("engine_data\n\ticon k_my_con|\nend");
    expectConstantsOnly(labels);
  });

  it("offers only true and false for sprinting", async () => {
    expect(
      await labelsAt(
        "game_options\n\tplayer_traits t a b\n\t\tsprinting |\n\tend\nend"
      )
    ).toEqual(["true", "false"]);
  });
});
