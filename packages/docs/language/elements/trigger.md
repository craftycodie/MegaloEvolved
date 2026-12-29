# trigger

<AvailabilityCard reach="yes" halo4="yes" h2a="yes">


</AvailabilityCard>

The core executable element. Each trigger is an event handler: the engine evaluates its conditions, and if they all pass, it executes the trigger's actions. When any condition fails, execution **halts** for the current evaluation — subsequent conditions and actions in the same trigger are skipped.

Compile-time limits including trigger count are listed under **Limits** on each [megalo version page](/versions/) — for example [49](/versions/49/#limits), [73](/versions/73/#limits), [107](/versions/107/#limits), or [107 (MCC)](/versions/107-mcc/#limits). `trigger` is **full-script-only** — it cannot be added in [base-derived scripts](/language/base-files).

## Syntax

```
trigger <kind>
	[<conditions and actions>]
end
```

- **kind** — determines the execution context (see [Trigger kinds](#trigger-kinds))

```megalo
trigger initialization
	; runs once when the variant loads
end

trigger player
	condition player_died current_player enemy
	action set_score add 1 player killing_player
end

trigger bro_spawn_location
	action object_set_invincibility current_object true
end
```

## Trigger kinds {#trigger-kinds}

The kind controls which context variables are available, how often the trigger runs, and how many a script may have.

| Kind | Context variables | Runs… | Per script |
|------|-----------------|-------|-------|
| `general` | (none) | Once per tick, globally | Any number |
| `player` | `current_player` | Once per player, per tick | Any number |
| `random_player` | `current_player` | Once per tick, for a random player | Any number |
| `team` | `current_team` | Once per team, per tick | Any number |
| `object` | `current_object` | Once per object, per tick | Any number |
| [`<map_object name>`](#object-filter-triggers) | `current_object` | Once per matching object, per tick | Any number |
| `initialization` | (none) | Once when the variant loads | **One** |
| `local_initialization` | (none) | Once per machine at load | **One** |
| `host_migration` | (none) | After host migration | **One** |
| `double_migration` | (none) | After double host migration ([106](/versions/106/) and later) | **One** |
| `object_death` | `object_death_*` | When an object is destroyed | **One** |
| `local` | (none) | On every machine, including clients ([restricted](#local-triggers)) | **One** |
| `pregame` | (none) | During lobby / pre-game phase ([restricted](#pregame-triggers)) | **One** |

In an `object_death` trigger, `object_death_*` stands for `object_death_dead_object`, `object_death_killing_object`, `object_death_killing_player` and `object_death_damage_type`.

Using a context variable outside its kind of trigger is a compile error. `for_each player`, `for_each team` and `for_each object` provide the same variables as the matching trigger kind.

### One per script {#one-per-script}

A script can have at most one each of `initialization`, `local_initialization`, `host_migration`, `double_migration`, `object_death`, `local` and `pregame`. The engine stores a single index for each of these kinds, so a second one would never run. The compiler reports it instead:

```
Limit of 1 local trigger per game engine
```

Put everything for that event in the one trigger, using [`begin`](/language/elements/begin) blocks (MCC) or `for_each general` to keep conditions separate.

### Object-filter triggers

When the trigger kind is a [`map_object`](/language/elements/map-object) label name, the trigger runs once per matching object on the map, with `current_object` set to that object:

```megalo
map_object invasion_respawn_phase_1
	label "inv_res_p1"
end

trigger invasion_respawn_phase_1
	action set_respawn_filter current_object no_one
	action object_set_invincibility current_object true
end
```

This is equivalent to an `object`-kind trigger filtered to objects matching that label or type.

## Action scope

Inside `trigger` blocks and `action for_each` sub-triggers, the body is an **action scope**. Only these keywords are valid:

| Element | Purpose |
|---------|---------|
| `condition` | A predicate; halts the block if false |
| `or` | Chains the previous and next condition with logical OR |
| `action` | An imperative statement |
| `temporary` | Declares a temporary variable for this block |
| [`begin`](/language/elements/begin) | Opens an explicit sub-block (rare) |
| `end` | Closes the current scope or sub-block |

```megalo
trigger player
	condition player_died current_player enemy or
	condition if current_player.is_leader equal_to true
	action set_score add 1 player killing_player
end
```

**`or` chaining** — `or` must appear immediately after a `condition`, and must be followed by another `condition`. Only conditions can follow `or`; actions or other keywords produce a compile error.

**Capacity** — A script may contain at most **512** conditions and **1024** actions across all triggers.

**Restricted triggers** — `local` and `pregame` triggers only allow some actions and variables. See [Local triggers](#local-triggers) and [Pregame triggers](#pregame-triggers).

**`begin` / `end`** — Explicit sub-blocks implement if/elseif-style branching. See [begin](/language/elements/begin).

## Execution model

Triggers execute in the order they are defined in the script, on the same tick. For `player`, `team`, and `object` triggers, the engine iterates over every instance and runs the trigger body once per instance.

Within a trigger, conditions and actions are evaluated **top to bottom**:

1. Each `condition` is tested in order.
2. If a condition evaluates to **false**, the trigger **halts** — remaining conditions and actions are skipped for this evaluation.
3. If all conditions pass (or there are no conditions), actions run in order.

Actions can appear before conditions. Conditions after an action still halt the trigger if they fail — actions that already ran are not undone.

```megalo
trigger player
	action timer_set_rate current_player.game_start_vo 1

	condition if current_player.heard_game_start == 0
	condition timer_expired current_player.game_start_vo

	action submit_incident game_start_slayer player current_player player none
	action set current_player.heard_game_start = 1
end
```

## for_each sub-triggers {#for_each-sub-triggers}

The `action for_each` statement embeds a nested trigger body that runs once per target:

```megalo
action for_each player
	condition if current_player.team equal_to attackers
	action set current_player.fireteam set_to 0
end

action for_each invasion_objective
	condition if current_object.user_data equal_to k_territory_id_main_switch
	action navpoint_set_visible current_object everyone
end
```

| Target | Iterates over… |
|--------|---------------|
| `player` | Every player |
| `team` | Every team |
| `object` | Every object |
| `general` | Runs once (no iteration) |
| `<map_object label>` | Every object matching that filter |

Inside a `for_each` block, conditions that evaluate to false **skip the current iteration** (like `continue` in C) rather than halting the entire trigger.

```megalo
action for_each invasion_objective
	temporary object buy_zone current_object

	action for_each player
		condition object_in_area current_player current_object
		action set total_in_area add 1
	end
end
```

## Temporary variables

Temporary variables can be declared at the top of a trigger or inside a `for_each` or `begin` block:

```megalo
trigger player
	temporary number temp 0
	temporary object my_body current_player

	condition player_died current_player enemy
	temporary player killer none
	action player_death_get_killing_player current_player killer
end
```

See [Variable model — Temporary variables](/language/variable-model#temporary-variables).

## Local triggers {#local-triggers}

A `local` trigger runs on every machine, not just the host. It can read any game state, but it can't change anything the host is responsible for. These rules also apply inside nested `begin` and `for_each` blocks.

<DocsBlock type="warning" title="Networked variables can't be updated in local triggers">

A `local` trigger can read `networked` and `networked_high` variables, but writing to one is a compile error. Only variables declared `local` and temporaries can be updated.

</DocsBlock>

**Actions** — only the actions below are allowed. Anything else, such as `set_score`, `create_object` or `timer_reset`, is a compile error.

| Megalo version | Allowed actions |
|------|------|
| All versions | [`device_get_position`](/language/actions/device-get-position), [`device_get_power`](/language/actions/device-get-power), [`for_each`](/language/actions/for-each), [`get_player_holding_object`](/language/actions/get-player-holding-object), [`hud_post_message`](/language/actions/hud-post-message), [`hud_widget_set_visibility`](/language/actions/hud-widget-set-visibility), [`object_get_distance`](/language/actions/object-get-distance), [`object_get_orientation`](/language/actions/object-get-orientation), [`object_get_shield`](/language/actions/object-get-shield), [`object_get_velocity`](/language/actions/object-get-velocity), [`play_sound`](/language/actions/play-sound), [`player_get_fireteam_index`](/language/actions/player-get-fireteam-index), [`player_get_place`](/language/actions/player-get-place), [`player_get_vehicle`](/language/actions/player-get-vehicle), [`print_variable`](/language/actions/print-variable), [`random`](/language/actions/random), [`saved_film_insert_marker`](/language/actions/saved-film-insert-marker), [`set`](/language/actions/set), [`team_get_place`](/language/actions/team-get-place) |
| [73](/versions/73/) and later | [`debug_force_player_view_count`](/language/actions/debug-force-player-view-count), [`object_get_health`](/language/actions/object-get-health), [`player_get_equipment`](/language/actions/player-get-equipment), [`player_pick_up_weapon`](/language/actions/player-pick-up-weapon) |
| [106](/versions/106/) and later | [`biped_drop_weapon`](/language/actions/biped-drop-weapon), [`biped_give_weapon`](/language/actions/biped-give-weapon), [`game_grief_record_custom_penalty`](/language/actions/game-grief-record-custom-penalty), [`object_face_object`](/language/actions/object-face-object), [`object_set_orientation`](/language/actions/object-set-orientation), [`set_scenario_interpolator_state`](/language/actions/set-scenario-interpolator-state) |
| [107 (MCC)](/versions/107-mcc/) only | [`begin`](/language/elements/begin), [`get_button_time`](/language/actions/get-button-time), [`hide_object`](/language/actions/hide-object), [`hs_function_call`](/language/actions/hs-function-call), [`set_player_respawn_vehicle`](/language/actions/set-player-respawn-vehicle), [`set_team_respawn_vehicle`](/language/actions/set-team-respawn-vehicle) |

The compiler doesn't check actions that only exist in pre-release builds, such as `give_weapon`.

**Writes** — the rule covers `set` and actions that output to a variable. Timers are [always networked](/language/variable-model#network-state), so they can only be read, as can built-ins such as `score`. Team variables also count as networked unless declared `temporary` ([Megalo Headache #4](/language/megalo-headaches#4-local-has-no-effect-on-team-variables)).

```megalo
variables player
	local number shield 0
end

trigger local
	action for_each player
		action object_get_shield current_player current_player.shield
	end
end
```

## Pregame triggers {#pregame-triggers}

A `pregame` trigger runs during the lobby phase, before the game starts. These rules also apply inside nested blocks.

<DocsBlock type="warning" title="Number variables can't be used in pregame triggers">

Using a number [variable](/language/elements/variables) here is a compile error, even a `local` one. Use literals, [`constants`](/language/elements/constants), script options, built-in game options or `symmetric_gametype` instead. Networked variables of any type can't be written either, as in [local triggers](#local-triggers).

</DocsBlock>

- **Actions** — only [`set`](/language/actions/set), [`for_each`](/language/actions/for-each) and, on [107 (MCC)](/versions/107-mcc/), [`begin`](/language/elements/begin).
- **`for_each`** — only `for_each general`. Iterating players, teams, objects or an object filter is an error.
- **Numbers** — only literals, `constants`, script options, built-in game options (such as `teams_enabled` or `score_to_win_round`) and `symmetric_gametype`. Member numbers such as `score`, and `round_index`, are not allowed.
- **`temporary`** — not allowed.
- **Writes** — the number to set is `symmetric_gametype`, which can only be written in a `pregame` trigger.

```megalo
trigger pregame
	condition if teams_enabled == 0
	action set symmetric_gametype set_to 1
end
```

## Setup and migration triggers

- **`initialization`** — runs once when the gametype loads. Used for setup before gameplay (objectives, timers, intro sounds).
- **`host_migration`** — runs after the host changes mid-game. Used to restore state lost during migration.

```megalo
trigger initialization
	action play_sound team defenders bone_cv_ph1_intro
	action timer_set_rate buy_zone_timer 1
end

trigger host_migration
	action for_each invasion_gates
		condition if current_object.user_data equal_to buy_zone.user_data
		action delete_object current_object
	end
end
```

## See also

- [condition](/language/elements/trigger/condition) — condition syntax and operators
- [action](/language/elements/trigger/action) — action syntax and families
- [begin](/language/elements/begin) — explicit sub-blocks
- [Example scripts](/language/examples) — annotated trigger walkthroughs
