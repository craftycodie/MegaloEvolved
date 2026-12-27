import type { ASTParameterNode } from "src/frontend/abstract-syntax-tree/parameters";
import {
  type VariantVariable,
  VariableType as VariantVariableType,
} from "src/frontend/intermediate-representation/game/megalogamengine/megalogamengine_variant_variable";
import type { ParameterLoweringContext } from "src/frontend/intermediate-representation/parameters/context";
import { resolveCustomTimerReference } from "src/frontend/intermediate-representation/parameters/references/customTimer";
import { resolveCustomVariableReference } from "src/frontend/intermediate-representation/parameters/references/customVariable";
import {
  isObjectReferenceBase,
  isPlayerReferenceBase,
  isTeamReferenceBase,
  resolveScopedObjectMemberIndex,
  resolveScopedVariableMemberIndex,
  splitParameterMember,
} from "src/frontend/intermediate-representation/parameters/references/helpers";
import {
  encodeNoObjectReference,
  resolveObjectReference,
} from "src/frontend/intermediate-representation/parameters/references/object";
import { resolvePlayerReference } from "src/frontend/intermediate-representation/parameters/references/player";
import { resolveTeamReference } from "src/frontend/intermediate-representation/parameters/references/team";
import {
  type SymbolTableVariableEntry,
  VariableScope,
  VariableType,
} from "src/frontend/symbol-table";

const memberSubjectScope = (
  ctx: ParameterLoweringContext,
  base: string,
  member: string,
  baseSymbol?: SymbolTableVariableEntry
):
  | VariableScope.Player
  | VariableScope.Team
  | VariableScope.Object
  | undefined => {
  if (isPlayerReferenceBase(base, baseSymbol)) {
    return VariableScope.Player;
  }
  if (isTeamReferenceBase(ctx, base, member, baseSymbol)) {
    return VariableScope.Team;
  }
  if (isObjectReferenceBase(ctx, base, member, baseSymbol)) {
    return VariableScope.Object;
  }
  return;
};

const tryScopedNonNumberMember = (
  node: ASTParameterNode,
  ctx: ParameterLoweringContext,
  base: string,
  member: string,
  baseSymbol?: SymbolTableVariableEntry
): VariantVariable | undefined => {
  const scope = memberSubjectScope(ctx, base, member, baseSymbol);
  if (scope === undefined) {
    return;
  }

  if (
    resolveScopedVariableMemberIndex(
      ctx.symbolTable,
      ctx.variableSlots,
      scope,
      VariableType.Timer,
      member
    ) !== undefined
  ) {
    return {
      type: VariantVariableType.CustomTimer,
      customTimer: resolveCustomTimerReference(node, ctx),
    };
  }
  if (
    resolveScopedObjectMemberIndex(
      ctx.symbolTable,
      ctx.variableSlots,
      scope,
      member
    ) !== undefined
  ) {
    return {
      type: VariantVariableType.Object,
      object: resolveObjectReference(node, ctx),
    };
  }
  if (
    resolveScopedVariableMemberIndex(
      ctx.symbolTable,
      ctx.variableSlots,
      scope,
      VariableType.Player,
      member
    ) !== undefined
  ) {
    return {
      type: VariantVariableType.Player,
      player: resolvePlayerReference(node, ctx),
    };
  }
  if (
    resolveScopedVariableMemberIndex(
      ctx.symbolTable,
      ctx.variableSlots,
      scope,
      VariableType.Team,
      member
    ) !== undefined
  ) {
    return {
      type: VariantVariableType.Team,
      team: resolveTeamReference(node, ctx),
    };
  }
  return;
};

export const resolveVariantVariable = (
  node: ASTParameterNode,
  ctx: ParameterLoweringContext
): VariantVariable => {
  const { base, member, baseSymbol } = splitParameterMember(
    node,
    ctx.symbolTable
  );

  if (!member) {
    // `none` is declared as an object, player and team; `set` treats it as an object.
    if (base === "none") {
      return {
        type: VariantVariableType.Object,
        object: encodeNoObjectReference(),
      };
    }
    // Constants, options and game options are not variables: they are numbers.
    switch (baseSymbol?.type) {
      case VariableType.Timer:
        return {
          type: VariantVariableType.CustomTimer,
          customTimer: resolveCustomTimerReference(node, ctx),
        };
      case VariableType.Player:
        return {
          type: VariantVariableType.Player,
          player: resolvePlayerReference(node, ctx),
        };
      case VariableType.Team:
        return {
          type: VariantVariableType.Team,
          team: resolveTeamReference(node, ctx),
        };
      case VariableType.Object:
        return {
          type: VariantVariableType.Object,
          object: resolveObjectReference(node, ctx),
        };
      default:
        break;
    }
  }

  if (member === "team") {
    return {
      type: VariantVariableType.Team,
      team: resolveTeamReference(node, ctx),
    };
  }

  if (member) {
    const scoped = tryScopedNonNumberMember(
      node,
      ctx,
      base,
      member,
      baseSymbol
    );
    if (scoped) {
      return scoped;
    }
  }

  return {
    type: VariantVariableType.CustomVariable,
    customVariable: resolveCustomVariableReference(node, ctx),
  };
};
