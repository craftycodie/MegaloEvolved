import { diagnosticMessages } from "src/diagnostics/messages";
import type { Located } from "src/frontend/intermediate-representation";
import type { ElementLowerContext } from "src/frontend/intermediate-representation/parameters/context";

/**
 * Report a user-defined option value (option value, ranged default/min/max)
 * outside the version's value range. MegaloEdit refuses values outside
 * [-500, 500]. Returns whether the value is in range.
 */
export const assertOptionValueInRange = (
  value: Located<number>,
  ctx: ElementLowerContext
): boolean => {
  const { min, max } =
    ctx.frontend.versionConfiguration.limits.gameOptions.optionValueRange;
  if (value.value < min || value.value > max) {
    ctx.diagnostics.addError(
      diagnosticMessages.optionValueOutOfRange(value.value, min, max),
      value.location
    );
    return false;
  }
  return true;
};
