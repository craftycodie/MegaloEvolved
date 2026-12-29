import { TEMPORARY_STORAGE_NAMES } from "src/frontend/abstract-syntax-tree/elements/trigger/temporary";
import { SyntaxKind } from "src/frontend/abstract-syntax-tree/kinds";
import {
  ParameterType,
  suggestKeywords,
  suggestTyped,
  withContinueCompletion,
} from "src/language-service/completion/helpers";
import type {
  CompletionItem,
  TemporaryCompletionContext,
} from "src/language-service/completion/types";

const completeInitial = (ctx: TemporaryCompletionContext): CompletionItem[] => {
  switch (ctx.statement.storage.value) {
    case "number":
      return suggestTyped(ctx, ParameterType.Integer);
    case "object":
      return [
        ...suggestKeywords(ctx, ["none"], "keyword"),
        ...suggestTyped(ctx, ParameterType.Object),
      ];
    case "team":
      return [
        ...suggestKeywords(ctx, ["none"], "keyword"),
        ...suggestTyped(ctx, ParameterType.Team),
      ];
    case "player":
      return [
        ...suggestKeywords(ctx, ["none"], "keyword"),
        ...suggestTyped(ctx, ParameterType.Player),
      ];
    default:
      return [];
  }
};

/** All storage types — do not prefix-filter so replacing `player` still lists siblings. */
const completeStorage = (ctx: TemporaryCompletionContext): CompletionItem[] => {
  const prefix = ctx.prefix.text;
  return TEMPORARY_STORAGE_NAMES.map((name) =>
    withContinueCompletion({
      label: name,
      kind: "keyword",
      detail: "type",
      sortText: name,
      ...(prefix.length > 0 ? { filterText: prefix } : {}),
    })
  );
};

const uniqueLabels = (
  items: CompletionItem[],
  exclude: string
): CompletionItem[] => {
  const seen = new Set([exclude]);
  return items.filter((entry) => {
    const isNew = !seen.has(entry.label);
    seen.add(entry.label);
    return isNew;
  });
};

export const completeTemporary = (
  ctx: TemporaryCompletionContext
): CompletionItem[] => {
  switch (ctx.slotIndex) {
    case 0:
      return completeStorage(ctx);
    case 1:
      return [];
    case 2: {
      const { initial, name } = ctx.statement;
      const finished =
        initial.kind !== SyntaxKind.INVALID &&
        ctx.offset > initial.location.end.localOffset;
      // The variable itself is already in scope here.
      return finished ? [] : uniqueLabels(completeInitial(ctx), name.value);
    }
    default:
      return [];
  }
};
