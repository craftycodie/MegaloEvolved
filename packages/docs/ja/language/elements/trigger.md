# trigger

<AvailabilityCard reach="yes" halo4="yes" h2a="yes">


</AvailabilityCard>

実行の中核となる要素です。各トリガーはイベントハンドラです。エンジンが条件を評価し、すべて通ればトリガーのアクションを実行します。いずれかの条件が失敗すると、現在の評価の実行は **停止** し — 同じトリガー内の後続の条件とアクションはスキップされます。

トリガー数を含むコンパイル時制限は各 [megalo バージョンページ](/ja/versions/) の **Limits** にあります — 例: [49](/ja/versions/49/#limits)、[73](/ja/versions/73/#limits)、[107](/ja/versions/107/#limits)、[107 (MCC)](/ja/versions/107-mcc/#limits)。`trigger` は **完全スクリプト専用** — [ベース派生スクリプト](/ja/language/base-files) では追加できません。

## 構文

```
trigger <kind>
	[<conditions and actions>]
end
```

- **kind** — 実行コンテキストを決める（[トリガーの種類](#trigger-kinds) を参照）

トリガーに固有の名前はありません。ヘッダー行で種類の後に他のものは書けません。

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

## トリガーの種類 {#trigger-kinds}

種類は、どのコンテキスト変数が使えるか、トリガーの実行頻度、スクリプトに置ける数を決めます。

| 種類 | コンテキスト変数 | 実行タイミング | スクリプトごとの数 |
|------|-----------------|-------|-------|
| `general` | （なし） | 毎ティック 1 回、グローバル | 制限なし |
| `player` | `current_player` | プレイヤーごと、毎ティック | 制限なし |
| `random_player` | `current_player` | 毎ティック 1 回、ランダムなプレイヤー | 制限なし |
| `team` | `current_team` | チームごと、毎ティック | 制限なし |
| `object` | `current_object` | オブジェクトごと、毎ティック | 制限なし |
| [`<map_object 名>`](#object-filter-triggers) | `current_object` | 一致するオブジェクトごと、毎ティック | 制限なし |
| `initialization` | （なし） | バリアント読み込み時に 1 回 | **1 つ** |
| `local_initialization` | （なし） | 読み込み時にマシンごと 1 回 | **1 つ** |
| `host_migration` | （なし） | ホスト移行の後 | **1 つ** |
| `double_migration` | （なし） | 二重ホスト移行の後（[106](/ja/versions/106/) 以降） | **1 つ** |
| `object_death` | `object_death_*` | オブジェクトが破壊されたとき | **1 つ** |
| `local` | （なし） | クライアントを含むすべてのマシンで（[制限あり](#local-triggers)） | **1 つ** |
| `pregame` | （なし） | ロビー／試合前フェーズ中（[制限あり](#pregame-triggers)） | **1 つ** |

`object_death` トリガーの `object_death_*` は、`object_death_dead_object`、`object_death_killing_object`、`object_death_killing_player`、`object_death_damage_type` を指します。

コンテキスト変数を対応する種類のトリガー以外で使うとコンパイルエラーです。`for_each player`、`for_each team`、`for_each object` では、同じ種類のトリガーと同じ変数が使えます。

### スクリプトに 1 つまで {#one-per-script}

`initialization`、`local_initialization`、`host_migration`、`double_migration`、`object_death`、`local`、`pregame` は、それぞれスクリプトに 1 つまでです。エンジンは種類ごとに 1 つのインデックスしか保持しないため、2 つ目は実行されません。コンパイラは次のエラーを報告します。

```
Limit of 1 local trigger per game engine
```

そのイベントの処理は 1 つのトリガーにまとめ、条件を分けるには [`begin`](/ja/language/elements/begin) ブロック（MCC）または `for_each general` を使います。

### オブジェクトフィルタトリガー {#object-filter-triggers}

トリガーの種類が [`map_object`](/ja/language/elements/map-object) のラベル名のとき、トリガーはマップ上の一致するオブジェクトごとに 1 回実行され、`current_object` がそのオブジェクトに設定されます。

```megalo
map_object invasion_respawn_phase_1
	label "inv_res_p1"
end

trigger invasion_respawn_phase_1
	action set_respawn_filter current_object no_one
	action object_set_invincibility current_object true
end
```

これは、そのラベルまたは型に一致するオブジェクトにフィルタした `object` 種トリガーと等価です。

## アクションスコープ {#action-scope}

`trigger` ブロックと `action for_each` サブトリガー内では、本体は **アクションスコープ** です。有効なキーワードは次だけです。

| 要素 | 用途 |
|---------|---------|
| `condition` | 述語。偽ならブロックを停止 |
| `or` | 前後の条件を論理 OR でつなぐ |
| `action` | 命令文 |
| `temporary` | このブロック用の一時変数を宣言 |
| [`begin`](/ja/language/elements/begin) | 明示的なサブブロックを開く（稀） |
| `end` | 現在のスコープまたはサブブロックを閉じる |

```megalo
trigger player
	condition player_died current_player enemy or
	condition if current_player.is_leader equal_to true
	action set_score add 1 player killing_player
end
```

**`or` チェーン** — `or` は `condition` の直後になければならず、さらに別の `condition` が続かなければなりません。`or` の後にアクションや他のキーワードがあるとコンパイルエラーです。

**容量** — スクリプト全体で条件は最大 **512**、アクションは最大 **1024** です。

**制限のあるトリガー** — `local` と `pregame` トリガーでは、一部のアクションと変数しか使えません。[ローカルトリガー](#local-triggers) と [pregame トリガー](#pregame-triggers) を参照。

**`begin` / `end`** — 明示的なサブブロックは if/elseif 風の分岐を実装します。[begin](/ja/language/elements/begin) を参照。

## 実行モデル

トリガーはスクリプト内で定義された順に、同じティックで実行されます。`player`、`team`、`object` トリガーでは、エンジンが全インスタンスを反復し、インスタンスごとにトリガー本体を 1 回実行します。

トリガー内では、条件とアクションは **上から下** に評価されます。

1. 各 `condition` が順に検査される。
2. 条件が **偽** なら、トリガーは **停止** — この評価では残りの条件とアクションはスキップされる。
3. すべての条件が通る（または条件がない）場合、アクションが順に実行される。

アクションは条件の前にも置けます。アクションの後の条件が失敗してもトリガーは停止します — すでに実行したアクションは取り消されません。

```megalo
trigger player
	action timer_set_rate current_player.game_start_vo 1

	condition if current_player.heard_game_start == 0
	condition timer_expired current_player.game_start_vo

	action submit_incident game_start_slayer player current_player player none
	action set current_player.heard_game_start = 1
end
```

## for_each サブトリガー {#for_each-sub-triggers}

`action for_each` 文は、ターゲットごとに 1 回走る入れ子のトリガー本体を埋め込みます。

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

| ターゲット | 反復対象 |
|--------|---------------|
| `player` | 全プレイヤー |
| `team` | 全チーム |
| `object` | 全オブジェクト |
| `general` | 1 回実行（反復なし） |
| `<map_object label>` | そのフィルタに一致する全オブジェクト |

`for_each` ブロック内では、偽になる条件はトリガー全体を停止するのではなく、**現在の反復をスキップ** します（C の `continue` のような挙動）。

```megalo
action for_each invasion_objective
	temporary object buy_zone current_object

	action for_each player
		condition object_in_area current_player current_object
		action set total_in_area add 1
	end
end
```

## 一時変数 {#temporary-variables}

一時変数はトリガーの先頭、または `for_each` や `begin` ブロック内で宣言できます。

```megalo
trigger player
	temporary number temp 0
	temporary object my_body current_player

	condition player_died current_player enemy
	temporary player killer none
	action player_death_get_killing_player current_player killer
end
```

[変数モデル — 一時変数](/ja/language/variable-model#temporary-variables) を参照。

## ローカルトリガー {#local-triggers}

`local` トリガーはホストだけでなく、すべてのマシンで実行されます。ゲームの状態は何でも読み取れますが、ホストが管理するものは変更できません。以下の規則は、ネストした `begin` と `for_each` ブロック内にも適用されます。

<DocsBlock type="warning" title="ローカルトリガーではネットワーク変数を更新できません">

`local` トリガーは `networked` と `networked_high` の変数を読み取れますが、書き込むとコンパイルエラーになります。更新できるのは `local` と宣言された変数と temporary だけです。

</DocsBlock>

**アクション** — 使えるのは次のアクションだけです。`set_score`、`create_object`、`timer_reset` など、それ以外はコンパイルエラーです。

| Megalo バージョン | 使えるアクション |
|------|------|
| すべてのバージョン | [`device_get_position`](/ja/language/actions/device-get-position), [`device_get_power`](/ja/language/actions/device-get-power), [`for_each`](/ja/language/actions/for-each), [`get_player_holding_object`](/ja/language/actions/get-player-holding-object), [`hud_post_message`](/ja/language/actions/hud-post-message), [`hud_widget_set_visibility`](/ja/language/actions/hud-widget-set-visibility), [`object_get_distance`](/ja/language/actions/object-get-distance), [`object_get_orientation`](/ja/language/actions/object-get-orientation), [`object_get_shield`](/ja/language/actions/object-get-shield), [`object_get_velocity`](/ja/language/actions/object-get-velocity), [`play_sound`](/ja/language/actions/play-sound), [`player_get_fireteam_index`](/ja/language/actions/player-get-fireteam-index), [`player_get_place`](/ja/language/actions/player-get-place), [`player_get_vehicle`](/ja/language/actions/player-get-vehicle), [`print_variable`](/ja/language/actions/print-variable), [`random`](/ja/language/actions/random), [`saved_film_insert_marker`](/ja/language/actions/saved-film-insert-marker), [`set`](/ja/language/actions/set), [`team_get_place`](/ja/language/actions/team-get-place) |
| [73](/ja/versions/73/) 以降 | [`debug_force_player_view_count`](/ja/language/actions/debug-force-player-view-count), [`object_get_health`](/ja/language/actions/object-get-health), [`player_get_equipment`](/ja/language/actions/player-get-equipment), [`player_pick_up_weapon`](/ja/language/actions/player-pick-up-weapon) |
| [106](/ja/versions/106/) 以降 | [`biped_drop_weapon`](/ja/language/actions/biped-drop-weapon), [`biped_give_weapon`](/ja/language/actions/biped-give-weapon), [`game_grief_record_custom_penalty`](/ja/language/actions/game-grief-record-custom-penalty), [`object_face_object`](/ja/language/actions/object-face-object), [`object_set_orientation`](/ja/language/actions/object-set-orientation), [`set_scenario_interpolator_state`](/ja/language/actions/set-scenario-interpolator-state) |
| [107 (MCC)](/ja/versions/107-mcc/) のみ | [`begin`](/ja/language/elements/begin), [`get_button_time`](/ja/language/actions/get-button-time), [`hide_object`](/ja/language/actions/hide-object), [`hs_function_call`](/ja/language/actions/hs-function-call), [`set_player_respawn_vehicle`](/ja/language/actions/set-player-respawn-vehicle), [`set_team_respawn_vehicle`](/ja/language/actions/set-team-respawn-vehicle) |

`give_weapon` など、プリリリースビルドにしかないアクションはコンパイラの検査対象外です。

**書き込み** — この規則は `set` と、変数に出力するアクションの両方に適用されます。タイマーは [常にネットワーク同期される](/ja/language/variable-model#network-state) ため、`score` などの組み込み変数と同じく読み取りのみです。チーム変数も `temporary` でない限りネットワーク変数として扱われます（[Megalo Headache #4](/ja/language/megalo-headaches#4-local-has-no-effect-on-team-variables)）。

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

## pregame トリガー {#pregame-triggers}

`pregame` トリガーは、試合開始前のロビーフェーズ中に実行されます。以下の規則は、ネストしたブロック内にも適用されます。

<DocsBlock type="warning" title="pregame トリガーでは数値変数を使えません">

数値 [変数](/ja/language/elements/variables) を使うと、`local` であってもコンパイルエラーになります。代わりにリテラル、[`constants`](/ja/language/elements/constants)、スクリプトのオプション、組み込みのゲームオプション、`symmetric_gametype` を使います。また [ローカルトリガー](#local-triggers) と同じく、どの型のネットワーク変数にも書き込めません。

</DocsBlock>

- **アクション** — [`set`](/ja/language/actions/set)、[`for_each`](/ja/language/actions/for-each)、および [107 (MCC)](/ja/versions/107-mcc/) では [`begin`](/ja/language/elements/begin) だけです。
- **`for_each`** — `for_each general` だけです。プレイヤー、チーム、オブジェクト、オブジェクトフィルターの反復はエラーです。
- **数値** — リテラル、`constants`、スクリプトのオプション、組み込みのゲームオプション（`teams_enabled` や `score_to_win_round` など）、`symmetric_gametype` だけです。`score` などのメンバー数値と `round_index` は使えません。
- **`temporary`** — 使えません。
- **書き込み** — 設定する数値は `symmetric_gametype` で、これは `pregame` トリガーでしか書き込めません。

```megalo
trigger pregame
	condition if teams_enabled == 0
	action set symmetric_gametype set_to 1
end
```

## セットアップと移行のトリガー

- **`initialization`** — ゲームタイプ読み込み時に 1 回実行。プレイ前のセットアップ（目標、タイマー、イントロサウンド）に使う。
- **`host_migration`** — 試合中にホストが変わった後に実行。移行で失われた状態の復元に使う。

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

## 関連項目

- [condition](/ja/language/elements/trigger/condition) — 条件の構文と演算子
- [action](/ja/language/elements/trigger/action) — アクションの構文と系統
- [begin](/ja/language/elements/begin) — 明示的なサブブロック
- [サンプルスクリプト](/ja/language/examples) — 注釈付きトリガーのウォークスルー
