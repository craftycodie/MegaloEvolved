import type { SourceLocation } from "src/diagnostics";
import { BUILT_IN_LOCATION } from "src/diagnostics";
import { diagnosticMessages } from "src/diagnostics/messages";
import { LowerError } from "src/frontend/intermediate-representation/error";
import { ExplicitObject } from "src/frontend/intermediate-representation/game/megalogamengine/megalogamengine_explicit_object";
import { ExplicitPlayer } from "src/frontend/intermediate-representation/game/megalogamengine/megalogamengine_explicit_player";
import { ExplicitTeam } from "src/frontend/intermediate-representation/game/megalogamengine/megalogamengine_explicit_team";
import type { ParameterLoweringContext } from "src/frontend/intermediate-representation/parameters/context";
import {
  enumSlotValue,
  parseExplicitObject,
  parseExplicitPlayer,
  parseExplicitTeam,
} from "src/frontend/intermediate-representation/parameters/explicit";
import { requireResolvedVariableSlot } from "src/frontend/intermediate-representation/preprocessing/symbols";
import {
  isBuiltInVariable,
  type SymbolTableVariableEntry,
  VariableScope,
  VariableType,
} from "src/frontend/symbol-table";

const assertMegacrowTeamExtensions = (
  team: ExplicitTeam,
  ctx: ParameterLoweringContext,
  location: SourceLocation
): void => {
  // Megalo Headache #2
  if (
    team === ExplicitTeam.TargetTeam &&
    !ctx.frontend.megacrowExtensions.targetTeam
  ) {
    throw new LowerError(
      diagnosticMessages.megacrowExtensionRequired("targetTeam", "target_team"),
      location
    );
  }
};

export const resolveExplicitPlayerForBase = (
  ctx: ParameterLoweringContext,
  base: string,
  resolvedBaseVariable?: SymbolTableVariableEntry
): ExplicitPlayer => {
  const slot =
    resolvedBaseVariable?.type === VariableType.Player &&
    !isBuiltInVariable(resolvedBaseVariable)
      ? resolvedBaseVariable
      : undefined;
  if (slot?.type === VariableType.Player && !isBuiltInVariable(slot)) {
    const resolved = requireResolvedVariableSlot(ctx.variableSlots, slot.id);
    if (resolved.scope === VariableScope.Global) {
      return enumSlotValue(ExplicitPlayer, "Global", resolved.index);
    }
    if (resolved.scope === VariableScope.Temporary) {
      return enumSlotValue(ExplicitPlayer, "Temporary", resolved.index);
    }
    return enumSlotValue(ExplicitPlayer, "Temporary", resolved.index);
  }

  return parseExplicitPlayer(base);
};

export const resolveExplicitTeamForBase = (
  ctx: ParameterLoweringContext,
  base: string,
  resolvedBaseVariable?: SymbolTableVariableEntry,
  location: SourceLocation = BUILT_IN_LOCATION
): ExplicitTeam => {
  const slot =
    resolvedBaseVariable?.type === VariableType.Team &&
    !isBuiltInVariable(resolvedBaseVariable)
      ? resolvedBaseVariable
      : undefined;
  if (slot?.type === VariableType.Team && !isBuiltInVariable(slot)) {
    const resolved = requireResolvedVariableSlot(ctx.variableSlots, slot.id);
    if (resolved.scope === VariableScope.Global) {
      return enumSlotValue(ExplicitTeam, "Global", resolved.index);
    }
    if (resolved.scope === VariableScope.Temporary) {
      return enumSlotValue(ExplicitTeam, "Temporary", resolved.index);
    }
    return ExplicitTeam.CurrentTeam;
  }
  const team = parseExplicitTeam(base);
  assertMegacrowTeamExtensions(team, ctx, location);
  return team;
};

export const resolveExplicitObjectForBase = (
  ctx: ParameterLoweringContext,
  base: string,
  resolvedBaseVariable?: SymbolTableVariableEntry
): ExplicitObject => {
  const slot =
    resolvedBaseVariable?.type === VariableType.Object &&
    !isBuiltInVariable(resolvedBaseVariable)
      ? resolvedBaseVariable
      : undefined;
  if (slot?.type === VariableType.Object && !isBuiltInVariable(slot)) {
    const resolved = requireResolvedVariableSlot(ctx.variableSlots, slot.id);
    if (resolved.scope === VariableScope.Global) {
      return enumSlotValue(ExplicitObject, "Global", resolved.index);
    }
    if (resolved.scope === VariableScope.Temporary) {
      return enumSlotValue(ExplicitObject, "Temporary", resolved.index);
    }
    return ExplicitObject.Current;
  }

  return parseExplicitObject(base);
};
