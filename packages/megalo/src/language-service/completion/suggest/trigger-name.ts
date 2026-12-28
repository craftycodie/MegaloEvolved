import { SymbolKind } from "src/frontend/symbol-table";
import { enclosingBlocksAreClosed } from "src/language-service/completion/block-closed";
import {
  filterByPrefix,
  suggestKeywords,
  suggestSymbolKind,
  withBlockEndSnippet,
  withEnterBlockBody,
} from "src/language-service/completion/helpers";
import { isInsidePregameTrigger } from "src/language-service/completion/suggest/action-names";
import {
  isForEachKindAllowedInPregame,
  suggestableTriggerExecutionKinds,
} from "src/language-service/completion/suggest/trigger-kinds";
import type {
  CompletionItem,
  TriggerNameCompletionContext,
} from "src/language-service/completion/types";

/**
 * Trigger / for_each header: execution kinds + declared map_object filters.
 * Accepting a name opens the block body and inserts a matching `end`, unless
 * the block already has one.
 */
export const suggestTriggerName = (
  ctx: TriggerNameCompletionContext
): CompletionItem[] => {
  const wrapEnd = !enclosingBlocksAreClosed(ctx.snapshot, ctx.offset);
  const maybeWrap = (entry: CompletionItem): CompletionItem =>
    wrapEnd ? withBlockEndSnippet(entry) : withEnterBlockBody(entry);
  const pregameLoop =
    ctx.forEachTarget === true &&
    isInsidePregameTrigger(ctx.snapshot, ctx.offset);
  const kinds = suggestKeywords(
    ctx,
    suggestableTriggerExecutionKinds(ctx.snapshot.version).filter(
      (kind) => !pregameLoop || isForEachKindAllowedInPregame(kind)
    ),
    "enumMember"
  ).map(maybeWrap);
  // Object filters can't be iterated in pregame either.
  const filters = pregameLoop
    ? []
    : suggestSymbolKind(ctx, SymbolKind.ObjectFilter).map(maybeWrap);
  const seen = new Set(kinds.map((entry) => entry.label));
  const merged = [...kinds];
  for (const entry of filters) {
    if (seen.has(entry.label)) {
      continue;
    }
    seen.add(entry.label);
    merged.push(entry);
  }
  return filterByPrefix(merged, ctx.prefix.text);
};
