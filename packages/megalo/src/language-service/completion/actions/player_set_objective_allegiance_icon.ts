import {
  orNothing,
  ParameterType,
  suggestConstants,
  suggestTyped,
} from "src/language-service/completion/helpers";
import type {
  ActionCompletionContext,
  CompletionItem,
} from "src/language-service/completion/types";

export const completePlayerSetObjectiveAllegianceIcon = (
  ctx: ActionCompletionContext
): CompletionItem[] => {
  switch (ctx.slotIndex) {
    case 0:
      return suggestTyped(ctx, ParameterType.Player);
    case 1:
      return orNothing(suggestConstants(ctx));
    default:
      return [];
  }
};
