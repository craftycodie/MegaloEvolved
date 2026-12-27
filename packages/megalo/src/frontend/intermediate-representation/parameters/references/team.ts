import type { SourceLocation } from "src/diagnostics";
import { diagnosticMessages } from "src/diagnostics/messages";
import type { ASTParameterNode } from "src/frontend/abstract-syntax-tree/parameters";
import { LowerError } from "src/frontend/intermediate-representation/error";
import { ExplicitTeam } from "src/frontend/intermediate-representation/game/megalogamengine/megalogamengine_explicit_team";
import {
  type TeamReference,
  TeamReferenceType,
} from "src/frontend/intermediate-representation/game/megalogamengine/megalogamengine_references";
import type { ParameterLoweringContext } from "src/frontend/intermediate-representation/parameters/context";
import { enumSlotValue } from "src/frontend/intermediate-representation/parameters/explicit";
import {
  resolveExplicitObjectForBase,
  resolveExplicitPlayerForBase,
  resolveExplicitTeamForBase,
} from "src/frontend/intermediate-representation/parameters/references/explicitResolve";
import {
  isObjectReferenceBase,
  isPlayerReferenceBase,
  isTeamReferenceBase,
  resolveScopedVariableMemberIndex,
  splitParameterMember,
} from "src/frontend/intermediate-representation/parameters/references/helpers";
import { requireResolvedVariableSlot } from "src/frontend/intermediate-representation/preprocessing/symbols";
import {
  isBuiltInVariable,
  type SymbolTableVariableEntry,
  VariableScope,
  VariableType,
} from "src/frontend/symbol-table";

/** A team variable or built-in team name (`t`, `neutral`, `current_team`). */
const encodeTeamBase = (
  ctx: ParameterLoweringContext,
  base: string,
  baseSymbol: SymbolTableVariableEntry | undefined,
  location: SourceLocation
): TeamReference => {
  if (
    baseSymbol?.type === VariableType.Team &&
    !isBuiltInVariable(baseSymbol)
  ) {
    const resolved = requireResolvedVariableSlot(
      ctx.variableSlots,
      baseSymbol.id
    );
    switch (resolved.scope) {
      case VariableScope.Global:
        return {
          type: TeamReferenceType.GlobalTeam,
          team: enumSlotValue(ExplicitTeam, "Global", resolved.index),
        };
      case VariableScope.Temporary:
        return {
          type: TeamReferenceType.GlobalTeam,
          team: enumSlotValue(ExplicitTeam, "Temporary", resolved.index),
        };
      default:
        return {
          type: TeamReferenceType.TeamTeam,
          team: ExplicitTeam.CurrentTeam,
          variableIndex: resolved.index,
        };
    }
  }
  return {
    type: TeamReferenceType.GlobalTeam,
    team: resolveExplicitTeamForBase(ctx, base, baseSymbol, location),
  };
};

export const resolveTeamReference = (
  node: ASTParameterNode,
  ctx: ParameterLoweringContext
): TeamReference => {
  const { base, member, baseSymbol, location, memberLocation } =
    splitParameterMember(node, ctx.symbolTable);

  if (member === undefined) {
    if (base === "none") {
      return { type: TeamReferenceType.GlobalTeam, team: ExplicitTeam.None };
    }
    return encodeTeamBase(ctx, base, baseSymbol, location);
  }

  const isPlayer = isPlayerReferenceBase(base, baseSymbol);
  const isObject =
    !isPlayer && isObjectReferenceBase(ctx, base, member, baseSymbol);

  // `.team` is the owner team of a player or object.
  if (member === "team") {
    if (isPlayer) {
      return {
        type: TeamReferenceType.PlayerOwnerTeam,
        player: resolveExplicitPlayerForBase(ctx, base, baseSymbol),
        variableIndex: 0,
      };
    }
    if (isObject) {
      return {
        type: TeamReferenceType.ObjectOwnerTeam,
        object: resolveExplicitObjectForBase(ctx, base, baseSymbol),
        variableIndex: 0,
      };
    }
    if (isTeamReferenceBase(ctx, base, undefined, baseSymbol)) {
      return encodeTeamBase(ctx, base, baseSymbol, location);
    }
  }

  // A team variable declared in player, team or object scope.
  const scope = isPlayer
    ? VariableScope.Player
    : isTeamReferenceBase(ctx, base, member, baseSymbol)
      ? VariableScope.Team
      : isObject
        ? VariableScope.Object
        : undefined;
  const index =
    scope === undefined
      ? undefined
      : resolveScopedVariableMemberIndex(
          ctx.symbolTable,
          ctx.variableSlots,
          scope,
          VariableType.Team,
          member
        );
  if (index !== undefined) {
    switch (scope) {
      case VariableScope.Player:
        return {
          type: TeamReferenceType.PlayerTeam,
          player: resolveExplicitPlayerForBase(ctx, base, baseSymbol),
          variableIndex: index,
        };
      case VariableScope.Team:
        return {
          type: TeamReferenceType.TeamTeam,
          team: resolveExplicitTeamForBase(ctx, base, baseSymbol, location),
          variableIndex: index,
        };
      case VariableScope.Object:
        return {
          type: TeamReferenceType.ObjectTeam,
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
