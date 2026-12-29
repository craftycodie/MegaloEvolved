import type { TeamsElementNode } from "src/frontend/abstract-syntax-tree/elements/teams";
import {
  designatorSwitchType,
  multiplayerTeamDesignator,
  playerModelChoice,
  teamOptionsModelOverrideType,
} from "src/frontend/intermediate-representation/game/game_engine_default";
import {
  focusNamedPropertyAllowingEmptyValue,
  isPastCompletedPropertyValue,
  isSameLineAs,
  type NamedPropertyLike,
} from "src/language-service/completion/elements/property";
import {
  suggestEntryKeywords,
  tokensSince,
} from "src/language-service/completion/elements/words";
import {
  ParameterType,
  suggestConstants,
  suggestEnum,
  suggestTyped,
  withBlockEndSnippet,
} from "src/language-service/completion/helpers";
import type {
  CompletionItem,
  ElementCompletionContext,
} from "src/language-service/completion/types";
import {
  supportedNames,
  TEAM_VERSIONS,
} from "src/language-service/completion/version-support";

const BLOCK_KEYS = ["model", "designator_switch_type", "team", "end"] as const;
const TEAM_KEYS = [
  "name",
  "designator",
  "model",
  "color",
  "fireteam_count",
] as const;

const sameLineAfter = (
  ctx: ElementCompletionContext,
  property: NamedPropertyLike
): boolean => isSameLineAs(ctx.snapshot, ctx.offset, property.location);

const without = (
  items: CompletionItem[],
  labels: readonly string[]
): CompletionItem[] => items.filter((entry) => !labels.includes(entry.label));

const completeBlockValue = (
  ctx: ElementCompletionContext,
  key: string
): CompletionItem[] => {
  switch (key) {
    case "model":
      // `none` is the default and `set_by_team` follows from the teams' own
      // `model`; the compiler accepts neither.
      return without(suggestEnum(ctx, teamOptionsModelOverrideType), [
        "none",
        "set_by_team",
      ]);
    case "designator_switch_type":
      return suggestEnum(ctx, designatorSwitchType);
    default:
      return [];
  }
};

const completeTeamValue = (
  ctx: ElementCompletionContext,
  key: string
): CompletionItem[] => {
  switch (key) {
    case "name":
      return suggestTyped(ctx, ParameterType.String);
    case "designator":
      return without(suggestEnum(ctx, multiplayerTeamDesignator), [
        "none",
        "neutral",
      ]);
    case "model":
      return suggestEnum(ctx, playerModelChoice);
    case "color":
    case "fireteam_count":
      return suggestConstants(ctx);
    default:
      return [];
  }
};

export const completeTeams = (
  ctx: ElementCompletionContext
): CompletionItem[] => {
  const element = ctx.element as TeamsElementNode;

  const team = element.teams
    .filter((candidate) => candidate.location.start.localOffset < ctx.offset)
    .at(-1);
  // Goes by the words: a missing value takes the team's `end` as its own.
  if (
    team !== undefined &&
    !tokensSince(ctx, team.location.start.localOffset).some(
      (token) => token.value === "end"
    )
  ) {
    const focus = focusNamedPropertyAllowingEmptyValue(
      team.properties,
      ctx.offset,
      (property) => sameLineAfter(ctx, property)
    );
    if (focus?.kind === "value") {
      return completeTeamValue(ctx, focus.key);
    }
    if (
      isPastCompletedPropertyValue(team.properties, ctx.offset, (property) =>
        sameLineAfter(ctx, property)
      )
    ) {
      return [];
    }
    return suggestEntryKeywords(
      ctx,
      supportedNames(TEAM_KEYS, TEAM_VERSIONS, ctx.snapshot.version),
      "property"
    );
  }

  const focus = focusNamedPropertyAllowingEmptyValue(
    element.properties,
    ctx.offset,
    (property) => sameLineAfter(ctx, property)
  );
  if (focus?.kind === "value") {
    return completeBlockValue(ctx, focus.key);
  }
  if (
    isPastCompletedPropertyValue(element.properties, ctx.offset, (property) =>
      sameLineAfter(ctx, property)
    )
  ) {
    return [];
  }
  return suggestEntryKeywords(ctx, BLOCK_KEYS, "property").map((entry) =>
    entry.label === "team" ? withBlockEndSnippet(entry) : entry
  );
};
