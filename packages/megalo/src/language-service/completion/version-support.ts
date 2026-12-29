import type { SupportedMegaloVersion } from "src/version";

interface VersionRange {
  from?: number;
  /** First version that no longer has it. */
  until?: number;
}

type VersionTable = Readonly<Record<string, VersionRange>>;

const RELEASE = { from: 106 } as const;
const TITLE_UPDATE = { from: 107 } as const;

/*
 * Names only some versions can encode. The compiler reports the rest as not
 * supported when it writes the variant, so they are listed here for completion;
 * `version-completion.test.ts` compiles what is offered to keep them in step.
 */

export const ELEMENT_VERSIONS: VersionTable = {
  map_permissions: RELEASE,
  player_rating: RELEASE,
  requisition_palette: { until: 106 },
};

export const OPTION_VERSIONS: VersionTable = {
  fire_teams_enabled: RELEASE,
  perfection_enabled: RELEASE,
  tu1_always_spillover_damage: TITLE_UPDATE,
  tu1_armor_lock_stickies_remain: TITLE_UPDATE,
  tu1_attached_damage_bypass_shields: TITLE_UPDATE,
  tu1_active_camo_override_energy_curve: TITLE_UPDATE,
  tu1_sword_gun_clang_kills: TITLE_UPDATE,
  tu1_magnum_is_automatic: TITLE_UPDATE,
  tu1_headshot_weapon_reticule_bloom_multiplier: TITLE_UPDATE,
  tu1_armor_lock_damage_to_energy_transfer: TITLE_UPDATE,
  tu1_armor_lock_damage_to_energy_cap: TITLE_UPDATE,
  tu1_active_camo_override_energy_curve_min: TITLE_UPDATE,
  tu1_active_camo_override_energy_curve_max: TITLE_UPDATE,
  tu1_magnum_damage_multiplier: TITLE_UPDATE,
  tu1_magnum_fire_recovery_time_multiplier: TITLE_UPDATE,
};

export const TRAIT_VERSIONS: VersionTable = {
  body_recharge: { from: 73 },
  body_multiplier: { from: 73 },
  sprinting: { until: 106 },
};

export const TEAM_VERSIONS: VersionTable = {
  fireteam_count: { from: 73 },
};

/** The names that `version` has; names missing from the table are in all. */
export const supportedNames = (
  names: readonly string[],
  table: VersionTable,
  { version }: SupportedMegaloVersion
): string[] =>
  names.filter((name) => {
    const range = Object.hasOwn(table, name) ? table[name] : undefined;
    return (
      version >= (range?.from ?? 0) &&
      version < (range?.until ?? Number.POSITIVE_INFINITY)
    );
  });
