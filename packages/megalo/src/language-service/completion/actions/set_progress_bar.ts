import { SyntaxKind } from "src/frontend/abstract-syntax-tree/kinds";
import { VariableScope, VariableType } from "src/frontend/symbol-table";
import {
  filterByPrefix,
  orNothing,
  SymbolKind,
} from "src/language-service/completion/helpers";
import type {
  ActionCompletionContext,
  CompletionItem,
} from "src/language-service/completion/types";

/**
 * `set_progress_bar <object> <filter> <timer>`: the timer is the bare name of
 * an object timer variable (a timer of `<object>`). Other slots come from the
 * action's signatures.
 */
export const completeSetProgressBar = (
  ctx: ActionCompletionContext
): CompletionItem[] => {
  const filter = ctx.statement.parameters[1];
  if (filter?.kind !== SyntaxKind.KEYWORD || filter.value === "no_one") {
    return [];
  }
  const timerSlot = filter.value === "player" ? 4 : 2;
  if (ctx.slotIndex !== timerSlot) {
    return [];
  }
  const items: CompletionItem[] = [];
  for (const entry of ctx.snapshot.ast.symbolTable.toArray()) {
    if (
      entry.kind === SymbolKind.Variable &&
      entry.scope === VariableScope.Object &&
      entry.type === VariableType.Timer
    ) {
      items.push({
        label: entry.name,
        kind: "variable",
        detail: "object timer",
      });
    }
  }
  return orNothing(filterByPrefix(items, ctx.prefix.text));
};
