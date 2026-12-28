import type { Diagnostics, SourceCodeLocation } from "src/diagnostics";
import { diagnosticMessages } from "src/diagnostics/messages";
import { SyntaxKind } from "src/frontend/abstract-syntax-tree";
import {
  type OverrideEntryNode,
  OverrideValueKind,
} from "src/frontend/abstract-syntax-tree/elements/game_options";
import {
  type IR,
  type Located,
  located,
} from "src/frontend/intermediate-representation";
import { assertSyntaxKind } from "src/frontend/intermediate-representation/diagnostics/assertSyntaxKind";
import { LowerError } from "src/frontend/intermediate-representation/error";
import {
  type TeamScoringMethod,
  teamScoringMethod,
} from "src/frontend/intermediate-representation/game/game_engine_default";
import type { BuiltInGameOptionFlags } from "src/frontend/intermediate-representation/game/parameters";
import { lowerConstantNumber } from "src/frontend/intermediate-representation/parameters/constantNumber";
import type { ElementLowerContext } from "src/frontend/intermediate-representation/parameters/context";
import { setField } from "src/frontend/intermediate-representation/setField";
import {
  type BuiltInGameOptionName,
  isBuiltInGameOptionName,
} from "src/frontend/language-configuration/omni/game_options";

/** Maps Megalo game option names to BuiltInGameOptionFlags keys for lock/hide flags. */
export const BUILTIN_LOCK_FLAG = new Map<
  BuiltInGameOptionName,
  keyof BuiltInGameOptionFlags
>([
  ["score_to_win_round", "gameMiscScoreToWinRound"],
  ["teams_enabled", "gameMiscTeams"],
  ["round_time_limit", "gameMiscRoundTimeLimit"],
  ["sudden_death_time_limit", "gameMiscSuddenDeathTimeLimit"],
  ["perfection_enabled", "gameMiscPerfectionEnabled"],
  ["round_count", "gameMiscRoundLimit"],
  ["early_victory_win_count", "gameMiscEarlyWinCount"],
  ["lives_per_round", "gameRespawnLivesPerRound"],
  ["team_lives_per_round", "gameRespawnTeamLivesPerRound"],
  ["respawn_time", "gameRespawnRespawnTime"],
  ["suicide_respawn_penalty", "gameRespawnSuicidePenalty"],
  ["betrayal_respawn_penalty", "gameRespawnBetrayalPenalty"],
  ["respawn_time_growth", "gameRespawnGrowth"],
  ["loadout_selection_time", "gameRespawnInitialLoadoutSelectionTime"],
  ["respawn_traits_duration", "gameRespawnTraitsDuration"],
  ["friendly_fire_enabled", "gameSocialFriendlyFire"],
  ["betrayal_booting_enabled", "gameSocialBetrayalBooting"],
  ["enemy_voice_enabled", "gameSocialEnemyVoice"],
  ["open_channel_voice_enabled", "gameSocialOpenChannelVoice"],
  ["dead_player_voice_enabled", "gameSocialDeadPlayerVoice"],
  ["grenades_on_map", "gameMapGrenades"],
  ["equipment_on_map", "gameMapEquipment"],
  ["turrets_on_map", "gameMapTurrets"],
  ["shortcuts_on_map", "gameMapShortcuts"],
  ["powerups_on_map", "gameMapPowerups"],
  ["indestructible_vehicles", "gameMapIndestructibleVehicles"],
  ["weapon_set", "gameMapWeaponSet"],
  ["vehicle_set", "gameMapVehicleSet"],
  ["red_powerup_duration", "gameMapRedPowerupDuration"],
  ["blue_powerup_duration", "gameMapBluePowerupDuration"],
  ["yellow_powerup_duration", "gameMapYellowPowerupDuration"],
]);

export const resolveSimpleNumber = (
  node: OverrideEntryNode["value"],
  ctx: ElementLowerContext
): Located<number> => {
  if (node.kind !== OverrideValueKind.SIMPLE) {
    throw new LowerError(
      diagnosticMessages.expectedParameterType("number", ""),
      (node as { location: SourceCodeLocation }).location
    );
  }
  assertSyntaxKind(node.value, [
    SyntaxKind.INTEGER,
    SyntaxKind.FLOATING_POINT,
    SyntaxKind.REFERENCE,
  ]);
  return lowerConstantNumber(node.value, ctx);
};

/**
 * `resolveSimpleNumber`, plus the engine's range for `optionName` when the
 * version has one. The engine resets an out-of-range value to its default and
 * MegaloEdit writes that default without a word. With `strictOverrideRanges`
 * it's an error; without, a warning and the default is returned, as in
 * MegaloEdit.
 */
export const resolveOverrideNumber = (
  optionName: string,
  node: OverrideEntryNode["value"],
  ctx: ElementLowerContext
): Located<number> => {
  const value = resolveSimpleNumber(node, ctx);
  const range =
    ctx.frontend.versionConfiguration.limits.gameOptions.overrideRanges[
      optionName
    ];
  if (
    range === undefined ||
    (value.value >= range.min && value.value <= range.max)
  ) {
    return value;
  }
  const message = diagnosticMessages.overrideOutOfRange(
    optionName,
    value.value,
    range.min,
    range.max,
    range.default
  );
  if (ctx.frontend.megacrowExtensions.strictOverrideRanges) {
    ctx.diagnostics.addError(message, value.location);
    return value;
  }
  ctx.diagnostics.addWarning(message, value.location);
  return located(range.default, value.location);
};

export const resolveSimpleBoolean = (
  node: OverrideEntryNode["value"],
  ctx: ElementLowerContext
): Located<boolean> => {
  const value = resolveSimpleNumber(node, ctx);
  return located(value.value !== 0, value.location);
};

export const resolveTeamScoringMode = (
  node: OverrideEntryNode["value"]
): Located<TeamScoringMethod> => {
  if (node.kind !== OverrideValueKind.SIMPLE) {
    throw new LowerError(
      diagnosticMessages.expectedParameterType("team_scoring_method", ""),
      (node as { location: SourceCodeLocation }).location
    );
  }
  assertSyntaxKind(node.value, [SyntaxKind.KEYWORD]);
  const method = teamScoringMethod.parse(node.value.value);
  if (method === undefined) {
    throw new LowerError(
      diagnosticMessages.expectedParameterType(
        "team_scoring_method",
        node.value.value
      ),
      node.value.location
    );
  }
  return located(method, node.value.location);
};

export const applyBuiltinLockHide = (
  ir: IR,
  diagnostics: Diagnostics,
  optionName: string,
  modifiers: {
    hide: boolean;
    hideLocation?: SourceCodeLocation;
    lock: boolean;
    lockLocation?: SourceCodeLocation;
  },
  location: SourceCodeLocation
) => {
  if (!isBuiltInGameOptionName(optionName)) {
    return;
  }
  const flag = BUILTIN_LOCK_FLAG.get(optionName);
  if (flag === undefined) {
    return;
  }
  if (modifiers.lock) {
    setField(
      ir.locations,
      diagnostics,
      ir.gameVariant.baseVariantParametersLocked,
      flag,
      true,
      modifiers.lockLocation ?? location,
      optionName
    );
  } else {
    // `override` without `lock` clears a base-inherited lock.
    setField(
      ir.locations,
      diagnostics,
      ir.gameVariant.baseVariantParametersLocked,
      flag,
      false,
      location,
      optionName
    );
  }
  if (modifiers.hide) {
    setField(
      ir.locations,
      diagnostics,
      ir.gameVariant.baseVariantParametersHidden,
      flag,
      true,
      modifiers.hideLocation ?? location,
      optionName
    );
  }
};
