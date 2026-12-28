# game_options

<AvailabilityCard reach="yes" halo4="yes" h2a="yes">


</AvailabilityCard>

ロビー向けオプションとエンジン上書き。子要素は組み込みエンジン設定、カスタムロビーオプション、プレイヤー特性プリセットを制御します。

```megalo
game_options
	override score_to_win_round 25
	override teams_enabled true
	override loadout_palette spartan_tier1 slayer_loadouts
end
```

## override

組み込みエンジンオプションを新しいデフォルトに設定します。組み込みオプションは megalo バージョンで変わり得ます — 完全な一覧は [ゲームオプション](/ja/language/enums/game-options) を参照。

```megalo
game_options
	override score_to_win_round 25
	override teams_enabled true
end
```

## lock override

デフォルトを設定し、ロビーからの変更を防ぎます。

```megalo
game_options
	lock override teams_enabled true
end
```

## option

カスタムの離散選択ロビーオプションを宣言します。オプション名の後に名前／説明の文字列記号、デフォルト値、続いて値／ラベルの組が来ます。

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

デフォルト値は列挙した値のいずれかである必要があります。

## ranged_option

最小／最大境界付きの数値ロビーオプションを宣言します。ブロック形または 1 行形を使えます。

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

値はデフォルト値、最小値、最大値の順です。最小値は最大値より大きくできず、デフォルト値は範囲内（両端を含む）である必要があります。

## lock option と hide option

完全な定義を宣言したままオプションを固定または隠蔽します（Invasion のマップバリアントで多用）。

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

ロビーで選択可能な名前付き特性セットを定義します。[player_traits](/ja/language/elements/game-options/player-traits) を参照。

## weapon_set と vehicle_set

[`weapon_sets.txt`](/ja/language/object-lists#weapon_sets) と [`vehicle_sets.txt`](/ja/language/object-lists#vehicle_sets) のプリセットで武器または車両を制限します。センチネルトークンまたは名前付きプリセットを受け付けます。

```megalo
game_options
	override weapon_set default
	override vehicle_set no_vehicles
end
```

完全なプリセット表は [Weapon Set](/ja/language/enums/game-options/weapon-set) と [Vehicle Set](/ja/language/enums/game-options/vehicle-set) を参照。

## 制限

スクリプトはカスタムロビーオプション（`option` / `ranged_option`）を最大 **16**、プレイヤー特性セットを最大 **16** まで宣言できます。

`option` に列挙できる値は最大 **8** 個です。`ranged_option` のデフォルト値・最小値・最大値を含め、すべてのオプション値は **[-500, 500]** の範囲内である必要があります。

`ranged_option` はデフォルト値の後にちょうど 2 つの値（最小値と最大値）を取ります。`red_powerup_duration`、`blue_powerup_duration`、`yellow_powerup_duration` の override は **[0, 120]** 秒の範囲内である必要があります。

エンジンもこれらの override を検査し、範囲外の値は黙ってデフォルトに戻します。MegaCrow はこれをエラーとして報告します。Reach MCC（107-mcc）での範囲と、括弧内は Xbox 360 版での範囲です。

| Override | 範囲 | デフォルト |
|---|---|---|
| `round_time_limit` | 0–59（0–60） | 8 |
| `round_count` | 0–30（0–31） | 1 |
| `early_victory_win_count` | 0–4（0–5） | 2 |
| `lives_per_round` | 0–49（0–50） | 0 |
| `team_lives_per_round` | 0–100 | 0 |
| `respawn_time` | 0–254（0–255） | 5 |
| `suicide_respawn_penalty`、`betrayal_respawn_penalty` | 0–239（0–240） | 5 |
| `respawn_time_growth` | 0–15 | 0 |
| `loadout_selection_time` | 0–15 | 10 |
| `respawn_traits_duration` | 0–59（0–60） | 5 |

## ベース派生スクリプト

`game_options` は [ベース派生スクリプト](/ja/language/base-files) に現れて、継承したオプションを上書きできます。[ベースファイル — オプションの再調整](/ja/language/base-files#retuning-options) を参照。

## 関連項目

- [player_traits](/ja/language/elements/game-options/player-traits)
