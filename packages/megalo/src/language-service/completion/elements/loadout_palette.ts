import type { LoadoutPaletteElementNode } from "src/frontend/abstract-syntax-tree/elements/loadout_palette";
import {
  focusNamedPropertyAllowingEmptyValue,
  isPastCompletedPropertyValue,
  isSameLineAs,
  type NamedPropertyLike,
} from "src/language-service/completion/elements/property";
import { suggestEntryKeywords } from "src/language-service/completion/elements/words";
import {
  SymbolKind,
  suggestSymbolKind,
} from "src/language-service/completion/helpers";
import type {
  CompletionItem,
  ElementCompletionContext,
} from "src/language-service/completion/types";

const KEYS = ["item", "end"] as const;

const sameLineAfter = (
  ctx: ElementCompletionContext,
  property: NamedPropertyLike
): boolean => isSameLineAs(ctx.snapshot, ctx.offset, property.location);

export const completeLoadoutPalette = (
  ctx: ElementCompletionContext
): CompletionItem[] => {
  const element = ctx.element as LoadoutPaletteElementNode;

  const focus = focusNamedPropertyAllowingEmptyValue(
    element.items,
    ctx.offset,
    (property) => sameLineAfter(ctx, property)
  );
  if (focus?.kind === "value") {
    return suggestSymbolKind(ctx, SymbolKind.Loadout);
  }
  if (
    isPastCompletedPropertyValue(element.items, ctx.offset, (property) =>
      sameLineAfter(ctx, property)
    )
  ) {
    return [];
  }
  return suggestEntryKeywords(ctx, KEYS, "property");
};
