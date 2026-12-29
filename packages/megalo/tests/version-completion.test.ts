import { describe, expect, it } from "vitest";
import { compileSource } from "../src";
import {
  analyzeDocument,
  completionsAtPosition,
} from "../src/language-service";
import { ALL_MEGACROW_EXTENSIONS } from "../src/megacrow-extensions";
import { MEGALO_VERSIONS } from "../src/version";

const CONSTANTS = "constants\n\tnumber k_a 1\nend\n";

const BLOCKS: Record<string, (entry: string) => string> = {
  override: (entry) => `${CONSTANTS}game_options\n\toverride ${entry}\nend\n`,
  trait: (entry) =>
    `${CONSTANTS}game_options\n\toverride base_player_traits\n\t\t${entry}\n\tend\nend\n`,
  team: (entry) => `${CONSTANTS}teams\n\tteam\n\t\t${entry}\n\tend\nend\n`,
  player_rating: (entry) => `${CONSTANTS}player_rating\n\t${entry}\nend\n`,
};

/** Entries that need more than one value on the line. */
const SKIPPED = new Set(["end", "loadout_palette", "color", "name"]);

describe.each([
  "49",
  "73",
  "106",
  "107",
  "107-mcc",
] as const)("completion for version %s", (name) => {
  const options = {
    version: MEGALO_VERSIONS[name],
    megacrowExtensions: ALL_MEGACROW_EXTENSIONS,
  };

  const labelsAt = async (script: string): Promise<string[]> => {
    const [before, after] = script.split("|") as [string, string];
    const snapshot = await analyzeDocument(before + after, options);
    const lines = before.split("\n");
    return completionsAtPosition(snapshot, {
      line: lines.length - 1,
      character: lines.at(-1)!.length,
    }).map((item) => item.label);
  };

  const errorsIn = async (script: string): Promise<string[]> =>
    (await compileSource(script, options)).diagnostics
      .filter((entry) => entry.severity === 0)
      .map((entry) => entry.message);

  it("only offers entries that compile", async () => {
    const topLevel = await labelsAt("|\n");
    for (const [block, script] of Object.entries(BLOCKS)) {
      if (block === "player_rating" && !topLevel.includes(block)) {
        continue;
      }
      for (const entry of await labelsAt(script("|"))) {
        if (SKIPPED.has(entry) || entry.endsWith("_traits")) {
          continue;
        }
        // The first value offered, or a plain number.
        const [value = "1"] = await labelsAt(script(`${entry} |`));
        expect(
          await errorsIn(script(`${entry} ${value}`)),
          `${block} ${entry} ${value}`
        ).toEqual([]);
      }
    }
  });

  it("only offers statements that are supported", async () => {
    const isOld = MEGALO_VERSIONS[name].version < 106;
    const conditions = await labelsAt("trigger general\n\tcondition |\nend\n");
    expect(conditions.includes("game_is_forge")).toBe(
      MEGALO_VERSIONS[name].version >= 107
    );
    const body = await labelsAt("trigger general\n\t|\nend\n");
    expect(body.includes("begin")).toBe(name === "107-mcc");
    const topLevel = await labelsAt("|\n");
    expect(topLevel.includes("requisition_palette")).toBe(isOld);
    expect(topLevel.includes("map_permissions")).toBe(!isOld);
  });
});
