import { describe, expect, it } from "vitest";
import { MultiplayerTeamDesignator } from "../../../../src/frontend/intermediate-representation/game/game_engine_default";
import { ExplicitObject } from "../../../../src/frontend/intermediate-representation/game/megalogamengine/megalogamengine_explicit_object";
import { ExplicitPlayer } from "../../../../src/frontend/intermediate-representation/game/megalogamengine/megalogamengine_explicit_player";
import { ExplicitTeam } from "../../../../src/frontend/intermediate-representation/game/megalogamengine/megalogamengine_explicit_team";
import {
  parseExplicitObject,
  parseExplicitPlayer,
  parseExplicitTeam,
  TEAM_DESIGNATOR_INDICES,
  tryParseExplicitObject,
  tryParseExplicitPlayer,
} from "../../../../src/frontend/intermediate-representation/parameters/explicit";

describe("explicit name parsers", () => {
  it("parses explicit players", () => {
    expect(parseExplicitPlayer("current_player")).toBe(ExplicitPlayer.Current);
    expect(parseExplicitPlayer("none")).toBe(ExplicitPlayer.None);
    expect(parseExplicitPlayer("local_player")).toBe(ExplicitPlayer.Hud);
    expect(parseExplicitPlayer("target_player")).toBe(ExplicitPlayer.HudTarget);
    expect(parseExplicitPlayer("object_death_killing_player")).toBe(
      ExplicitPlayer.Killer
    );
    expect(tryParseExplicitPlayer("killer")).toBeUndefined();
    expect(tryParseExplicitPlayer("hud_player")).toBeUndefined();
    // Generated slot names are not accepted.
    expect(tryParseExplicitPlayer("temporary_player_1")).toBeUndefined();
    expect(tryParseExplicitPlayer("temporary_1")).toBeUndefined();
  });

  it("parses explicit objects", () => {
    expect(parseExplicitObject("none")).toBe(ExplicitObject.None);
    expect(parseExplicitObject("current_object")).toBe(ExplicitObject.Current);
    expect(parseExplicitObject("target_object")).toBe(ExplicitObject.HudTarget);
    expect(parseExplicitObject("object_death_dead_object")).toBe(
      ExplicitObject.Killed
    );
    expect(parseExplicitObject("object_death_killing_object")).toBe(
      ExplicitObject.Killer
    );
    expect(tryParseExplicitObject("killed_object")).toBeUndefined();
    expect(tryParseExplicitObject("killer_object")).toBeUndefined();
    expect(tryParseExplicitObject("temporary_object_2")).toBeUndefined();
  });

  it("parses explicit teams and designators", () => {
    expect(parseExplicitTeam("current_team")).toBe(ExplicitTeam.CurrentTeam);
    expect(parseExplicitTeam("local_team")).toBe(ExplicitTeam.LocalTeam);
    expect(parseExplicitTeam("target_team")).toBe(ExplicitTeam.TargetTeam);
    expect(parseExplicitTeam("neutral")).toBe(ExplicitTeam.neutral);
    expect(parseExplicitTeam("defenders")).toBe(ExplicitTeam.Team0);
    expect(parseExplicitTeam("attackers")).toBe(ExplicitTeam.Team1);
    expect(parseExplicitTeam("third_party")).toBe(ExplicitTeam.Team2);
    expect(TEAM_DESIGNATOR_INDICES.third_party).toBe(
      MultiplayerTeamDesignator.third_party
    );
  });
});
