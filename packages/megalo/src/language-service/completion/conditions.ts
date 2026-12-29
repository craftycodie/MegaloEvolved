import { completeConditionDefault } from "src/language-service/completion/conditions/default";
import { completeIf } from "src/language-service/completion/conditions/if";
import { completeObjectIsType } from "src/language-service/completion/conditions/object_is_type";
import { completePlayerDied } from "src/language-service/completion/conditions/player_died";
import { suggestKeywords } from "src/language-service/completion/helpers";
import {
  conditionSignatures,
  continueBySignatures,
  planSlot,
  suggestPlan,
} from "src/language-service/completion/signatures";
import type {
  CompletionItem,
  ConditionCompleter,
  ConditionCompletionContext,
} from "src/language-service/completion/types";

export type { ConditionCompleter };

const CONDITION_COMPLETERS: Record<string, ConditionCompleter> = {
  if: completeIf,
  object_is_type: completeObjectIsType,
  player_died: completePlayerDied,
};

/** `if` takes `<left> <comparison> <right>`, outside the signatures. */
const IF_OPERANDS = 3;

/** Dispatch operand completion for a condition statement. */
export const completeConditionOperands = (
  ctx: ConditionCompletionContext
): CompletionItem[] => {
  const { name, operands, orLocation } = ctx.statement;
  const completer = CONDITION_COMPLETERS[name.value];
  const signatures = conditionSignatures(ctx.snapshot, name.value);
  const plan =
    signatures === undefined
      ? undefined
      : planSlot(signatures, operands, ctx.slotIndex, ctx.snapshot, ctx.offset);
  const isComplete =
    plan === undefined
      ? name.value === "if" && ctx.slotIndex >= IF_OPERANDS
      : plan.kind === "end";
  if (isComplete) {
    // Only `or` can follow, joining this condition to the next one.
    return orLocation === undefined || ctx.offset <= orLocation.end.localOffset
      ? suggestKeywords(ctx, ["or"])
      : [];
  }
  const continued = (items: CompletionItem[]): CompletionItem[] =>
    signatures === undefined
      ? items
      : continueBySignatures(ctx, items, signatures, operands);
  if (completer !== undefined) {
    return continued(completer(ctx));
  }
  return plan === undefined
    ? completeConditionDefault(ctx)
    : continued(suggestPlan(ctx, plan));
};
