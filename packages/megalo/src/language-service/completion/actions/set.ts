import { mathOperation } from "src/frontend/intermediate-representation/game/megalogamengine/megalogamengine_actions";
import { VariableType } from "src/frontend/symbol-table";
import {
  ParameterType,
  suggestEnum,
  suggestTyped,
} from "src/language-service/completion/helpers";
import {
  isNumericType,
  operandType,
} from "src/language-service/completion/operand-type";
import type {
  ActionCompletionContext,
  CompletionItem,
} from "src/language-service/completion/types";

const ANY_TYPE = [
  ParameterType.Integer,
  ParameterType.Timer,
  ParameterType.Team,
  ParameterType.Player,
  ParameterType.Object,
] as const;

/** Values that make sense for a destination of this type. */
const valueTypesFor = (
  type: VariableType | undefined
): readonly ParameterType[] => {
  switch (type) {
    case VariableType.Number:
    case VariableType.Timer:
      return [ParameterType.Integer, ParameterType.Timer];
    case VariableType.Team:
      return [ParameterType.Team];
    case VariableType.Player:
      return [ParameterType.Player];
    case VariableType.Object:
      return [ParameterType.Object];
    default:
      return ANY_TYPE;
  }
};

/** `set <variable> <math_operation> <variable>` */
export const completeSet = (ctx: ActionCompletionContext): CompletionItem[] => {
  const target = operandType(ctx.statement.parameters[0], ctx.snapshot);
  switch (ctx.slotIndex) {
    case 0:
      return suggestTyped(ctx, ANY_TYPE, { writable: true });
    case 1:
      return suggestEnum(ctx, mathOperation).filter(
        // Objects, players and teams can only be assigned.
        (entry) =>
          target === undefined ||
          isNumericType(target) ||
          entry.label === "set_to"
      );
    case 2:
      return suggestTyped(ctx, valueTypesFor(target));
    default:
      return [];
  }
};
