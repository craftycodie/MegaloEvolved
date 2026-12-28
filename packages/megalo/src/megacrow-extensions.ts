// Toggles for things MegaCrow adds that are not in MegaloEdit.
export interface MegacrowExtensions {
  /**
   * When a `base "….mglo"` cannot be read, compile a sibling `.txt` just-in-time
   * instead of failing. MegaloEdit always requires the compiled `.mglo`.
   */
  compileMissingBaseFromSource: boolean;
  // Solve Megalo Headache #3
  coopSpawningWaypointIcon: boolean;
  /**
   * Expose `double_jump` player-trait option (disabled | enabled | triple).
   * Present on the Reach wire but not in MegaloEdit.
   */
  doubleJump: boolean;
  /**
   * Seed undocumented builtin string `megacrow_version` with the MegaCrow build string.
   */
  megacrowVersionString: boolean;
  /**
   * Read a string's replacement tokens from its first declared language when
   * it has no english text. MegaloEdit only reads english, so it treats such a
   * string as having no tokens. Off: a used string like this is an error.
   * On: a warning.
   */
  nonEnglishStringTokens: boolean;
  // Built-in gametypes are not labelled built-in.
  notBuiltIn: boolean;
  /**
   * Error when a new declaration reuses an identifier already in scope
   * (Megalo Headache #1). Left off for now — we may revisit it.
   */
  preventShadowing: boolean;
  /**
   * Error when a declaration is named after a language keyword (`end`, `action`, …).
   */
  reservedKeywords: boolean;
  /**
   * The engine resets a built-in override outside its range (such as
   * `round_count 1000`) to the default, and MegaloEdit writes that default
   * without a word. Off: a warning, and the default is written, as MegaloEdit
   * does. On: an error.
   */
  strictOverrideRanges: boolean;
  /**
   * Megalo Headache #4: the engine always networks team variables, so `local`
   * and `networked_high` have no effect on them. On: declaring one is an
   * error. Off: a warning (MegaloEdit accepts it).
   */
  strictTeamVariableNetworking: boolean;
  /**
   * Accept legacy syntax MegaloEdit rejects (e.g. `text` prefix on hud_widgets)
   * as a warning instead of an error on version 106+.
   */
  supportLegacySyntax: boolean;
  // Solve Megalo Headache #2
  targetTeam: boolean;
  /**
   * Allow every comparison on timers (`==`, `!=`, `<=`, `>=`) and a timer
   * on the right. The engine compares the timer's whole displayed seconds.
   * MegaloEdit only takes `<` and `>` with the timer on the left.
   */
  timerComparisons: boolean;
}

export const DEFAULT_MEGACROW_EXTENSIONS: MegacrowExtensions = {
  targetTeam: false,
  coopSpawningWaypointIcon: false,
  doubleJump: false,
  notBuiltIn: false,
  compileMissingBaseFromSource: false,
  megacrowVersionString: false,
  nonEnglishStringTokens: false,
  preventShadowing: false,
  reservedKeywords: false,
  strictTeamVariableNetworking: false,
  strictOverrideRanges: false,
  supportLegacySyntax: false,
  timerComparisons: false,
};

/** IDE / LSP: enable MegaCrow extensions. `preventShadowing` stays off. */
export const ALL_MEGACROW_EXTENSIONS: MegacrowExtensions = {
  targetTeam: true,
  coopSpawningWaypointIcon: true,
  doubleJump: true,
  notBuiltIn: true,
  compileMissingBaseFromSource: true,
  megacrowVersionString: true,
  nonEnglishStringTokens: true,
  preventShadowing: false,
  reservedKeywords: true,
  strictTeamVariableNetworking: true,
  strictOverrideRanges: true,
  supportLegacySyntax: true,
  timerComparisons: true,
};

export const resolveMegacrowExtensions = (
  partial?: Partial<MegacrowExtensions>
): MegacrowExtensions => ({
  ...DEFAULT_MEGACROW_EXTENSIONS,
  ...partial,
});
