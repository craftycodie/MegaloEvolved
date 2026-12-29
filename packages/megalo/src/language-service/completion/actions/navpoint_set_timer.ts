import {
  ParameterType,
  suggestKeywords,
  suggestTyped,
} from "src/language-service/completion/helpers";
import type {
  ActionCompletionContext,
  CompletionItem,
} from "src/language-service/completion/types";

const BUILT_IN_TIMERS = new Set([
  "round_timer",
  "sudden_death_timer",
  "grace_period_timer",
]);

/** `navpoint_set_timer <object> none|timer` */
export const completeNavpointSetTimer = (
  ctx: ActionCompletionContext
): CompletionItem[] => {
  switch (ctx.slotIndex) {
    case 0:
      return suggestTyped(ctx, ParameterType.Object);
    case 1:
      return [
        ...suggestKeywords(ctx, ["none"], "enumMember"),
        // The game's own timers have no index for a navpoint to use.
        ...suggestTyped(ctx, ParameterType.Timer).filter(
          (entry) => !BUILT_IN_TIMERS.has(entry.label)
        ),
      ];
    default:
      return [];
  }
};
