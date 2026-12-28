import type { ActionType } from "src/frontend/intermediate-representation/game/megalogamengine/megalogamengine_actions";
import type { VariableScope, VariableType } from "src/frontend/symbol-table";

export type VariableLimits = Record<
  VariableScope,
  Partial<Record<VariableType, number>>
>;

/**
 * Compile-time resource caps for a Megalo version.
 * Use `0` for resources that do not exist / are unused on that build so UIs can hide them.
 */
/** Value bounds for `game_options` entries. */
export interface GameOptionLimits {
  /** Inclusive range for every user-defined option value. */
  optionValueRange: { max: number; min: number };
  /** Max values in one discrete `option`. */
  optionValues: number;
  /**
   * Inclusive range of built-in overrides the engine validates, by override
   * name, with the default the engine falls back to.
   */
  overrideRanges: Readonly<
    Partial<Record<string, { default: number; max: number; min: number }>>
  >;
  /** Max red/blue/yellow powerup duration override, in seconds. */
  powerupDurationSeconds: number;
}

export interface Limits {
  actions: number;
  conditions: number;

  dynamicStringTokens: number;
  /** Encoded variant bitstream size (bytes). */
  encodedSize: number;
  /** `engine_data icon` takes -1 (none) up to this count, exclusive. */
  engineIcons: number;
  gameOptions: GameOptionLimits;
  gameStatistics: number;
  hudWidgets: number;
  loadoutPalettes: number;
  loadouts: number;
  /** Loadout slots in one palette (`item` lines in a `loadout_palette`). */
  loadoutsPerPalette: number;
  mapPermissionExceptions: number;
  objectFilters: number;
  objectsUsed: number;
  playerTraitSets: number;
  /** Set to 0 when requisition is unused/deprecated (e.g. Reach MCC). */
  requisitionPalettes: number;
  stringBytes: number;
  strings: number;
  teams: number;
  triggers: number;
  userDefinedOptions: number;
  variables: VariableLimits;
}

export abstract class VersionConfiguration {
  public abstract get limits(): Limits;
  public abstract get objectListNames(): readonly string[];
  public abstract get pregameActions(): readonly ActionType[];
  public abstract get localTriggerActions(): readonly ActionType[];
}
