import type { SourceCodeLocation } from "src/diagnostics";
import { diagnosticMessages } from "src/diagnostics/messages";
import { SyntaxKind } from "src/frontend/abstract-syntax-tree";
import type { ASTParameterNode } from "src/frontend/abstract-syntax-tree/parameters";
import { parsePlayerFilterModifier } from "src/frontend/intermediate-representation/elements/triggers/helpers";
import { LowerError } from "src/frontend/intermediate-representation/error";
import {
  type Action,
  ActionType,
  PlayerFilterType,
} from "src/frontend/intermediate-representation/game/megalogamengine/megalogamengine_actions";
import {
  resolveCustomTimerReference,
  resolveObjectReference,
} from "src/frontend/intermediate-representation/parameters";
import {
  asParameterLoweringContext,
  type ElementLowerContext,
} from "src/frontend/intermediate-representation/parameters/context";
import {
  SymbolKind,
  VariableScope,
  VariableType,
} from "src/frontend/symbol-table";

const operandText = (node: ASTParameterNode | undefined): string => {
  switch (node?.kind) {
    case undefined:
      return "end";
    case SyntaxKind.REFERENCE:
      return node.identifier;
    case SyntaxKind.KEYWORD:
      return node.value;
    case SyntaxKind.MEMBER_REFERENCE:
      return node.root;
    default:
      return "";
  }
};

/**
 * The file only stores a timer slot, which the engine reads as a timer of the
 * progress bar's object. So, as in MegaloEdit, the timer is the bare name of
 * an object timer variable (`offense_timer`), not any timer reference.
 */
const timerIndexFromParameter = (
  node: ASTParameterNode | undefined,
  ctx: ElementLowerContext,
  location: SourceCodeLocation
): number => {
  const symbol =
    node?.kind === SyntaxKind.REFERENCE
      ? ctx.symbolTable.getSymbol(node.symbolId)
      : undefined;
  if (
    node === undefined ||
    symbol?.kind !== SymbolKind.Variable ||
    symbol.scope !== VariableScope.Object ||
    symbol.type !== VariableType.Timer
  ) {
    throw new LowerError(
      diagnosticMessages.expectedObjectTimerMember(operandText(node)),
      node?.location ?? location
    );
  }
  const timer = resolveCustomTimerReference(
    node,
    asParameterLoweringContext(ctx)
  );
  return timer.variableIndex;
};

export const lowerSetProgressBar = (
  parameters: ASTParameterNode[],
  ctx: ElementLowerContext,
  location: SourceCodeLocation
): Action => {
  if (parameters.length < 2) {
    throw new LowerError(
      diagnosticMessages.invalidParameterCount(2, parameters.length),
      location
    );
  }
  const object = resolveObjectReference(
    parameters[0]!,
    asParameterLoweringContext(ctx)
  );
  const { filter, nextIndex } = parsePlayerFilterModifier(
    parameters,
    1,
    ctx,
    location
  );
  const timerNode = parameters[nextIndex];
  // MegaloEdit: only `no_one` takes no timer; the byte stays 0.
  if (timerNode === undefined && filter.type === PlayerFilterType.no_one) {
    return {
      type: ActionType.set_progress_bar,
      parameters: {
        object,
        playerFilterModifier: filter,
        timerIndex: 0,
      },
    };
  }
  // MegaloEdit reads nothing after `no_one`, so a timer there is an error.
  if (filter.type === PlayerFilterType.no_one) {
    throw new LowerError(
      diagnosticMessages.noOneFilterTakesNoTimer(operandText(timerNode)),
      timerNode?.location ?? location
    );
  }
  if (nextIndex + 1 !== parameters.length) {
    throw new LowerError(
      diagnosticMessages.invalidParameterCount(
        nextIndex + 1,
        parameters.length
      ),
      location
    );
  }
  return {
    type: ActionType.set_progress_bar,
    parameters: {
      object,
      playerFilterModifier: filter,
      timerIndex: timerIndexFromParameter(timerNode, ctx, location),
    },
  };
};
