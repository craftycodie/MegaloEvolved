import { diagnosticMessages } from "src/diagnostics/messages";
import type { ASTParameterNode } from "src/frontend/abstract-syntax-tree/parameters";
import { LowerError } from "src/frontend/intermediate-representation/error";
import { ExplicitPlayer } from "src/frontend/intermediate-representation/game/megalogamengine/megalogamengine_explicit_player";
import {
  type PlayerReference,
  PlayerReferenceType,
} from "src/frontend/intermediate-representation/game/megalogamengine/megalogamengine_references";
import type { ParameterLoweringContext } from "src/frontend/intermediate-representation/parameters/context";
import { enumSlotValue } from "src/frontend/intermediate-representation/parameters/explicit";
import {
  resolveExplicitObjectForBase,
  resolveExplicitPlayerForBase,
  resolveExplicitTeamForBase,
} from "src/frontend/intermediate-representation/parameters/references/explicitResolve";
import {
  isExplicitPlayerName,
  isObjectReferenceBase,
  isPlayerReferenceBase,
  isTeamReferenceBase,
  resolveScopedVariableMemberIndex,
  splitParameterMember,
} from "src/frontend/intermediate-representation/parameters/references/helpers";
import { requireResolvedVariableSlot } from "src/frontend/intermediate-representation/preprocessing/symbols";
import {
  isBuiltInVariable,
  VariableScope,
  VariableType,
} from "src/frontend/symbol-table";

const encodeGlobalPlayerReference = (index: number): PlayerReference => ({
  type: PlayerReferenceType.GlobalPlayer,
  player: enumSlotValue(ExplicitPlayer, "Global", index),
});

export const resolvePlayerReference = (
  node: ASTParameterNode,
  ctx: ParameterLoweringContext
): PlayerReference => {
  const { base, member, baseSymbol, location, memberLocation } =
    splitParameterMember(node, ctx.symbolTable);
  const slot =
    baseSymbol?.type === VariableType.Player ? baseSymbol : undefined;

  if (
    slot?.type === VariableType.Player &&
    !member &&
    !isBuiltInVariable(slot)
  ) {
    const resolved = requireResolvedVariableSlot(ctx.variableSlots, slot.id);
    if (resolved.scope === VariableScope.Global) {
      return encodeGlobalPlayerReference(resolved.index);
    }
    if (resolved.scope === VariableScope.Temporary) {
      return {
        type: PlayerReferenceType.GlobalPlayer,
        player: enumSlotValue(ExplicitPlayer, "Temporary", resolved.index),
      };
    }
    return {
      type: PlayerReferenceType.PlayerPlayer,
      player: ExplicitPlayer.Current,
      variableIndex: resolved.index,
    };
  }

  if (isExplicitPlayerName(base) && !member) {
    return {
      type: PlayerReferenceType.GlobalPlayer,
      player: resolveExplicitPlayerForBase(ctx, base, baseSymbol),
    };
  }

  if (member === undefined) {
    return {
      type: PlayerReferenceType.GlobalPlayer,
      player: resolveExplicitPlayerForBase(ctx, base, baseSymbol),
    };
  }

  // A player variable declared in player, team or object scope.
  const scope = isPlayerReferenceBase(base, baseSymbol)
    ? VariableScope.Player
    : isTeamReferenceBase(ctx, base, member, baseSymbol)
      ? VariableScope.Team
      : isObjectReferenceBase(ctx, base, member, baseSymbol)
        ? VariableScope.Object
        : undefined;
  const index =
    scope === undefined
      ? undefined
      : resolveScopedVariableMemberIndex(
          ctx.symbolTable,
          ctx.variableSlots,
          scope,
          VariableType.Player,
          member
        );
  if (index !== undefined) {
    switch (scope) {
      case VariableScope.Player:
        return {
          type: PlayerReferenceType.PlayerPlayer,
          player: resolveExplicitPlayerForBase(ctx, base, baseSymbol),
          variableIndex: index,
        };
      case VariableScope.Team:
        return {
          type: PlayerReferenceType.TeamPlayer,
          team: resolveExplicitTeamForBase(ctx, base, baseSymbol, location),
          variableIndex: index,
        };
      case VariableScope.Object:
        return {
          type: PlayerReferenceType.ObjectPlayer,
          object: resolveExplicitObjectForBase(ctx, base, baseSymbol),
          variableIndex: index,
        };
    }
  }

  throw new LowerError(
    diagnosticMessages.unresolvedScopedIdentifier(base, member),
    memberLocation ?? location
  );
};
