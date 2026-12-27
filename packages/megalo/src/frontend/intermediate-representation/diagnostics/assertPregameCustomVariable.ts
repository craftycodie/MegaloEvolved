import type { SourceCodeLocation } from "src/diagnostics";
import { diagnosticMessages } from "src/diagnostics/messages";
import { LowerError } from "src/frontend/intermediate-representation/error";
import {
  type CustomVariableReference,
  CustomVariableType,
} from "src/frontend/intermediate-representation/game/megalogamengine/megalogamengine_references";
import type { ElementLowerContext } from "src/frontend/intermediate-representation/parameters/context";

/**
 * Number references a pregame trigger may read or write: constants, script
 * options, the pregame `symmetric_gametype`, and built-in game option values
 * (`score_to_win_round` … `yellow_powerup_duration`). Matches MegaloEdit's
 * c_custom_variable_reference::parse_internal.
 */
export const isCustomVariableAllowedInPregame = (
  type: CustomVariableType
): boolean =>
  type === CustomVariableType.Constant ||
  type === CustomVariableType.Option ||
  type === CustomVariableType.SymmetricGametypePregame ||
  (type >= CustomVariableType.ScoreToWinRound &&
    type <= CustomVariableType.YellowPowerupDuration);

export const assertPregameCustomVariable = (
  ref: CustomVariableReference,
  location: SourceCodeLocation,
  ctx: ElementLowerContext
): void => {
  if (ctx.inPregameTrigger && !isCustomVariableAllowedInPregame(ref.type)) {
    throw new LowerError(
      diagnosticMessages.variableNotAllowedInPregame(),
      location
    );
  }
};
