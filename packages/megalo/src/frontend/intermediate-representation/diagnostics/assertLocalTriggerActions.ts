import type { SourceCodeLocation } from "src/diagnostics";
import { diagnosticMessages } from "src/diagnostics/messages";
import { LowerError } from "src/frontend/intermediate-representation/error";
import { actionType } from "src/frontend/intermediate-representation/game/megalogamengine/megalogamengine_actions";
import type { ElementLowerContext } from "src/frontend/intermediate-representation/parameters/context";
import { MEGALO_VERSIONS } from "src/version";

export const assertLocalTriggerActions = (
  actionName: string,
  location: SourceCodeLocation,
  ctx: ElementLowerContext
): void => {
  if (!ctx.inLocalTrigger) {
    return;
  }
  const action = actionType.parse(actionName);
  // Unknown and unsupported actions are reported when the action is lowered.
  // The lists come from 107-mcc, so actions it does not have are not checked.
  if (
    action === undefined ||
    !actionType.supportedMembers(ctx.frontend.megaloVersion).has(action) ||
    !actionType.supportedMembers(MEGALO_VERSIONS["107-mcc"]).has(action)
  ) {
    return;
  }
  if (ctx.frontend.versionConfiguration.localTriggerActions.includes(action)) {
    return;
  }
  throw new LowerError(
    diagnosticMessages.actionNotAllowedInLocalTrigger(),
    location
  );
};
