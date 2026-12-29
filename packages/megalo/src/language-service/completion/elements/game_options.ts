import {
  GameOptionEntryKind,
  type GameOptionsElementNode,
  OverrideValueKind,
} from "src/frontend/abstract-syntax-tree/elements/game_options";
import type { PlayerTraitOptionNode } from "src/frontend/abstract-syntax-tree/elements/game_options/player_traits";
import { SyntaxKind } from "src/frontend/abstract-syntax-tree/kinds";
import { teamScoringMethod } from "src/frontend/intermediate-representation/game/game_engine_default";
import {
  activeCamo,
  doubleJump,
  forcedChangeColor,
  motionTrackerMode,
  vehicleUsage,
  waypointVisibility,
} from "src/frontend/intermediate-representation/game/game_engine_player_traits";
import { loadoutPaletteType } from "src/frontend/intermediate-representation/game/megalogamengine/loadoutPaletteType";
import {
  BUILT_IN_GAME_OPTION_NAMES,
  isPlayerTraitsOverrideOption,
  PLAYER_TRAITS_OVERRIDE_OPTIONS,
} from "src/frontend/language-configuration/omni/game_options";
import { TokenKind } from "src/frontend/tokens";
import {
  focusNamedPropertyAllowingEmptyValue,
  isPastCompletedPropertyValue,
  isSameLineAs,
  type NamedPropertyLike,
} from "src/language-service/completion/elements/property";
import {
  suggestEntryKeywords,
  suggestGrenadeCount,
  tokensSince,
  wordsBefore,
} from "src/language-service/completion/elements/words";
import {
  ObjectListType,
  ParameterType,
  SymbolKind,
  snippetTabstop,
  suggestConstantFlag,
  suggestConstants,
  suggestEnum,
  suggestKeywords,
  suggestObjectList,
  suggestSymbolKind,
  suggestTyped,
  withBlockEndSnippet,
  withContinueCompletion,
} from "src/language-service/completion/helpers";
import type {
  CompletionItem,
  ElementCompletionContext,
} from "src/language-service/completion/types";
import {
  OPTION_VERSIONS,
  supportedNames,
  TRAIT_VERSIONS,
} from "src/language-service/completion/version-support";

const BODY_KEYWORDS = [
  "lock",
  "hide",
  "override",
  "option",
  "ranged_option",
  "player_traits",
  "end",
] as const;

/** Nested `end`-closed entries inside `game_options`. */
const GAME_OPTIONS_BLOCK_KEYWORDS = new Set([
  "option",
  "ranged_option",
  "player_traits",
]);

const PLAYER_TRAIT_OPTION_NAMES = [
  "damage_resistance",
  "body_recharge",
  "shield_recharge",
  "vampirism",
  "headshot_immunity",
  "body_multiplier",
  "shield_multiplier",
  "assassination_immunity",
  "damage_modifier",
  "melee_damage_modifier",
  "initial_primary_weapon",
  "initial_secondary_weapon",
  "initial_equipment",
  "initial_grenades",
  "recharging_grenades",
  "infinite_ammo",
  "bottomless_clip",
  "weapon_pickup",
  "drop_equipment",
  "infinite_equipment",
  "speed",
  "gravity",
  "vehicle_usage",
  "jump_modifier",
  "sprinting",
  "double_jump",
  "equipment_usage",
  "active_camo",
  "waypoint",
  "gamertag_visibility",
  "color",
  "tracker_mode",
  "tracker_range",
] as const;

const OBJECT_LIST_SENTINELS = ["none", "default", "random"] as const;
const EQUIPMENT_USAGE_KEYWORDS = ["on", "enabled", "off", "disabled"] as const;

const PLAYER_TRAIT_VALUE_BY_OPTION: Record<string, readonly string[]> = {
  damage_resistance: ["invulnerable"],
  damage_modifier: ["fatality"],
  melee_damage_modifier: ["fatality"],
  initial_primary_weapon: OBJECT_LIST_SENTINELS,
  initial_secondary_weapon: OBJECT_LIST_SENTINELS,
  initial_equipment: OBJECT_LIST_SENTINELS,
  sprinting: ["true", "false"],
  double_jump: ["disabled", "enabled", "triple"],
  equipment_usage: EQUIPMENT_USAGE_KEYWORDS,
};

/** Traits lowered with `lowerBooleanParam`. */
const BOOLEAN_TRAITS = new Set([
  "headshot_immunity",
  "assassination_immunity",
  "recharging_grenades",
  "infinite_ammo",
  "bottomless_clip",
  "weapon_pickup",
  "drop_equipment",
  "infinite_equipment",
]);

const MODIFIERS = new Set(["lock", "hide"]);

const OVERRIDE_NAMES = [
  ...BUILT_IN_GAME_OPTION_NAMES,
  ...PLAYER_TRAITS_OVERRIDE_OPTIONS,
  "loadout_palette",
] as const;

const suggestOverrideNames = (
  ctx: ElementCompletionContext
): CompletionItem[] =>
  suggestKeywords(
    ctx,
    supportedNames(OVERRIDE_NAMES, OPTION_VERSIONS, ctx.snapshot.version),
    "enumMember"
  ).map((entry) =>
    isPlayerTraitsOverrideOption(entry.label)
      ? withBlockEndSnippet(entry)
      : withContinueCompletion(entry)
  );

const completeSimpleOverrideValue = (
  ctx: ElementCompletionContext,
  optionName: string | undefined
): CompletionItem[] => {
  if (optionName === "weapon_set") {
    return [
      ...suggestKeywords(ctx, OBJECT_LIST_SENTINELS, "enumMember"),
      ...suggestObjectList(ctx, ObjectListType.WeaponSets),
    ];
  }
  if (optionName === "vehicle_set") {
    return [
      ...suggestKeywords(ctx, OBJECT_LIST_SENTINELS, "enumMember"),
      ...suggestObjectList(ctx, ObjectListType.VehicleSets),
    ];
  }
  if (optionName === "team_scoring_mode") {
    return suggestEnum(ctx, teamScoringMethod);
  }
  return suggestConstantFlag(ctx);
};

/** `none` marks an unset slot; an override has to name a tier. */
const suggestPaletteTiers = (ctx: ElementCompletionContext): CompletionItem[] =>
  suggestEnum(ctx, loadoutPaletteType)
    .filter((entry) => entry.label !== "none")
    .map(withContinueCompletion);

const sameLineAfter = (
  ctx: ElementCompletionContext,
  property: NamedPropertyLike
): boolean => isSameLineAs(ctx.snapshot, ctx.offset, property.location);

const completeTraitValue = (
  ctx: ElementCompletionContext,
  key: string
): CompletionItem[] => {
  switch (key) {
    case "initial_primary_weapon":
    case "initial_secondary_weapon":
      return [
        ...suggestKeywords(ctx, OBJECT_LIST_SENTINELS, "enumMember"),
        ...suggestObjectList(ctx, ObjectListType.Weapons),
      ];
    case "initial_equipment":
      return [
        ...suggestKeywords(ctx, OBJECT_LIST_SENTINELS, "enumMember"),
        ...suggestObjectList(ctx, ObjectListType.Equipment),
      ];
    case "initial_grenades":
      return suggestGrenadeCount(ctx);
    case "sprinting":
      return suggestKeywords(ctx, ["true", "false"], "enumMember");
    case "double_jump":
      return suggestEnum(ctx, doubleJump);
    case "vehicle_usage":
      return suggestEnum(ctx, vehicleUsage);
    case "active_camo":
      return suggestEnum(ctx, activeCamo);
    case "waypoint":
    case "gamertag_visibility":
      return suggestEnum(ctx, waypointVisibility);
    case "color":
      return suggestEnum(ctx, forcedChangeColor);
    case "tracker_mode":
      return suggestEnum(ctx, motionTrackerMode);
    default: {
      const closed = PLAYER_TRAIT_VALUE_BY_OPTION[key];
      if (closed !== undefined) {
        return suggestKeywords(ctx, closed, "enumMember");
      }
      return BOOLEAN_TRAITS.has(key)
        ? suggestConstantFlag(ctx)
        : suggestConstants(ctx);
    }
  }
};

const completeTraitOptions = (
  ctx: ElementCompletionContext,
  options: readonly PlayerTraitOptionNode[]
): CompletionItem[] => {
  if (wordsBefore(ctx)[0] === "initial_grenades") {
    return suggestGrenadeCount(ctx);
  }
  const focus = focusNamedPropertyAllowingEmptyValue(
    options,
    ctx.offset,
    (property) => sameLineAfter(ctx, property)
  );
  if (focus?.kind === "value") {
    return completeTraitValue(ctx, focus.key);
  }
  if (
    isPastCompletedPropertyValue(options, ctx.offset, (property) =>
      sameLineAfter(ctx, property)
    )
  ) {
    return [];
  }
  return suggestEntryKeywords(
    ctx,
    [
      ...supportedNames(
        PLAYER_TRAIT_OPTION_NAMES,
        TRAIT_VERSIONS,
        ctx.snapshot.version
      ),
      "end",
    ],
    "property"
  );
};

const offsetIn = (
  location: { start: { localOffset: number }; end: { localOffset: number } },
  offset: number
): boolean =>
  offset >= location.start.localOffset && offset <= location.end.localOffset;

interface OpenDeclaration {
  keyword: string;
  /** Words after the keyword, before the one being typed. */
  words: string[];
}

/** The `option` / `ranged_option` / `player_traits` the cursor is inside. */
const openDeclaration = (
  ctx: ElementCompletionContext,
  element: GameOptionsElementNode
): OpenDeclaration | undefined => {
  let open: OpenDeclaration | undefined;
  const start = element.keywordLocation.end.localOffset;
  for (const token of tokensSince(ctx, start)) {
    if (open === undefined) {
      if (
        token.kind === TokenKind.Identifier &&
        GAME_OPTIONS_BLOCK_KEYWORDS.has(token.value)
      ) {
        open = { keyword: token.value, words: [] };
      }
      continue;
    }
    if (token.kind === TokenKind.Identifier && token.value === "end") {
      open = undefined;
      continue;
    }
    if (
      open.words.length === 0 &&
      token.kind !== TokenKind.Identifier &&
      open.keyword !== "ranged_option"
    ) {
      // `option "Name" <value>` and `player_traits "Name"` change an inherited
      // entry, and only the traits form has a body.
      open = undefined;
      continue;
    }
    open.words.push(token.value);
  }
  return open;
};

/** Name, label and description, then what the kind of entry holds. */
const completeDeclaration = (
  ctx: ElementCompletionContext,
  element: GameOptionsElementNode,
  { keyword, words }: OpenDeclaration
): CompletionItem[] => {
  const slot = words.length;
  if (slot === 0) {
    return [];
  }
  if (slot <= 2) {
    return suggestTyped(ctx, ParameterType.String);
  }
  if (keyword === "player_traits") {
    const entry = element.entries.find(
      (candidate) =>
        candidate.kind === GameOptionEntryKind.PLAYER_TRAITS &&
        offsetIn(candidate.location, ctx.offset)
    );
    return completeTraitOptions(
      ctx,
      entry?.kind === GameOptionEntryKind.PLAYER_TRAITS ? entry.options : []
    );
  }
  if (slot === 3) {
    return suggestConstantFlag(ctx);
  }
  if (keyword === "ranged_option") {
    return slot <= 5
      ? suggestConstants(ctx)
      : suggestKeywords(ctx, ["end"], "keyword");
  }
  // `<value> <label> <description>`, repeated.
  if ((slot - 4) % 3 !== 0) {
    return suggestTyped(ctx, ParameterType.String);
  }
  return [
    ...suggestConstantFlag(ctx),
    ...suggestEntryKeywords(ctx, ["end"], "keyword"),
  ];
};

export const completeGameOptions = (
  ctx: ElementCompletionContext
): CompletionItem[] => {
  const element = ctx.element as GameOptionsElementNode;

  const declaration = openDeclaration(ctx, element);
  if (declaration !== undefined) {
    return completeDeclaration(ctx, element, declaration);
  }

  for (const entry of element.entries) {
    if (!offsetIn(entry.location, ctx.offset)) {
      continue;
    }

    if (
      entry.kind === GameOptionEntryKind.PLAYER_TRAITS ||
      entry.kind === GameOptionEntryKind.PLAYER_TRAITS_OVERRIDE
    ) {
      return completeTraitOptions(ctx, entry.options);
    }

    if (entry.kind === GameOptionEntryKind.OVERRIDE) {
      if (
        entry.name.kind !== SyntaxKind.INVALID &&
        offsetIn(entry.name.location, ctx.offset)
      ) {
        return suggestOverrideNames(ctx);
      }

      if (
        entry.value.kind === OverrideValueKind.NESTED &&
        offsetIn(entry.value.body.location, ctx.offset)
      ) {
        return completeTraitOptions(ctx, entry.value.body.options);
      }

      if (entry.value.kind === OverrideValueKind.LOADOUT_PALETTE) {
        const { tier, palette } = entry.value;
        const paletteOptions = {
          // Forward refs are valid for declared loadout_palette names.
          ignoreVisibility: true,
          // Keep siblings visible while replacing an existing palette token.
          replacingToken: true,
        } as const;
        // Prefer the tier slot when both missing spans overlap after the name.
        if (!("kind" in tier) && offsetIn(tier.location, ctx.offset)) {
          return suggestPaletteTiers(ctx);
        }
        if (
          "kind" in tier &&
          tier.kind === SyntaxKind.INVALID &&
          ctx.offset > entry.name.location.end.localOffset &&
          isSameLineAs(ctx.snapshot, ctx.offset, entry.name.location)
        ) {
          return suggestPaletteTiers(ctx);
        }
        if (!("kind" in palette) && offsetIn(palette.location, ctx.offset)) {
          return suggestSymbolKind(
            ctx,
            SymbolKind.LoadoutPalette,
            paletteOptions
          );
        }
        if (
          ctx.offset > entry.name.location.end.localOffset &&
          isSameLineAs(ctx.snapshot, ctx.offset, entry.name.location)
        ) {
          // After a completed tier (or when the palette token is missing),
          // offer declared loadout palettes — not tier enum names again.
          if (!("kind" in tier) && ctx.offset > tier.location.end.localOffset) {
            return suggestSymbolKind(
              ctx,
              SymbolKind.LoadoutPalette,
              paletteOptions
            );
          }
          if ("kind" in palette && palette.kind === SyntaxKind.INVALID) {
            return suggestSymbolKind(
              ctx,
              SymbolKind.LoadoutPalette,
              paletteOptions
            );
          }
          return suggestPaletteTiers(ctx);
        }
      }

      const optionName =
        entry.name.kind === SyntaxKind.REFERENCE
          ? entry.name.identifier
          : undefined;

      if (
        entry.value.kind === OverrideValueKind.SIMPLE &&
        offsetIn(entry.value.value.location, ctx.offset)
      ) {
        return completeSimpleOverrideValue(ctx, optionName);
      }

      // Missing value (`override weapon_set |`) or caret in the gap after the
      // option name — offer value members, not another override name list.
      if (
        entry.name.kind === SyntaxKind.REFERENCE &&
        ctx.offset > entry.name.location.end.localOffset &&
        isSameLineAs(ctx.snapshot, ctx.offset, entry.name.location)
      ) {
        if (
          entry.value.kind === OverrideValueKind.SIMPLE &&
          ctx.offset > entry.value.value.location.end.localOffset
        ) {
          return [];
        }
        if (
          entry.value.kind === SyntaxKind.INVALID ||
          entry.value.kind === OverrideValueKind.SIMPLE
        ) {
          return completeSimpleOverrideValue(ctx, optionName);
        }
      }

      if (
        ctx.offset > entry.keywordLocation.end.localOffset &&
        (entry.name.kind === SyntaxKind.INVALID ||
          ctx.offset <= entry.name.location.end.localOffset)
      ) {
        return suggestOverrideNames(ctx);
      }
    }
  }

  // `lock` / `hide` go in front of an entry.
  const words = wordsBefore(ctx);
  if (!words.every((word) => MODIFIERS.has(word))) {
    return [];
  }
  const keywords = BODY_KEYWORDS.filter(
    (keyword) =>
      words.length === 0 || (keyword !== "end" && !words.includes(keyword))
  );
  return suggestKeywords(ctx, keywords, "keyword").map((entry) => {
    if (GAME_OPTIONS_BLOCK_KEYWORDS.has(entry.label)) {
      return withBlockEndSnippet(entry, snippetTabstop(1, "name"));
    }
    if (entry.label === "end") {
      return entry;
    }
    // lock / hide / override take a following name (or nested body).
    return withContinueCompletion(entry);
  });
};
