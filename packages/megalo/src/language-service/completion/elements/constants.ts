import {
  suggestEntryKeywords,
  wordsBefore,
} from "src/language-service/completion/elements/words";
import {
  suggestConstants,
  withContinueCompletion,
} from "src/language-service/completion/helpers";
import type {
  CompletionItem,
  ElementCompletionContext,
} from "src/language-service/completion/types";

/** `number <name> <value>` */
export const completeConstants = (
  ctx: ElementCompletionContext
): CompletionItem[] => {
  const words = wordsBefore(ctx);
  if (words[0] === "number") {
    // The constant itself is already in scope here.
    return words.length === 2
      ? suggestConstants(ctx).filter((entry) => entry.label !== words[1])
      : [];
  }
  return suggestEntryKeywords(ctx, ["number", "end"]).map((entry) =>
    entry.label === "end" ? entry : withContinueCompletion(entry)
  );
};
