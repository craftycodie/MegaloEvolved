import { diagnosticMessages } from "src/diagnostics/messages";
import type { ASTParameterNode } from "src/frontend/abstract-syntax-tree/parameters";
import { LowerError } from "src/frontend/intermediate-representation/error";
import { ExplicitObject } from "src/frontend/intermediate-representation/game/megalogamengine/megalogamengine_explicit_object";
import { ExplicitPlayer } from "src/frontend/intermediate-representation/game/megalogamengine/megalogamengine_explicit_player";
import { ExplicitTeam } from "src/frontend/intermediate-representation/game/megalogamengine/megalogamengine_explicit_team";
import {
  type CustomTimerReference,
  CustomTimerType,
} from "src/frontend/intermediate-representation/game/megalogamengine/megalogamengine_references";
import type { ParameterLoweringContext } from "src/frontend/intermediate-representation/parameters/context";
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
import {
  requireResolvedVariableSlot,
  type VariableSlotMap,
} from "src/frontend/intermediate-representation/preprocessing/symbols";
import {
  isBuiltInVariable,
  type SymbolTableVariableEntry,
  VariableScope,
  VariableType,
} from "src/frontend/symbol-table";

const encodeTimerVariable = (
  slot: SymbolTableVariableEntry,
  slots: VariableSlotMap
): CustomTimerReference => {
  const resolved = requireResolvedVariableSlot(slots, slot.id);
  const variableIndex = resolved.index;
  switch (resolved.scope) {
    case VariableScope.Global:
    case VariableScope.Temporary:
      return {
        type: CustomTimerType.Global,
        variableIndex,
      };
    case VariableScope.Object:
      return {
        type: CustomTimerType.Object,
        object: ExplicitObject.Current,
        variableIndex,
      };
    case VariableScope.Player:
      return {
        type: CustomTimerType.Player,
        player: ExplicitPlayer.Current,
        variableIndex,
      };
    case VariableScope.Team:
      return {
        type: CustomTimerType.Team,
        team: ExplicitTeam.CurrentTeam,
        variableIndex,
      };
  }
};

const resolveScopedTimerMemberIndex = (
  ctx: ParameterLoweringContext,
  scope: VariableScope,
  member: string
): number | undefined =>
  resolveScopedVariableMemberIndex(
    ctx.symbolTable,
    ctx.variableSlots,
    scope,
    VariableType.Timer,
    member
  );

const encodeScopedTimerReference = (
  ctx: ParameterLoweringContext,
  base: string,
  scope: VariableScope,
  member: string,
  resolvedBaseVariable?: SymbolTableVariableEntry
): CustomTimerReference | undefined => {
  const index = resolveScopedTimerMemberIndex(ctx, scope, member);
  if (index === undefined) {
    return;
  }
  switch (scope) {
    case VariableScope.Team:
      return {
        type: CustomTimerType.Team,
        team: resolveExplicitTeamForBase(ctx, base, resolvedBaseVariable),
        variableIndex: index,
      };
    case VariableScope.Player:
      return {
        type: CustomTimerType.Player,
        player: resolveExplicitPlayerForBase(ctx, base, resolvedBaseVariable),
        variableIndex: index,
      };
    case VariableScope.Object:
      return {
        type: CustomTimerType.Object,
        object: resolveExplicitObjectForBase(ctx, base, resolvedBaseVariable),
        variableIndex: index,
      };
    default:
      return;
  }
};

export const resolveCustomTimerReference = (
  node: ASTParameterNode,
  ctx: ParameterLoweringContext
): CustomTimerReference => {
  const { base, member, baseSymbol, location, memberLocation } =
    splitParameterMember(node, ctx.symbolTable);
  const name = member ? `${base}.${member}` : base;
  const slot = member ? undefined : baseSymbol;

  if (slot?.type === VariableType.Timer && !member) {
    if (isBuiltInVariable(slot)) {
      if (name === "round_timer") {
        return { type: CustomTimerType.Round, variableIndex: 0 };
      }
      if (name === "sudden_death_timer") {
        return { type: CustomTimerType.SuddenDeath, variableIndex: 0 };
      }
      if (name === "grace_period_timer") {
        return { type: CustomTimerType.GracePeriod, variableIndex: 0 };
      }
    }
    return encodeTimerVariable(slot, ctx.variableSlots);
  }

  if (name === "round_timer") {
    return { type: CustomTimerType.Round, variableIndex: 0 };
  }
  if (name === "sudden_death_timer") {
    return { type: CustomTimerType.SuddenDeath, variableIndex: 0 };
  }
  if (name === "grace_period_timer") {
    return { type: CustomTimerType.GracePeriod, variableIndex: 0 };
  }

  if (member) {
    if (isTeamReferenceBase(ctx, base, member, baseSymbol)) {
      const scoped = encodeScopedTimerReference(
        ctx,
        base,
        VariableScope.Team,
        member,
        baseSymbol
      );
      if (scoped) {
        return scoped;
      }
    }
    if (isPlayerReferenceBase(base, baseSymbol)) {
      const scoped = encodeScopedTimerReference(
        ctx,
        base,
        VariableScope.Player,
        member,
        baseSymbol
      );
      if (scoped) {
        return scoped;
      }
    }
    if (isObjectReferenceBase(ctx, base, member, baseSymbol)) {
      const scoped = encodeScopedTimerReference(
        ctx,
        base,
        VariableScope.Object,
        member,
        baseSymbol
      );
      if (scoped) {
        return scoped;
      }
    }
  }

  throw new LowerError(
    member === undefined
      ? diagnosticMessages.unresolvedIdentifier(name)
      : diagnosticMessages.unresolvedScopedIdentifier(base, member),
    memberLocation ?? location
  );
};
