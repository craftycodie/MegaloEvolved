import {
  continuing,
  wordsBefore,
} from "src/language-service/completion/elements/words";
import {
  ParameterType,
  suggestKeywords,
  suggestTyped,
} from "src/language-service/completion/helpers";
import type {
  CompletionItem,
  ElementCompletionContext,
} from "src/language-service/completion/types";

const FORMAT_KINDS = ["number", "timer", "delta", "percentage"] as const;
const GROUPING_KINDS = ["none", "team"] as const;

/** `<name> <format> <label> <grouping> <sort>` */
export const completeGameStats = (
  ctx: ElementCompletionContext
): CompletionItem[] => {
  const words = wordsBefore(ctx);
  if (words[0] === "game_stats") {
    return [];
  }
  switch (words.length) {
    case 0:
      return suggestKeywords(ctx, ["end"], "keyword");
    case 1:
      return continuing(suggestKeywords(ctx, FORMAT_KINDS, "keyword"));
    case 2:
      return continuing(suggestTyped(ctx, ParameterType.String));
    case 3:
      return continuing(suggestKeywords(ctx, GROUPING_KINDS, "enumMember"));
    default:
      // The sort order only takes a literal integer.
      return [];
  }
};
