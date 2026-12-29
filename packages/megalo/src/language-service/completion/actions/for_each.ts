import { SymbolKind } from "src/frontend/symbol-table";
import {
  suggestKeywords,
  suggestSymbolKind,
  withBlockEndSnippet,
} from "src/language-service/completion/helpers";
import { isInsidePregameTrigger } from "src/language-service/completion/suggest/action-names";
import {
  isForEachKindAllowedInPregame,
  LOOP_KINDS,
  suggestableTriggerExecutionKinds,
} from "src/language-service/completion/suggest/trigger-kinds";
import type {
  ActionCompletionContext,
  CompletionItem,
} from "src/language-service/completion/types";

/** `for_each` as an action name fallback — prefer statement-node trigger-name path. */
export const completeForEach = (
  ctx: ActionCompletionContext
): CompletionItem[] => {
  if (ctx.slotIndex !== 0) {
    return [];
  }
  const inPregame = isInsidePregameTrigger(ctx.snapshot, ctx.offset);
  const kinds = suggestableTriggerExecutionKinds(ctx.snapshot.version).filter(
    (kind) =>
      LOOP_KINDS.has(kind) &&
      (!inPregame || isForEachKindAllowedInPregame(kind))
  );
  return [
    ...suggestKeywords(ctx, kinds, "enumMember"),
    // Object filters can't be iterated in pregame either.
    ...(inPregame ? [] : suggestSymbolKind(ctx, SymbolKind.ObjectFilter)),
  ].map((entry) => withBlockEndSnippet(entry));
};
