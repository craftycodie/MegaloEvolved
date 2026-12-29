import { type Token, TokenKind } from "src/frontend/tokens";
import { isSameLineAs } from "src/language-service/completion/elements/property";
import {
  suggestKeywords,
  withContinueCompletion,
} from "src/language-service/completion/helpers";
import type {
  CompletionItem,
  CompletionKind,
} from "src/language-service/completion/types";
import { isRootDocumentLocation } from "src/language-service/position";
import type { AnalysisSnapshot } from "src/language-service/snapshot";

/*
 * Slots worked out from the words in the document rather than from the AST:
 * while an entry is incomplete, the parser borrows the missing parts from the
 * lines below it, so node locations can't be trusted.
 */

interface WordsContext {
  offset: number;
  snapshot: AnalysisSnapshot;
}

const isWord = (token: Token): boolean =>
  token.kind !== TokenKind.Comment && isRootDocumentLocation(token.location);

/** Words on the cursor's line, before the one being typed. */
export const wordsBefore = (ctx: WordsContext): string[] => {
  const words: string[] = [];
  for (const token of ctx.snapshot.tokens) {
    if (
      isWord(token) &&
      token.location.end.localOffset < ctx.offset &&
      isSameLineAs(ctx.snapshot, ctx.offset, token.location)
    ) {
      words.push(token.value);
    }
  }
  return words;
};

/** Tokens from `start` up to the one being typed, across lines. */
export const tokensSince = (ctx: WordsContext, start: number): Token[] =>
  ctx.snapshot.tokens.filter(
    (token) =>
      isWord(token) &&
      token.location.start.localOffset >= start &&
      token.location.end.localOffset < ctx.offset
  );

/** Keywords that open an entry, so they only fit at the start of a line. */
export const suggestEntryKeywords = (
  ctx: Parameters<typeof suggestKeywords>[0] & WordsContext,
  names: readonly string[],
  kind?: CompletionKind
): CompletionItem[] =>
  wordsBefore(ctx).length === 0 ? suggestKeywords(ctx, names, kind) : [];

const GRENADE_PRESETS = ["none", "default"] as const;
const GRENADE_TYPES = ["frag", "plasma", "each"] as const;

/** `none`, `default`, or a count followed by the grenade type. */
export const suggestGrenadeCount = (
  ctx: Parameters<typeof suggestKeywords>[0] & WordsContext
): CompletionItem[] => {
  // The property's own name comes first.
  const values = wordsBefore(ctx).slice(1);
  if (values.length === 0) {
    return suggestKeywords(ctx, GRENADE_PRESETS, "enumMember");
  }
  return values.length === 1 && /^\d+$/.test(values[0]!)
    ? suggestKeywords(ctx, GRENADE_TYPES, "enumMember")
    : [];
};

/** Accepting any of these continues to the next slot. */
export const continuing = (items: CompletionItem[]): CompletionItem[] =>
  items.map(withContinueCompletion);
