import { actionType } from "src/frontend/intermediate-representation/game/megalogamengine/megalogamengine_actions";
import { suggestEntryKeywords } from "src/language-service/completion/elements/words";
import {
  withBlockEndSnippet,
  withContinueCompletion,
} from "src/language-service/completion/helpers";
import type {
  CompletionItem,
  TriggerBodyCompletionContext,
} from "src/language-service/completion/types";
import { hoverDocumentationForId } from "src/language-service/hover";

export const TRIGGER_BODY_KEYWORDS = [
  "action",
  "condition",
  "temporary",
  "begin",
  "end",
] as const;

/** Keywords that introduce a same-line continuation (name / operands). */
const TRIGGER_BODY_CONTINUE = new Set(["action", "condition", "temporary"]);

export const suggestTriggerBody = (
  ctx: TriggerBodyCompletionContext
): CompletionItem[] =>
  suggestEntryKeywords(
    ctx,
    // `begin` is an action, which older versions lack.
    TRIGGER_BODY_KEYWORDS.filter(
      (name) =>
        name !== "begin" ||
        actionType.supportedMembers(ctx.snapshot.version).has(name)
    )
  ).map((entry) => {
    const documentation = hoverDocumentationForId("keyword", entry.label);
    const withDocs =
      documentation === undefined ? entry : { ...entry, documentation };
    if (withDocs.label === "begin") {
      return withBlockEndSnippet(withDocs);
    }
    if (TRIGGER_BODY_CONTINUE.has(withDocs.label)) {
      return withContinueCompletion(withDocs);
    }
    return withDocs;
  });
