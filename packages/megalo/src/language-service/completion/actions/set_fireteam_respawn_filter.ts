import { fireteamFilterPreset } from "src/frontend/intermediate-representation/game/megalogamengine/megalogamengine_actions";
import {
  ParameterType,
  suggestEnum,
  suggestTyped,
} from "src/language-service/completion/helpers";
import type {
  ActionCompletionContext,
  CompletionItem,
} from "src/language-service/completion/types";

export const completeSetFireteamRespawnFilter = (
  ctx: ActionCompletionContext
): CompletionItem[] => {
  switch (ctx.slotIndex) {
    case 0:
      return suggestTyped(ctx, ParameterType.Object);
    case 1:
      // Or a literal 0-3; the compiler takes no constant or variable.
      return suggestEnum(ctx, fireteamFilterPreset);
    default:
      return [];
  }
};
