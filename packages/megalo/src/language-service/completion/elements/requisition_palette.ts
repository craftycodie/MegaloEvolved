import type { RequisitionPaletteElementNode } from "src/frontend/abstract-syntax-tree/elements/requisition_palette";
import {
  REQUISITION_ITEM_STATES,
  REQUISITION_PALETTE_BASELINES,
} from "src/frontend/intermediate-representation/game/megalogamengine/megalogamengine_requisitions";
import {
  ObjectListType,
  suggestKeywords,
  suggestObjectList,
  withContinueCompletion,
} from "src/language-service/completion/helpers";
import type {
  CompletionItem,
  ElementCompletionContext,
} from "src/language-service/completion/types";

export const completeRequisitionPalette = (
  ctx: ElementCompletionContext
): CompletionItem[] => {
  const element = ctx.element as RequisitionPaletteElementNode;
  const { start } = ctx.prefix.range;
  const lineStart = ctx.snapshot.lineStarts[start.line] ?? 0;
  const before = ctx.snapshot.source
    .slice(lineStart, lineStart + start.character)
    .trim();

  if (before === "") {
    const keys =
      element.baseline === undefined
        ? ["baseline", "item", "end"]
        : ["item", "end"];
    return suggestKeywords(ctx, keys, "property");
  }
  if (before === "baseline") {
    return suggestKeywords(ctx, REQUISITION_PALETTE_BASELINES, "enumMember");
  }
  if (before === "item") {
    const names = suggestObjectList(ctx, ObjectListType.Objects, {
      quoted: true,
    });
    // Inside quotes the closing `"` still has to be typed before the state.
    return ctx.prefix.quoted ? names : names.map(withContinueCompletion);
  }
  if (/^item\s+("[^"]*"|\w+)$/.test(before)) {
    return suggestKeywords(ctx, REQUISITION_ITEM_STATES, "enumMember");
  }
  return [];
};
