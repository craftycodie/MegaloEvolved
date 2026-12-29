import { ElementKind } from "src/frontend/abstract-syntax-tree/elements";
import { SymbolKind } from "src/frontend/symbol-table";
import { enclosingBlocksAreClosed } from "src/language-service/completion/block-closed";
import { isSameLineAs } from "src/language-service/completion/elements/property";
import { wordsBefore } from "src/language-service/completion/elements/words";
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
  LOOP_KINDS,
  suggestableTriggerExecutionKinds,
} from "src/language-service/completion/suggest/trigger-kinds";
import type {
  CompletionItem,
  TriggerNameCompletionContext,
} from "src/language-service/completion/types";
import { isRootDocumentLocation } from "src/language-service/position";

/** Kinds of the script's triggers, except the one the cursor is in. */
const otherTriggerKinds = (ctx: TriggerNameCompletionContext): Set<string> => {
  const kinds = new Set<string>();
  for (const element of ctx.snapshot.ast.elements) {
    if (
      element.elementKind === ElementKind.TRIGGER &&
      !(
        isRootDocumentLocation(element.keywordLocation) &&
        isSameLineAs(ctx.snapshot, ctx.offset, element.keywordLocation)
      )
    ) {
      kinds.add(element.name.value.toLowerCase());
    }
  }
  return kinds;
};

/**
 * Trigger / for_each header: execution kinds + declared map_object filters.
 * Accepting a name opens the block body and inserts a matching `end`, unless
 * the block already has one.
 */
export const suggestTriggerName = (
  ctx: TriggerNameCompletionContext
): CompletionItem[] => {
  // `trigger <kind>` / `action for_each <kind>`: nothing follows the kind.
  const forEach = ctx.forEachTarget === true;
  if (wordsBefore(ctx).length > (forEach ? 2 : 1)) {
    return [];
  }
  const used = forEach ? new Set<string>() : otherTriggerKinds(ctx);
  const wrapEnd = !enclosingBlocksAreClosed(ctx.snapshot, ctx.offset);
  const maybeWrap = (entry: CompletionItem): CompletionItem =>
    wrapEnd ? withBlockEndSnippet(entry) : withEnterBlockBody(entry);
  const pregameLoop =
    forEach && isInsidePregameTrigger(ctx.snapshot, ctx.offset);
  const kinds = suggestKeywords(
    ctx,
    suggestableTriggerExecutionKinds(ctx.snapshot.version).filter(
      (kind) =>
        (!pregameLoop || isForEachKindAllowedInPregame(kind)) &&
        // The event kinds can't be looped over, and a gametype gets one each.
        (LOOP_KINDS.has(kind) || !(forEach || used.has(kind)))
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
