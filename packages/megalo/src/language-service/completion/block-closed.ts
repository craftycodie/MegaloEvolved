import { type Token, TokenKind } from "src/frontend/tokens";
import { TOP_LEVEL_KEYWORDS } from "src/language-service/completion/suggest/top-level";
import { isRootDocumentLocation } from "src/language-service/position";
import type { AnalysisSnapshot } from "src/language-service/snapshot";

const TOP_LEVEL = new Set<string>(TOP_LEVEL_KEYWORDS);

const isNestedOpener = (token: Token, previous: Token | undefined): boolean => {
  if (token.value !== "begin" && token.value !== "for_each") {
    return false;
  }
  return (
    previous === undefined ||
    previous.location.start.line !== token.location.start.line ||
    previous.value === "action"
  );
};

/**
 * Whether every block of the top-level element around `offset` already has its
 * `end`. Counts openers against `end`s from the element's keyword up to the next
 * top-level element, so existing statements in the body do not matter and the
 * `end` of a later element is never mistaken for this one's.
 */
export const enclosingBlocksAreClosed = (
  snapshot: AnalysisSnapshot,
  offset: number
): boolean => {
  let openers = 0;
  let ends = 0;
  let previous: Token | undefined;
  for (const token of snapshot.tokens) {
    if (
      token.kind === TokenKind.Comment ||
      !isRootDocumentLocation(token.location)
    ) {
      continue;
    }
    const startsLine =
      previous?.location.start.line !== token.location.start.line;
    if (token.kind === TokenKind.Identifier) {
      if (startsLine && TOP_LEVEL.has(token.value)) {
        if (token.location.start.localOffset >= offset) {
          break;
        }
        openers = 1;
        ends = 0;
      } else if (token.value === "end") {
        ends += 1;
      } else if (isNestedOpener(token, previous)) {
        openers += 1;
      }
    }
    previous = token;
  }
  return openers > 0 && ends >= openers;
};
