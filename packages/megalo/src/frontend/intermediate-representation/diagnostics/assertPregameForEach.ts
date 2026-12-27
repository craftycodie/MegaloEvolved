import type { SourceCodeLocation } from "src/diagnostics";
import { diagnosticMessages } from "src/diagnostics/messages";
import type { TriggerHeaderInfo } from "src/frontend/intermediate-representation/elements/triggers/header";
import { LowerError } from "src/frontend/intermediate-representation/error";
import { TriggerExecutionMode } from "src/frontend/intermediate-representation/game/megalogamengine/megalogamengine_trigger";
import type { ElementLowerContext } from "src/frontend/intermediate-representation/parameters/context";

/**
 * MegaloEdit only allows `for_each general` inside a pregame trigger
 * (read_trigger_execution_mode_and_type).
 */
export const assertPregameForEach = (
  header: TriggerHeaderInfo,
  name: string,
  location: SourceCodeLocation,
  ctx: ElementLowerContext
): void => {
  if (
    !ctx.inPregameTrigger ||
    header.executionMode === TriggerExecutionMode.General
  ) {
    return;
  }
  throw new LowerError(
    header.executionMode === TriggerExecutionMode.ObjectWithLabel
      ? diagnosticMessages.cannotIterateObjectFilterInPregame(name)
      : diagnosticMessages.cannotIterateInPregame(name.toLowerCase()),
    location
  );
};
