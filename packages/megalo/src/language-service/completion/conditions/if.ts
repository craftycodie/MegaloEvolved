import { COMPARISON_OPERATOR_NAMES } from "src/frontend/abstract-syntax-tree/elements/trigger/operand";
import type { ASTParameterNode } from "src/frontend/abstract-syntax-tree/parameters";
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
import { continueToNextOperand } from "src/language-service/completion/signatures";
import type {
  CompletionItem,
  ConditionCompletionContext,
} from "src/language-service/completion/types";

const NUMERIC_TYPES = [ParameterType.Integer, ParameterType.Timer] as const;
const REFERENCE_TYPES = [ParameterType.Player, ParameterType.Object] as const;

/** The only comparisons for objects, players and teams. */
const EQUALITY = new Set(["equal_to", "not_equal_to"]);

const suggestOperands = (ctx: ConditionCompletionContext): CompletionItem[] => {
  const left = operandType(
    ctx.statement.operands[0] as ASTParameterNode | undefined,
    ctx.snapshot
  );
  switch (ctx.slotIndex) {
    case 0:
      return suggestTyped(ctx, [
        ...NUMERIC_TYPES,
        ...REFERENCE_TYPES,
        ParameterType.Team,
      ]);
    case 1:
      return suggestEnum(ctx, COMPARISON_OPERATOR_NAMES).filter(
        (entry) =>
          left === undefined || isNumericType(left) || EQUALITY.has(entry.label)
      );
    case 2:
      if (isNumericType(left)) {
        return suggestTyped(ctx, NUMERIC_TYPES);
      }
      if (left === VariableType.Team) {
        return suggestTyped(ctx, ParameterType.Team);
      }
      // A player compares with an object through its biped.
      return suggestTyped(
        ctx,
        left === undefined
          ? [...NUMERIC_TYPES, ...REFERENCE_TYPES, ParameterType.Team]
          : REFERENCE_TYPES
      );
    default:
      return [];
  }
};

/** `if <operand> <comparison> <operand>` */
export const completeIf = (ctx: ConditionCompletionContext): CompletionItem[] =>
  continueToNextOperand(ctx, suggestOperands(ctx), () => ctx.slotIndex < 2);
