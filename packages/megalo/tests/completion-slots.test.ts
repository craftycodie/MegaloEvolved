import { describe, expect, it } from "vitest";
import {
  analyzeDocument,
  completionsAtPosition,
} from "../src/language-service";
import { ALL_MEGACROW_EXTENSIONS } from "../src/megacrow-extensions";
import { MEGALO_VERSIONS } from "../src/version";

const PRELUDE = `string_table english
	s_a "Hello"
	engine_category_slayer "Slayer"
end
constants
	number k_a 1
end
variables global
	local number n 0
	networked timer t 5
	local object o none
	local player p none
	networked team tm none
end
variables player
	local number pn 0
end
variables object
	networked timer ot 5
end
hud_widgets
	w_a top_left
end
`;

/** Labels at `|` in a script that follows the prelude. */
const labelsAt = async (script: string): Promise<string[]> => {
  const [before, after] = `${PRELUDE}${script}`.split("|") as [string, string];
  const snapshot = await analyzeDocument(before + after, {
    version: MEGALO_VERSIONS["107-mcc"],
    megacrowExtensions: ALL_MEGACROW_EXTENSIONS,
  });
  const lines = before.split("\n");
  return completionsAtPosition(snapshot, {
    line: lines.length - 1,
    character: lines.at(-1)!.length,
  }).map((item) => item.label);
};

const inTrigger = (line: string, rest = ""): Promise<string[]> =>
  labelsAt(`trigger general\n\t${line}\n${rest}end\n`);

const FORMATS = ["number", "timer", "delta", "percentage"];

describe("constants", () => {
  const at = (line: string) => labelsAt(`constants\n\t${line}\nend\n`);

  it("offers nothing where the name goes or after the value", async () => {
    expect(await at("number |")).toEqual([]);
    expect(await at("number | 1")).toEqual([]);
    expect(await at("number k_new 1 |")).toEqual([]);
  });

  it("offers other constants as the value, not the one being declared", async () => {
    expect(await at("number k_new |")).toEqual(["k_a"]);
  });
});

describe("engine_data", () => {
  it("offers categories when the value is missing", async () => {
    expect(await labelsAt("engine_data\n\tcategory |\nend\n")).toEqual([
      "slayer",
    ]);
  });
});

describe("teams", () => {
  it("leaves out values the compiler rejects", async () => {
    expect((await labelsAt("teams\n\tmodel |\nend\n")).sort()).toEqual([
      "by_designator",
      "elite",
      "spartan",
    ]);
    const designators = await labelsAt(
      "teams\n\tteam\n\t\tdesignator |\n\tend\nend\n"
    );
    expect(designators).toContain("defenders");
    expect(designators).not.toContain("none");
    expect(designators).not.toContain("neutral");
  });
});

describe("grenades", () => {
  it.each([
    ["loadout", (line: string) => `loadout lo\n\tgrenades ${line}\nend\n`],
    [
      "player traits",
      (line: string) =>
        `game_options\n\tplayer_traits tr\n\t\ts_a\n\t\ts_a\n\t\tinitial_grenades ${line}\n\tend\nend\n`,
    ],
  ])("offers the type after a count in %s", async (_, script) => {
    expect(await labelsAt(script("|"))).toEqual(["none", "default"]);
    expect(await labelsAt(script("2 |"))).toEqual(["frag", "plasma", "each"]);
    expect(await labelsAt(script("2 frag |"))).toEqual([]);
    expect(await labelsAt(script("none |"))).toEqual([]);
  });
});

describe("game_stats", () => {
  it.each([
    ["last in the block", ""],
    ["before another stat", "\tst_b number s_a none 1\n"],
  ])("follows the stat's slots, %s", async (_, rest) => {
    const at = (line: string) =>
      labelsAt(`game_stats\n\t${line}\n${rest}end\n`);
    expect(await at("st_a |")).toEqual(FORMATS);
    expect(await at("st_a number |")).toContain("s_a");
    expect(await at("st_a number s_a |")).toEqual(["none", "team"]);
    expect(await at("st_a number s_a none |")).toEqual([]);
  });
});

describe("game_options", () => {
  const at = (body: string) => labelsAt(`game_options\n${body}\nend\n`);

  it("follows an option's slots", async () => {
    expect(await at("\toption |\n\tend")).toEqual([]);
    expect(await at("\toption op |\n\tend")).toContain("s_a");
    expect(await at("\toption op\n\t\t|\n\tend")).toContain("s_a");
    expect(await at("\toption op\n\t\ts_a\n\t\ts_a\n\t\t|\n\tend")).toEqual([
      "true",
      "false",
      "k_a",
    ]);
    const label = await at(
      "\toption op\n\t\ts_a\n\t\ts_a\n\t\t0\n\t\t0 |\n\tend"
    );
    expect(label).toContain("s_a");
    expect(label).not.toContain("override");
  });

  it("follows a ranged option's slots", async () => {
    expect(await at("\tranged_option ro s_a |\n\tend")).toContain("s_a");
    expect(await at("\tranged_option ro s_a s_a 1 |\n\tend")).toEqual(["k_a"]);
  });

  it("offers strings, then traits, in player_traits", async () => {
    expect(await at("\tplayer_traits |\n\tend")).toEqual([]);
    expect(await at("\tplayer_traits tr\n\t\t|\n\tend")).toContain("s_a");
    const traits = await at(
      "\tplayer_traits tr\n\t\ts_a\n\t\ts_a\n\t\t|\n\tend"
    );
    expect(traits).toContain("speed");
    expect(traits).not.toContain("s_a");
  });

  it("goes back to entries after an inherited option's value", async () => {
    expect(await at("\toption 0 1\n\t|")).toContain("override");
  });

  it("offers entries after lock and hide", async () => {
    const labels = await at("\tlock |");
    expect(labels).toContain("override");
    expect(labels).toContain("hide");
    expect(labels).not.toContain("lock");
    expect(labels).not.toContain("end");
  });

  it("leaves out the unset palette tier", async () => {
    const tiers = await at("\toverride loadout_palette |");
    expect(tiers).toContain("spartan_tier1");
    expect(tiers).not.toContain("none");
  });
});

describe("triggers", () => {
  it("only offers loops to for_each", async () => {
    expect((await inTrigger("action for_each |")).sort()).toEqual([
      "general",
      "object",
      "player",
      "random_player",
      "team",
    ]);
  });

  it("leaves out single-use triggers the script already has", async () => {
    const kinds = await labelsAt("trigger local\nend\ntrigger |\nend\n");
    expect(kinds).toContain("general");
    expect(kinds).toContain("pregame");
    expect(kinds).not.toContain("local");
    expect(await labelsAt("trigger lo|\nend\n")).toContain("local");
  });

  it("offers nothing after the kind", async () => {
    expect(await labelsAt("trigger player |\nend\n")).toEqual([]);
  });

  it("offers `not` before a condition and `or` after it", async () => {
    expect(await inTrigger("condition |")).toContain("not");
    expect(await inTrigger("condition not |")).not.toContain("not");
    expect(await inTrigger("condition timer_expired t |")).toEqual(["or"]);
    expect(await inTrigger("condition if n == 1 |")).toEqual(["or"]);
    expect(await inTrigger("condition timer_expired |")).not.toContain("or");
  });

  it("offers a temporary's initial value once, then nothing", async () => {
    const initial = await inTrigger("temporary object tob |");
    expect(initial.filter((label) => label === "none")).toHaveLength(1);
    expect(initial).not.toContain("tob");
    expect(await inTrigger("temporary object tob none |")).toEqual([]);
  });
});

describe("operands", () => {
  it("leaves out options that can't be read", async () => {
    const numbers = await inTrigger("action set n = |");
    expect(numbers).toContain("round_time_limit");
    expect(numbers).not.toContain("weapon_set");
    expect(numbers).not.toContain("tu1_magnum_is_automatic");
  });

  it("matches the right-hand side of set to its left", async () => {
    const numbers = await inTrigger("action set n = |");
    expect(numbers).toEqual(expect.arrayContaining(["n", "k_a", "t"]));
    expect(numbers).not.toContain("p");
    expect(await inTrigger("action set p.pn = |")).not.toContain("p");

    const players = await inTrigger("action set p = |");
    expect(players).toContain("none");
    expect(players).not.toContain("o");
    expect(players).not.toContain("n");
    expect(await inTrigger("action set p |")).toEqual(["set_to"]);
    expect(await inTrigger("action set n |")).toContain("add");
  });

  it("matches the right-hand side of if to its left", async () => {
    const objects = await inTrigger("condition if o == |");
    expect(objects).toEqual(expect.arrayContaining(["none", "o", "p"]));
    expect(objects).not.toContain("n");
    expect((await inTrigger("condition if tm |")).sort()).toEqual([
      "equal_to",
      "not_equal_to",
    ]);
  });

  it("offers constants, not variables, where only those compile", async () => {
    expect(await inTrigger("action hide_object o |")).toEqual([
      "true",
      "false",
      "k_a",
    ]);
    expect(await inTrigger("action hide_object o n|")).not.toContain("n");
    expect(
      await inTrigger("action player_set_objective_allegiance_icon p |")
    ).toEqual(["k_a"]);
    expect(
      (await inTrigger("action set_fireteam_respawn_filter o |")).sort()
    ).toEqual(["all", "none"]);
  });

  it("leaves the game's timers out where they are rejected", async () => {
    const timers = await inTrigger("action navpoint_set_timer o |");
    expect(timers).toContain("t");
    expect(timers).not.toContain("round_timer");
    expect(await inTrigger("action set_progress_bar o everyone |")).toEqual([
      "ot",
    ]);
  });

  it("offers a boundary shape's own dimensions", async () => {
    const sphere = await inTrigger("action set_boundary o sphere |");
    expect(sphere).toContain("radius");
    expect(sphere).not.toContain("width");
    expect(await inTrigger("action set_boundary o sphere 1 |")).toEqual([]);
    expect(
      await inTrigger("action set_boundary o cylinder radius 1 |")
    ).toEqual(["neg_height"]);
  });
});
