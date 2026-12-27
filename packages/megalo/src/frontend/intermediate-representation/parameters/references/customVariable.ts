import { diagnosticMessages } from "src/diagnostics/messages";
import { SyntaxKind } from "src/frontend/abstract-syntax-tree/kinds";
import type { ASTParameterNode } from "src/frontend/abstract-syntax-tree/parameters";
import { assertPregameCustomVariable } from "src/frontend/intermediate-representation/diagnostics/assertPregameCustomVariable";
import { LowerError } from "src/frontend/intermediate-representation/error";
import { ExplicitObject } from "src/frontend/intermediate-representation/game/megalogamengine/megalogamengine_explicit_object";
import { ExplicitPlayer } from "src/frontend/intermediate-representation/game/megalogamengine/megalogamengine_explicit_player";
import { ExplicitTeam } from "src/frontend/intermediate-representation/game/megalogamengine/megalogamengine_explicit_team";
import {
  type CustomVariableReference,
  CustomVariableType,
} from "src/frontend/intermediate-representation/game/megalogamengine/megalogamengine_references";
import type { ParameterLoweringContext } from "src/frontend/intermediate-representation/parameters/context";
import { resolveGameOptionCustomVariableType } from "src/frontend/intermediate-representation/parameters/gameOptionTypes";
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
  type SplitMember,
  splitParameterMember,
} from "src/frontend/intermediate-representation/parameters/references/helpers";
import {
  requireResolvedVariableSlot,
  type VariableSlotMap,
} from "src/frontend/intermediate-representation/preprocessing/symbols";
import {
  isBuiltInVariable,
  SymbolKind,
  type SymbolTableVariableEntry,
  VariableScope,
  VariableType,
} from "src/frontend/symbol-table";

/** Simplified kind selector used by the lowering signature system. */
export enum CustomVariableKind {
  Constant = 0,
  Number = 1,
  Option = 2,
  GameOption = 3,
  SpawnObject = 4,
  Score = 5,
  Money = 6,
  Rating = 7,
  Stat = 8,
}

const encodeNumberVariable = (
  slot: SymbolTableVariableEntry,
  slots: VariableSlotMap
): CustomVariableReference => {
  const resolved = requireResolvedVariableSlot(slots, slot.id);
  const variableIndex = resolved.index;
  switch (resolved.scope) {
    case VariableScope.Global:
      return { type: CustomVariableType.GlobalNumber, variableIndex };
    case VariableScope.Temporary:
      return { type: CustomVariableType.TemporaryNumber, variableIndex };
    case VariableScope.Object:
      return {
        type: CustomVariableType.ObjectNumber,
        object: ExplicitObject.Current,
        variableIndex,
      };
    case VariableScope.Player:
      return {
        type: CustomVariableType.PlayerNumber,
        player: ExplicitPlayer.Current,
        variableIndex,
      };
    case VariableScope.Team:
      return {
        type: CustomVariableType.TeamNumber,
        team: ExplicitTeam.CurrentTeam,
        variableIndex,
      };
  }
};

const encodeScopedNumber = (
  ctx: ParameterLoweringContext,
  base: string,
  scope: VariableScope,
  member: string,
  resolvedBaseVariable?: SymbolTableVariableEntry
): CustomVariableReference | undefined => {
  const index = resolveScopedVariableMemberIndex(
    ctx.symbolTable,
    ctx.variableSlots,
    scope,
    VariableType.Number,
    member
  );
  if (index === undefined) {
    return;
  }
  switch (scope) {
    case VariableScope.Team:
      return {
        type: CustomVariableType.TeamNumber,
        team: resolveExplicitTeamForBase(ctx, base, resolvedBaseVariable),
        variableIndex: index,
      };
    case VariableScope.Player:
      return {
        type: CustomVariableType.PlayerNumber,
        player: resolveExplicitPlayerForBase(ctx, base, resolvedBaseVariable),
        variableIndex: index,
      };
    case VariableScope.Object:
      return {
        type: CustomVariableType.ObjectNumber,
        object: resolveExplicitObjectForBase(ctx, base, resolvedBaseVariable),
        variableIndex: index,
      };
    default:
      return;
  }
};

const classifyCustomVariable = (
  ref: CustomVariableReference
): CustomVariableKind => {
  switch (ref.type) {
    case CustomVariableType.Constant:
      return CustomVariableKind.Constant;
    case CustomVariableType.PlayerNumber:
    case CustomVariableType.ObjectNumber:
    case CustomVariableType.TeamNumber:
    case CustomVariableType.GlobalNumber:
    case CustomVariableType.TemporaryNumber:
      return CustomVariableKind.Number;
    case CustomVariableType.Option:
      return CustomVariableKind.Option;
    case CustomVariableType.SpawnObject:
      return CustomVariableKind.SpawnObject;
    case CustomVariableType.TeamScore:
    case CustomVariableType.PlayerScore:
      return CustomVariableKind.Score;
    case CustomVariableType.PlayerMoney:
      return CustomVariableKind.Money;
    case CustomVariableType.PlayerRating:
      return CustomVariableKind.Rating;
    case CustomVariableType.PlayerStat:
    case CustomVariableType.TeamStat:
      return CustomVariableKind.Stat;
    default:
      return CustomVariableKind.GameOption;
  }
};

export const resolveCustomVariableReference = (
  node: ASTParameterNode,
  ctx: ParameterLoweringContext,
  acceptedKinds?: readonly CustomVariableKind[]
): CustomVariableReference => {
  const ref = resolveCustomVariableReferenceUnchecked(node, ctx);
  assertPregameCustomVariable(ref, node.location, ctx);
  if (acceptedKinds !== undefined && acceptedKinds.length > 0) {
    const kind = classifyCustomVariable(ref);
    if (!acceptedKinds.includes(kind)) {
      throw new LowerError(
        `Custom variable kind ${CustomVariableKind[kind]} is not accepted`,
        node.location
      );
    }
  }
  return ref;
};

/** Immediate numeric literal → Constant. */
const tryImmediateConstant = (
  node: ASTParameterNode
): CustomVariableReference | undefined => {
  if (node.kind === SyntaxKind.INTEGER) {
    return {
      type: CustomVariableType.Constant,
      immediateValue: node.value,
    };
  }
  return;
};

/** Bare option / game-option / constant / number-variable name (no member). */
const tryBareName = (
  node: ASTParameterNode,
  ctx: ParameterLoweringContext,
  name: string,
  baseSymbol: SymbolTableVariableEntry | undefined
): CustomVariableReference | undefined => {
  const optionByName = ctx.symbolTable.lookupUserDefinedOptionIndex(name);
  if (optionByName !== undefined) {
    return { type: CustomVariableType.Option, optionIndex: optionByName };
  }

  const gameOptionType = resolveGameOptionCustomVariableType(
    name,
    ctx.inPregameTrigger
  );
  if (gameOptionType !== undefined) {
    return { type: gameOptionType };
  }

  if (node.kind === SyntaxKind.REFERENCE) {
    const symbol = ctx.symbolTable.getSymbol(node.symbolId);
    if (symbol?.kind === SymbolKind.Constant) {
      return {
        type: CustomVariableType.Constant,
        immediateValue: symbol.value,
      };
    }
    if (symbol?.kind === SymbolKind.GameOption) {
      const mapped = resolveGameOptionCustomVariableType(
        symbol.name,
        ctx.inPregameTrigger
      );
      if (mapped !== undefined) {
        return { type: mapped };
      }
      const userOption = ctx.symbolTable.lookupUserDefinedOptionIndex(
        symbol.name
      );
      if (userOption !== undefined) {
        return { type: CustomVariableType.Option, optionIndex: userOption };
      }
    }
    if (
      symbol?.kind === SymbolKind.Variable &&
      symbol.type === VariableType.Number &&
      !isBuiltInVariable(symbol)
    ) {
      return encodeNumberVariable(symbol, ctx.variableSlots);
    }
  }

  if (
    baseSymbol?.type === VariableType.Number &&
    !isBuiltInVariable(baseSymbol)
  ) {
    return encodeNumberVariable(baseSymbol, ctx.variableSlots);
  }

  return;
};

/** `player.stat` / `team.stat` via a declared game_stats name. */
const tryStatMember = (
  ctx: ParameterLoweringContext,
  base: string,
  member: string,
  resolvedBaseVariable?: SymbolTableVariableEntry
): CustomVariableReference | undefined => {
  const statIndex = ctx.symbolTable.lookupGameStatIndex(member);
  if (statIndex === undefined) {
    return;
  }

  if (isPlayerReferenceBase(base, resolvedBaseVariable)) {
    return {
      type: CustomVariableType.PlayerStat,
      player: resolveExplicitPlayerForBase(ctx, base, resolvedBaseVariable),
      statisticIndex: statIndex,
    };
  }
  if (isTeamReferenceBase(ctx, base, undefined, resolvedBaseVariable)) {
    return {
      type: CustomVariableType.TeamStat,
      team: resolveExplicitTeamForBase(ctx, base, resolvedBaseVariable),
      statisticIndex: statIndex,
    };
  }
  return;
};

/** Named number member on a scoped player/team/object (user variable name). */
const tryNamedScopedNumber = (
  ctx: ParameterLoweringContext,
  base: string,
  member: string,
  resolvedBaseVariable?: SymbolTableVariableEntry
): CustomVariableReference | undefined => {
  if (isTeamReferenceBase(ctx, base, member, resolvedBaseVariable)) {
    const scoped = encodeScopedNumber(
      ctx,
      base,
      VariableScope.Team,
      member,
      resolvedBaseVariable
    );
    if (scoped) {
      return scoped;
    }
  }
  if (isPlayerReferenceBase(base, resolvedBaseVariable)) {
    const scoped = encodeScopedNumber(
      ctx,
      base,
      VariableScope.Player,
      member,
      resolvedBaseVariable
    );
    if (scoped) {
      return scoped;
    }
  }
  if (isObjectReferenceBase(ctx, base, member, resolvedBaseVariable)) {
    const scoped = encodeScopedNumber(
      ctx,
      base,
      VariableScope.Object,
      member,
      resolvedBaseVariable
    );
    if (scoped) {
      return scoped;
    }
  }
  return;
};

/** `.score`, `.money`, `.rating`, `.user_data` (MegaloEdit member names). */
const tryBuiltinMember = (
  ctx: ParameterLoweringContext,
  base: string,
  member: string,
  resolvedBaseVariable?: SymbolTableVariableEntry
): CustomVariableReference | undefined => {
  if (member === "score") {
    if (isPlayerReferenceBase(base, resolvedBaseVariable)) {
      return {
        type: CustomVariableType.PlayerScore,
        player: resolveExplicitPlayerForBase(ctx, base, resolvedBaseVariable),
      };
    }
    return {
      type: CustomVariableType.TeamScore,
      team: resolveExplicitTeamForBase(ctx, base, resolvedBaseVariable),
    };
  }

  if (
    member === "user_data" &&
    isObjectReferenceBase(ctx, base, member, resolvedBaseVariable)
  ) {
    return {
      type: CustomVariableType.SpawnObject,
      object: resolveExplicitObjectForBase(ctx, base, resolvedBaseVariable),
    };
  }

  if (
    (member === "money" || member === "rating") &&
    isPlayerReferenceBase(base, resolvedBaseVariable)
  ) {
    const player = resolveExplicitPlayerForBase(
      ctx,
      base,
      resolvedBaseVariable
    );
    if (member === "money") {
      return { type: CustomVariableType.PlayerMoney, player };
    }
    return { type: CustomVariableType.PlayerRating, player };
  }

  return;
};

const resolveCustomVariableReferenceUnchecked = (
  node: ASTParameterNode,
  ctx: ParameterLoweringContext
): CustomVariableReference => {
  const immediate = tryImmediateConstant(node);
  if (immediate) {
    return immediate;
  }

  const split: SplitMember = splitParameterMember(node, ctx.symbolTable);
  const { base, member, baseSymbol, memberLocation } = split;
  const name = member ? `${base}.${member}` : base;

  if (!member) {
    const bare = tryBareName(node, ctx, name, baseSymbol);
    if (bare) {
      return bare;
    }
  }

  if (member) {
    const stat = tryStatMember(ctx, base, member, baseSymbol);
    if (stat) {
      return stat;
    }

    const namedScoped = tryNamedScopedNumber(ctx, base, member, baseSymbol);
    if (namedScoped) {
      return namedScoped;
    }

    const builtin = tryBuiltinMember(ctx, base, member, baseSymbol);
    if (builtin) {
      return builtin;
    }
  }

  throw new LowerError(
    member === undefined
      ? diagnosticMessages.unresolvedIdentifier(name)
      : diagnosticMessages.unresolvedScopedIdentifier(base, member),
    memberLocation ?? node.location
  );
};
