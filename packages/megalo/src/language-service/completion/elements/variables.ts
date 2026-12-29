import type { VariablesElementNode } from "src/frontend/abstract-syntax-tree/elements/variables";
import { multiplayerTeamDesignator } from "src/frontend/intermediate-representation/game/game_engine_default";
import { megaloVariableNetworkState } from "src/frontend/intermediate-representation/game/megalogamengine/megalogamengine_variable_metadata";
import {
  VARIABLE_SCOPE_NAMES,
  VARIABLE_TYPE_NAMES,
} from "src/frontend/language-configuration/omni/variables";
import { isSameLineAs } from "src/language-service/completion/elements/property";
import { wordsBefore } from "src/language-service/completion/elements/words";
import {
  ParameterType,
  suggestEnum,
  suggestKeywords,
  suggestTyped,
  withContinueCompletion,
  withEnterBlockBody,
} from "src/language-service/completion/helpers";
import type {
  CompletionItem,
  ElementCompletionContext,
} from "src/language-service/completion/types";

const isTypeName = (word: string | undefined): boolean =>
  (VARIABLE_TYPE_NAMES as readonly (string | undefined)[]).includes(word);

const suggestInitial = (
  ctx: ElementCompletionContext,
  type: string | undefined,
  name: string | undefined
): CompletionItem[] => {
  switch (type) {
    case "number":
    case "timer":
      // The variable itself is already in scope here.
      return suggestTyped(ctx, ParameterType.Integer).filter(
        (item) => item.label !== name
      );
    case "team":
      // Built-in designators only; the compiler rejects team variables.
      return suggestEnum(ctx, multiplayerTeamDesignator);
    case "player":
    case "object":
      // The gametype stores no initial value for these.
      return suggestKeywords(ctx, ["none"], "enumMember");
    default:
      return [];
  }
};

/**
 * `<network> <type> <name> <initial>`. Goes by the words on the line: while an
 * entry is incomplete, the parser borrows the missing parts from the next line.
 */
const suggestDeclaration = (
  ctx: ElementCompletionContext,
  words: readonly string[]
): CompletionItem[] => {
  // The network keyword may be missing (reported as an error elsewhere).
  const [network, type, name] = isTypeName(words[0])
    ? [undefined, ...words]
    : words;
  const slot = words.length + (isTypeName(words[0]) ? 1 : 0);
  if (slot === 1) {
    // Timers and teams must be `networked`.
    const types = VARIABLE_TYPE_NAMES.filter(
      (entry) =>
        network === "networked" || (entry !== "timer" && entry !== "team")
    );
    return suggestKeywords(ctx, types, "keyword").map(withContinueCompletion);
  }
  return slot === 3 ? suggestInitial(ctx, type, name) : [];
};

export const completeVariables = (
  ctx: ElementCompletionContext
): CompletionItem[] => {
  const element = ctx.element as VariablesElementNode;

  if (
    isSameLineAs(ctx.snapshot, ctx.offset, element.keywordLocation) &&
    ctx.offset >= element.keywordLocation.end.localOffset
  ) {
    // `variables <scope>`, and nothing after it.
    return wordsBefore(ctx).length === 1
      ? suggestKeywords(ctx, VARIABLE_SCOPE_NAMES, "keyword").map(
          withEnterBlockBody
        )
      : [];
  }

  const words = wordsBefore(ctx);
  if (words.length > 0) {
    return suggestDeclaration(ctx, words);
  }

  return [
    ...suggestKeywords(ctx, ["end"], "keyword"),
    ...suggestEnum(ctx, megaloVariableNetworkState).map(withContinueCompletion),
  ];
};
