import { describe, expect, it } from "vitest";
import {
  analyzeDocument,
  completionsAtPosition,
} from "../src/language-service";
import { DEFAULT_MEGACROW_EXTENSIONS } from "../src/megacrow-extensions";
import { MEGALO_VERSIONS } from "../src/version";

// The last version with requisition palettes; it has the other blocks too.
const version = MEGALO_VERSIONS["73"];

/** Completion labels at the `|` marker. */
const labelsAt = async (marked: string): Promise<string[]> => {
  const offset = marked.indexOf("|");
  const before = marked.slice(0, offset).split("\n");
  const snapshot = await analyzeDocument(marked.replace("|", ""), { version });
  return completionsAtPosition(snapshot, {
    line: before.length - 1,
    character: before.at(-1)!.length,
  }).map((item) => item.label);
};

describe("named block completion", () => {
  it.each([
    "map_object",
    "loadout",
    "loadout_palette",
    "requisition_palette",
    "trigger",
    "string_table",
    "hud_widgets",
  ])("still offers `%s` once it is typed in full", async (keyword) => {
    expect(await labelsAt(`${keyword}|`)).toContain(keyword);
    expect(
      await labelsAt(`${keyword}|\n\ntrigger general\n\t\nend\n`)
    ).toContain(keyword);
  });

  it.each([
    "map_object",
    "loadout",
    "loadout_palette",
    "requisition_palette",
  ])("offers nothing where `%s` takes its new name", async (keyword) => {
    expect(await labelsAt(`${keyword} |\n\t\nend\n`)).toEqual([]);
    expect(await labelsAt(`${keyword} e|\n\t\nend\n`)).toEqual([]);
  });

  it("offers the unused properties, in order and without a second end", async () => {
    expect(await labelsAt("map_object a\n\t|\nend\n")).toEqual([
      "label",
      "type",
      "team",
      "user_data",
      "min",
    ]);
    expect(await labelsAt("map_object a\n\tteam each\n\t|\nend\n")).toEqual([
      "label",
      "type",
      "user_data",
      "min",
    ]);
    expect(await labelsAt("loadout a\n\tgrenades none\n\t|\nend\n")).toEqual([
      "name",
      "primary_weapon",
      "backpack_weapon",
      "equipment",
    ]);
  });

  it("offers values on the last line before end", async () => {
    expect(await labelsAt("map_object a\n\ttype |\nend\n")).toContain(
      "spartan"
    );
    expect(await labelsAt("map_object a\n\tteam |\nend\n")).toContain("each");
    expect(await labelsAt("map_object a\n\tmin |\nend\n")).toEqual([]);
  });

  it("offers the requisition values the compiler accepts", async () => {
    const at = (line: string) =>
      labelsAt(`requisition_palette a\n\t${line}\nend\n`);
    expect(await at("baseline |")).toEqual([
      "empty",
      "spartan",
      "elite",
      "full",
    ]);
    expect(await at("item |")).toContain("banshee");
    expect(await at('item "banshee" |')).toEqual([
      "enabled",
      "disabled",
      "full",
    ]);
  });
});

describe("half-typed blocks", () => {
  it.each([
    "loadout",
    "loadout_palette",
    "map_object a\n\ttype",
    "requisition_palette a\n\titem",
    "engine_data\n\tname",
    "game_options\n\toption",
    "teams\n\tteam\n\t\tmodel",
    "string_table english\n\ta",
  ])("reports an error instead of crashing on %j", async (source) => {
    const snapshot = await analyzeDocument(source, { version });
    expect(snapshot.parseDiagnostics.length).toBeGreaterThan(0);
  });

  it.each([
    "map_object a\n\ttype\nend\n",
    "map_object a\n\tmin\nend\n",
    "requisition_palette a\n\tbaseline\nend\n",
    'requisition_palette a\n\titem "banshee"\nend\n',
    "loadout\n\t\nend\n",
    "loadout_palette\n\t\nend\n",
  ])("a missing value does not swallow the end of %j", async (source) => {
    const snapshot = await analyzeDocument(
      `${source}trigger general\n\t\nend\n`,
      { version }
    );
    expect(snapshot.ast.elements).toHaveLength(2);
    expect(snapshot.parseDiagnostics).toHaveLength(1);
  });

  it("still allows a loadout named end without reserved keywords", async () => {
    const snapshot = await analyzeDocument("loadout end\nend\n", {
      version,
      megacrowExtensions: DEFAULT_MEGACROW_EXTENSIONS,
    });
    expect(snapshot.parseDiagnostics).toHaveLength(0);
  });
});
