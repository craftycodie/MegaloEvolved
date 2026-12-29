import { describe, expect, it } from "vitest";
import {
  analyzeDocument,
  completionsAtPosition,
} from "../../src/language-service";
import { MEGALO_VERSIONS } from "../../src/version";

const version = MEGALO_VERSIONS["107-mcc"];

const PRELUDE = `variables global
\tnetworked number gn 0
\tnetworked object go none
\tnetworked player gp none
\tnetworked team gt none
\tnetworked timer gtm 0
end
constants
\tnumber k_rate 100
end
string_table english
\ts0 "x %n %s"
end
hud_widgets
\tw high_center
end
map_object flt
\tlabel "x"
end
`;

const labelsAfter = async (line: string, trigger = "general") => {
  const source = `${PRELUDE}trigger ${trigger}\n\t${line}\nend\n`;
  const snapshot = await analyzeDocument(source, { version });
  return completionsAtPosition(snapshot, {
    line: PRELUDE.split("\n").length,
    character: 1 + line.length,
  }).map((item) => item.label);
};

describe("condition operand completions", () => {
  it("offers the operand's type", async () => {
    const objects = await labelsAfter("condition equipment_is_active ");
    expect(objects).toContain("go");
    expect(objects).not.toContain("gn");
    expect(objects).not.toContain("gtm");

    const teams = await labelsAfter("condition team_is_active ");
    expect(teams).toContain("gt");
    expect(teams).not.toContain("go");

    expect(await labelsAfter("condition team_disposition gt ")).toEqual([
      "neutral",
      "friendly",
      "enemy",
    ]);
    expect(await labelsAfter("condition object_matches_filter go ")).toContain(
      "flt"
    );
  });

  it("offers only `or` past the last operand", async () => {
    for (const line of [
      "condition equipment_is_active current_player ",
      "condition equipment_is_active go ",
      "condition timer_expired gtm ",
      "condition player_died gp any ",
      "condition team_disposition gt neutral gt ",
      "condition game_is_forge ",
    ]) {
      expect(await labelsAfter(line, "player"), line).toEqual(["or"]);
    }
  });
});

describe("action operand completions", () => {
  it("offers nothing past the last operand", async () => {
    for (const line of [
      "action delete_object go ",
      "action hud_widget_set_meter w gtm ",
      "action hud_widget_set_meter w off ",
      "action set_progress_bar go no_one ",
      "action hud_post_message everyone none s0 gn gtm ",
    ]) {
      expect(await labelsAfter(line), line).toEqual([]);
    }
  });

  it("offers dynamic string replacements by placeholder", async () => {
    const numbers = await labelsAfter(
      "action hud_post_message everyone none s0 "
    );
    expect(numbers).toContain("gn");
    expect(numbers).not.toContain("gtm");

    const timers = await labelsAfter(
      "action hud_post_message everyone none s0 gn "
    );
    expect(timers).toContain("gtm");
    expect(timers).not.toContain("gn");

    expect(await labelsAfter("action hud_widget_set_text w s0 ")).toContain(
      "gn"
    );
    expect(await labelsAfter("action hud_widget_set_text w s0 gn ")).toContain(
      "gtm"
    );
  });

  it("offers the bool operand after a player visibility filter", async () => {
    const labels = await labelsAfter(
      "action navpoint_set_visible go player gp "
    );
    expect(labels).toContain("true");
    expect(labels).toContain("gn");
  });

  it("offers numbers as well as true and false", async () => {
    const labels = await labelsAfter("action object_set_invincibility go ");
    expect(labels.slice(0, 2)).toEqual(["true", "false"]);
    expect(labels).toContain("gn");
  });

  it("doesn't repeat create_object keywords", async () => {
    const labels = await labelsAfter(
      'action create_object "flag" at go never_garbage '
    );
    expect(labels).not.toContain("at");
    expect(labels).not.toContain("never_garbage");
    expect(labels).toContain("set");
  });

  it("offers constants for timer_set_rate", async () => {
    const labels = await labelsAfter("action timer_set_rate gtm ");
    expect(labels).toContain("k_rate");
    expect(labels).not.toContain("gn");
  });

  it("offers object types for create_tunnel", async () => {
    expect(await labelsAfter("action create_tunnel go go ")).toContain("flag");
  });
});

describe("unfinished multi-operand forms", () => {
  it("keeps typed operands and offers the next one", async () => {
    // set_boundary's keyword form used to take `<object> box` and drop the rest.
    const labels = await labelsAfter("action set_boundary go box gn gn gn ");
    expect(labels).toContain("gn");
    expect(
      await labelsAfter("action set_boundary go box gn gn gn gn ")
    ).toEqual([]);
  });
});
