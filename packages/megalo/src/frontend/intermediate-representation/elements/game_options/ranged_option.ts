import { diagnosticMessages } from "src/diagnostics/messages";
import type {
  UserDefinedOptionNode,
  UserDefinedOptionValueNode,
} from "src/frontend/abstract-syntax-tree/elements/game_options";
import { dxAssertionScope } from "src/frontend/intermediate-representation/diagnostics";
import { assertNotErrorNode } from "src/frontend/intermediate-representation/diagnostics/assertNotErrorNode";
import { assertOptionValueInRange } from "src/frontend/intermediate-representation/diagnostics/assertOptionValueInRange";
import { LowerError } from "src/frontend/intermediate-representation/error";
import type {
  RangedUserDefinedOption,
  UserDefinedOptionValue,
} from "src/frontend/intermediate-representation/game/megalogamengine/megalogamengine_user_defined_options";
import { lowerConstantNumber } from "src/frontend/intermediate-representation/parameters/constantNumber";
import type { ElementLowerContext } from "src/frontend/intermediate-representation/parameters/context";
import { resolveScriptStringTableReference } from "src/frontend/intermediate-representation/parameters/resolveScriptStringTableReference";

const lowerRangedOptionValue = (
  valueNode: UserDefinedOptionValueNode,
  ctx: ElementLowerContext
): UserDefinedOptionValue => {
  const value = lowerConstantNumber(valueNode.value, ctx);
  assertOptionValueInRange(value, ctx);
  const optionValue: UserDefinedOptionValue = {
    value: value.value,
  };
  ctx.ir.locations.record(optionValue, "value", value.location);
  return optionValue;
};

export const lowerRangedOption = (
  entry: UserDefinedOptionNode,
  ctx: ElementLowerContext
) => {
  dxAssertionScope(ctx.diagnostics, () => {
    assertNotErrorNode(entry.name);
    const name = resolveScriptStringTableReference(
      entry.displayName,
      ctx.ir,
      ctx
    );
    const description = resolveScriptStringTableReference(
      entry.description,
      ctx.ir,
      ctx
    );

    if (entry.values.length < 2) {
      throw new LowerError(
        diagnosticMessages.expectedParameterType(
          "ranged min/max",
          String(entry.values.length)
        ),
        entry.location
      );
    }

    const minValue = lowerRangedOptionValue(entry.values[0]!, ctx);
    const maxValue = lowerRangedOptionValue(entry.values[1]!, ctx);
    const defaultNumeric = lowerConstantNumber(entry.defaultValue, ctx);
    const defaultValue: UserDefinedOptionValue = {
      value: defaultNumeric.value,
    };
    ctx.ir.locations.record(defaultValue, "value", defaultNumeric.location);

    const defaultInValueRange = assertOptionValueInRange(defaultNumeric, ctx);

    if (minValue.value > maxValue.value) {
      ctx.diagnostics.addError(
        diagnosticMessages.rangedOptionMinGreaterThanMax(
          minValue.value,
          maxValue.value
        ),
        entry.values[0]!.value.location
      );
    } else if (
      defaultInValueRange &&
      (defaultNumeric.value < minValue.value ||
        defaultNumeric.value > maxValue.value)
    ) {
      ctx.diagnostics.addError(
        diagnosticMessages.optionDefaultOutOfRange(
          defaultNumeric.value,
          minValue.value,
          maxValue.value
        ),
        defaultNumeric.location
      );
    }

    const option: RangedUserDefinedOption = {
      name,
      description,
      locked: entry.modifiers.lock ? true : undefined,
      hidden: entry.modifiers.hide ? true : undefined,
      defaultValue,
      minValue,
      maxValue,
      currentValue: defaultNumeric.value,
    };
    ctx.ir.locations.record(option, "name", entry.displayName.location);
    ctx.ir.locations.record(option, "description", entry.description.location);
    if (entry.modifiers.lock) {
      ctx.ir.locations.record(option, "locked", entry.location);
    }
    if (entry.modifiers.hide) {
      ctx.ir.locations.record(option, "hidden", entry.location);
    }
    ctx.ir.locations.record(
      option,
      "currentValue",
      entry.defaultValue.location
    );
    const { userDefinedOptions: maxOptions } =
      ctx.frontend.versionConfiguration.limits;
    if (ctx.ir.gameVariant.userDefinedOptions.length >= maxOptions) {
      throw new LowerError("Too many user defined options!", entry.location);
    }
    ctx.ir.gameVariant.userDefinedOptions.push(option);
  });
};
