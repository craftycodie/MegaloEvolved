# game_options

<AvailabilityCard reach="yes" halo4="yes" h2a="yes">


</AvailabilityCard>

Lobby-facing options and engine overrides. Child elements control built-in engine settings, custom lobby options, and player trait presets.

```megalo
game_options
	override score_to_win_round 25
	override teams_enabled true
	override loadout_palette spartan_tier1 slayer_loadouts
end
```

## override

Sets a built-in engine option to a new default. Built-in options can vary by megalo version — see [Game options](/language/enums/game-options) for the full list.

```megalo
game_options
	override score_to_win_round 25
	override teams_enabled true
end
```

## lock override

Sets a default and prevents the lobby from changing it:

```megalo
game_options
	lock override teams_enabled true
end
```

## option

Declares a custom discrete-choice lobby option. After the option name come name/description string symbols, the default value, then value/label pairs:

```megalo
game_options
	option kill_points
		option_name_kill_points
		option_description_kill_points
		1
		-1 neg_points_1 ""
		0 points_0 ""
		1 points_1 ""
	end
end
```

The default must be one of the listed values.

## ranged_option

Declares a numeric lobby option with min/max bounds. It can use a block or a single-line form:

```megalo
game_options
	ranged_option float_time
		option_name_float_time
		option_description_float_time
		7
		3
		16
	end

	ranged_option kill_points option_name_kill_points option_description_kill_points 1 -10 10 end
end
```

The values are the default, the minimum, then the maximum. The minimum can't be greater than the maximum, and the default must be in the range (inclusive).

## lock option and hide option

Pin or conceal an option while still declaring its full definition (used heavily in Invasion map variants):

```megalo
game_options
	lock option phase_2_objective
		option_name_phase_2_objective
		option_description_objective
		k_gametype_territories
		k_gametype_ctf option_ctf ""
	end

	hide option hidden_gametype
		option_hidden_gametype
		""
		0
		0 hidden_slayer ""
		1 hidden_classic ""
	end
end
```

## player_traits

Defines a named trait set selectable in the lobby. See [player_traits](/language/elements/game-options/player-traits).

## weapon_set and vehicle_set

Restrict weapons or vehicles using presets from [`weapon_sets.txt`](/language/object-lists#weapon_sets) and [`vehicle_sets.txt`](/language/object-lists#vehicle_sets). Accepts sentinel tokens or a named preset:

```megalo
game_options
	override weapon_set default
	override vehicle_set no_vehicles
end
```

See [Weapon Set](/language/enums/game-options/weapon-set) and [Vehicle Set](/language/enums/game-options/vehicle-set) for full preset tables.

## Limits

A script may declare at most **16** custom lobby options (`option` / `ranged_option`) and **16** player trait sets.

An `option` can list at most **8** values. Every option value, including a `ranged_option` default, minimum and maximum, must be in **[-500, 500]**.

A `ranged_option` takes exactly two values after its default: the minimum and the maximum. `red_powerup_duration`, `blue_powerup_duration` and `yellow_powerup_duration` overrides must be in **[0, 120]** seconds.

The engine also checks these overrides and silently resets a value outside its range to the default; MegaCrow reports it as an error. Ranges on Reach MCC (107-mcc) and, in brackets, on the Xbox 360 builds:

| Override | Range | Default |
|---|---|---|
| `round_time_limit` | 0–59 (0–60) | 8 |
| `round_count` | 0–30 (0–31) | 1 |
| `early_victory_win_count` | 0–4 (0–5) | 2 |
| `lives_per_round` | 0–49 (0–50) | 0 |
| `team_lives_per_round` | 0–100 | 0 |
| `respawn_time` | 0–254 (0–255) | 5 |
| `suicide_respawn_penalty`, `betrayal_respawn_penalty` | 0–239 (0–240) | 5 |
| `respawn_time_growth` | 0–15 | 0 |
| `loadout_selection_time` | 0–15 | 10 |
| `respawn_traits_duration` | 0–59 (0–60) | 5 |

## Base-derived scripts

`game_options` can appear in [base-derived scripts](/language/base-files) to override inherited options. See [Base files — Retuning options](/language/base-files#retuning-options).

## See also

- [player_traits](/language/elements/game-options/player-traits)
