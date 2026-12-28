import { getConfigurationForVersion } from "src/backend/version-configuration";
import { ElementKind } from "src/frontend/abstract-syntax-tree/elements";
import type { TriggerElementNode } from "src/frontend/abstract-syntax-tree/elements/trigger";
import { actionType } from "src/frontend/intermediate-representation/game/megalogamengine/megalogamengine_actions";
import {
  filterByFuzzy,
  snippetTabstop,
  withBlockEndSnippet,
  withContinueCompletion,
} from "src/language-service/completion/helpers";
import type {
  ActionNameCompletionContext,
  CompletionItem,
} from "src/language-service/completion/types";
import { hoverDocumentationForId } from "src/language-service/hover";
import type { AnalysisSnapshot } from "src/language-service/snapshot";
import { MEGALO_VERSIONS } from "src/version";

/** Actions with no operands — do not append a trailing space. */
const ACTIONS_WITHOUT_OPERANDS = new Set(["end_round", "break_into_debugger"]);

/** Kind of the trigger containing `offset` (including nested begin / for_each). */
const enclosingTriggerKind = (
  snapshot: AnalysisSnapshot,
  offset: number
): string | undefined => {
  for (const element of snapshot.ast.elements) {
    if (element.elementKind !== ElementKind.TRIGGER) {
      continue;
    }
    const trigger = element as TriggerElementNode;
    const { start, end } = trigger.location;
    if (offset < start.localOffset || offset > end.localOffset) {
      continue;
    }
    return trigger.name.value.toLowerCase();
  }
  return;
};

/** True when `offset` is inside a `trigger pregame` (including nested begin / for_each). */
export const isInsidePregameTrigger = (
  snapshot: AnalysisSnapshot,
  offset: number
): boolean => enclosingTriggerKind(snapshot, offset) === "pregame";

export const suggestActionNames = (
  ctx: ActionNameCompletionContext
): CompletionItem[] => {
  const supported = actionType.supportedMembers(ctx.snapshot.version);
  let names = actionType.names.filter(
    (name) => !actionType.isDeprecated(name) && supported.has(name)
  );
  const triggerKind = enclosingTriggerKind(ctx.snapshot, ctx.offset);
  const configuration = getConfigurationForVersion(ctx.snapshot.version);
  if (triggerKind === "pregame") {
    const allowed = new Set<string>(configuration.pregameActions);
    names = names.filter((name) => allowed.has(name));
  } else if (triggerKind === "local") {
    // Same rule as assertLocalTriggerActions: the list comes from 107-mcc, so
    // actions 107-mcc does not have are not filtered.
    const allowed = new Set<string>(configuration.localTriggerActions);
    const checked = actionType.supportedMembers(MEGALO_VERSIONS["107-mcc"]);
    names = names.filter(
      (name) => allowed.has(name) || !checked.has(name as never)
    );
  }

  return filterByFuzzy(
    names.map((label) => {
      const documentation = hoverDocumentationForId("action", label);
      const entry: CompletionItem = {
        label,
        kind: "function",
        sortText: label,
        detail: "action",
        ...(documentation === undefined ? {} : { documentation }),
      };
      if (label === "begin") {
        return withBlockEndSnippet(entry);
      }
      if (label === "for_each") {
        return withBlockEndSnippet(entry, snippetTabstop(1));
      }
      if (ACTIONS_WITHOUT_OPERANDS.has(label)) {
        return entry;
      }
      return withContinueCompletion(entry);
    }),
    ctx.prefix.text
  );
};
