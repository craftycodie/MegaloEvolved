import {
  type Limits,
  type VariableLimits,
  VersionConfiguration,
} from "src/backend/version-configuration/version_configuration";
import { ActionType } from "src/frontend/intermediate-representation/game/megalogamengine/megalogamengine_actions";
import { VariableScope, VariableType } from "src/frontend/symbol-table";

export class VersionConfiguration106 extends VersionConfiguration {
  private static readonly PREGAME_ACTIONS: readonly ActionType[] = [
    ActionType.set,
    ActionType.for_each,
  ];

  // Unconfirmed: assumed the same as 107-mcc for the actions both have.
  private static readonly LOCAL_TRIGGER_ACTIONS: readonly ActionType[] = [
    ActionType.set,
    ActionType.hud_post_message,
    ActionType.print_variable,
    ActionType.get_player_holding_object,
    ActionType.for_each,
    ActionType.random,
    ActionType.object_get_orientation,
    ActionType.object_get_velocity,
    ActionType.player_get_place,
    ActionType.team_get_place,
    ActionType.player_get_vehicle,
    ActionType.hud_widget_set_visibility,
    ActionType.play_sound,
    ActionType.object_get_shield,
    ActionType.object_get_health,
    ActionType.player_get_fireteam_index,
    ActionType.object_get_distance,
    ActionType.device_get_power,
    ActionType.device_get_position,
    ActionType.saved_film_insert_marker,
    ActionType.player_get_equipment,
    ActionType.debug_force_player_view_count,
    ActionType.player_pick_up_weapon,
    ActionType.object_set_orientation,
    ActionType.object_face_object,
    ActionType.biped_give_weapon,
    ActionType.biped_drop_weapon,
    ActionType.set_scenario_interpolator_state,
    ActionType.game_grief_record_custom_penalty,
  ];

  /** Reach object list tables under `object_lists/`. */
  private static readonly OBJECT_LIST_NAMES: readonly string[] = [
    "objects.txt",
    "weapons.txt",
    "vehicles.txt",
    "equipment.txt",
    "grenades.txt",
    "incidents.txt",
    "loadouts.txt",
    "hud_widget_icons.txt",
    "weapon_sets.txt",
    "vehicle_sets.txt",
    "strings.txt",
  ];

  private static readonly VARIABLE_LIMITS: VariableLimits = {
    [VariableScope.Global]: {
      [VariableType.Number]: 12,
      [VariableType.Timer]: 8,
      [VariableType.Team]: 8,
      [VariableType.Player]: 8,
      [VariableType.Object]: 16,
    },
    [VariableScope.Team]: {
      [VariableType.Number]: 8,
      [VariableType.Timer]: 4,
      [VariableType.Team]: 4,
      [VariableType.Player]: 4,
      [VariableType.Object]: 6,
    },
    [VariableScope.Player]: {
      [VariableType.Number]: 8,
      [VariableType.Timer]: 4,
      [VariableType.Team]: 4,
      [VariableType.Player]: 4,
      [VariableType.Object]: 4,
    },
    [VariableScope.Object]: {
      [VariableType.Number]: 8,
      [VariableType.Timer]: 4,
      [VariableType.Team]: 2,
      [VariableType.Player]: 4,
      [VariableType.Object]: 4,
    },
    // 360 Release / TU1 have no dedicated temporary pool — temps always spill to globals.
    [VariableScope.Temporary]: {
      [VariableType.Number]: 0,
      [VariableType.Object]: 0,
      [VariableType.Team]: 0,
      [VariableType.Player]: 0,
    },
  };

  public get limits(): Limits {
    return {
      variables: VersionConfiguration106.VARIABLE_LIMITS,
      objectsUsed: 2048,
      triggers: 320,
      conditions: 512,
      dynamicStringTokens: 2,
      actions: 1024,
      userDefinedOptions: 16,
      gameOptions: {
        // MegaloEdit refuses option values outside [-500, 500]; the field holds 10 bits.
        optionValueRange: { min: -500, max: 500 },
        optionValues: 8,
        // MegaloEdit and the engine refuse durations over 120; the field holds 7 bits.
        powerupDurationSeconds: 120,
        // From the Reach 360 engine setters.
        // The engine's setters reset values outside these ranges to the default.
        overrideRanges: {
          round_time_limit: { min: 0, max: 60, default: 8 },
          round_count: { min: 0, max: 31, default: 1 },
          early_victory_win_count: { min: 0, max: 5, default: 2 },
          lives_per_round: { min: 0, max: 50, default: 0 },
          team_lives_per_round: { min: 0, max: 100, default: 0 },
          respawn_time: { min: 0, max: 255, default: 5 },
          suicide_respawn_penalty: { min: 0, max: 240, default: 5 },
          betrayal_respawn_penalty: { min: 0, max: 240, default: 5 },
          respawn_time_growth: { min: 0, max: 15, default: 0 },
          loadout_selection_time: { min: 0, max: 15, default: 10 },
          respawn_traits_duration: { min: 0, max: 60, default: 5 },
        },
      },
      // Stored as icon + 1 in 5 bits: -1 (none) to 30.
      engineIcons: 31,
      encodedSize: 0x5000,
      strings: 112,
      stringBytes: 0x4c00,
      hudWidgets: 4,
      gameStatistics: 4,
      objectFilters: 16,
      loadouts: 32,
      loadoutPalettes: 16,
      loadoutsPerPalette: 5,
      // Requisition was cut before Reach shipped; MCC does not use palettes.
      requisitionPalettes: 0,
      playerTraitSets: 16,
      teams: 8,
      mapPermissionExceptions: 32,
    };
  }

  public get objectListNames(): readonly string[] {
    return VersionConfiguration106.OBJECT_LIST_NAMES;
  }

  public get pregameActions(): readonly ActionType[] {
    return VersionConfiguration106.PREGAME_ACTIONS;
  }

  public get localTriggerActions(): readonly ActionType[] {
    return VersionConfiguration106.LOCAL_TRIGGER_ACTIONS;
  }
}
