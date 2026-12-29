import { SyntaxKind } from "src/frontend/abstract-syntax-tree/kinds";
import { wordsBefore } from "src/language-service/completion/elements/words";
import {
  NOTHING,
  ParameterType,
  suggestKeywords,
  suggestTyped,
} from "src/language-service/completion/helpers";
import type {
  ActionCompletionContext,
  CompletionItem,
} from "src/language-service/completion/types";

/** Each shape's dimensions, in the order the unnamed form takes them. */
const DIMENSIONS: Record<string, readonly string[]> = {
  none: [],
  sphere: ["radius"],
  cylinder: ["radius", "neg_height", "pos_height"],
  box: ["width", "length", "neg_height", "pos_height"],
};

/**
 * `set_boundary <object> <shape> <dimensions>`: either plain numbers, or each
 * one after its name (`box width 2 length 3 ...`).
 */
export const completeSetBoundary = (
  ctx: ActionCompletionContext
): CompletionItem[] => {
  const { parameters } = ctx.statement;
  const shape = parameters[1];
  if (ctx.slotIndex < 2 || shape?.kind !== SyntaxKind.KEYWORD) {
    return [];
  }
  const dimensions = DIMENSIONS[shape.value] ?? [];
  const words = wordsBefore(ctx);
  const used = words.slice(words.lastIndexOf(shape.value) + 1);
  if (used.length === 0) {
    return [
      ...suggestKeywords(ctx, dimensions, "enumMember"),
      ...suggestTyped(ctx, ParameterType.Integer),
    ];
  }
  if (!dimensions.includes(used[0]!)) {
    return ctx.slotIndex - 2 < dimensions.length
      ? suggestTyped(ctx, ParameterType.Integer)
      : NOTHING;
  }
  if (dimensions.includes(used.at(-1)!)) {
    return suggestTyped(ctx, ParameterType.Integer);
  }
  const given = used.filter((word) => dimensions.includes(word)).length;
  const next = dimensions[given];
  return next === undefined
    ? NOTHING
    : suggestKeywords(ctx, [next], "enumMember");
};
