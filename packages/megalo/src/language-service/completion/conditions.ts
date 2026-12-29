import { completeConditionDefault } from "src/language-service/completion/conditions/default";
import { completeIf } from "src/language-service/completion/conditions/if";
import { completeObjectIsType } from "src/language-service/completion/conditions/object_is_type";
import { completePlayerDied } from "src/language-service/completion/conditions/player_died";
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

/** Dispatch operand completion for a condition statement. */
export const completeConditionOperands = (
  ctx: ConditionCompletionContext
): CompletionItem[] => {
  const name = ctx.statement.name.value;
  const completer = CONDITION_COMPLETERS[name];
  const signatures = conditionSignatures(ctx.snapshot, name);
  const continued = (items: CompletionItem[]): CompletionItem[] =>
    signatures === undefined
      ? items
      : continueBySignatures(ctx, items, signatures, ctx.statement.operands);
  if (completer !== undefined) {
    return continued(completer(ctx));
  }
  const plan =
    signatures === undefined
      ? undefined
      : planSlot(
          signatures,
          ctx.statement.operands,
          ctx.slotIndex,
          ctx.snapshot,
          ctx.offset
        );
  if (plan === undefined) {
    return completeConditionDefault(ctx);
  }
  return continued(suggestPlan(ctx, plan));
};
