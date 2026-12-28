import { diagnosticMessages } from "src/diagnostics/messages";
import type { OverrideEntryNode } from "src/frontend/abstract-syntax-tree/elements/game_options";
import type { Located } from "src/frontend/intermediate-representation";
import {
  resolveSimpleBoolean,
  resolveSimpleNumber,
} from "src/frontend/intermediate-representation/elements/game_options/override/helpers";
import { lowerVehicleSet } from "src/frontend/intermediate-representation/elements/game_options/vehicle_set";
import { lowerWeaponSet } from "src/frontend/intermediate-representation/elements/game_options/weapon_set";
import type { ElementLowerContext } from "src/frontend/intermediate-representation/parameters/context";
import { setField } from "src/frontend/intermediate-representation/setField";

type PowerupColor = "red" | "blue" | "yellow";

/** MegaloEdit and the engine refuse powerup durations outside [0, max]. */
const assertPowerupDuration = (
  color: PowerupColor,
  value: Located<number>,
  ctx: ElementLowerContext
): void => {
  const max =
    ctx.frontend.versionConfiguration.limits.gameOptions.powerupDurationSeconds;
  if (value.value < 0 || value.value > max) {
    ctx.diagnostics.addError(
      diagnosticMessages.powerupDurationOutOfRange(color, max, value.value),
      value.location
    );
  }
};

/** Returns true if `optionName` was handled as a map override. */
export const tryLowerMapOverride = (
  optionName: string,
  entry: OverrideEntryNode,
  ctx: ElementLowerContext
): boolean => {
  const { diagnostics, ir, symbolTable } = ctx;
  const map = ir.gameVariant.baseVariant.mapOverrideOptions;

  switch (optionName) {
    case "grenades_on_map": {
      const value = resolveSimpleNumber(entry.value, ctx);
      setField(
        ir.locations,
        diagnostics,
        map,
        "grenadesOnMap",
        value.value,
        value.location,
        optionName
      );
      return true;
    }
    case "shortcuts_on_map": {
      const value = resolveSimpleBoolean(entry.value, ctx);
      setField(
        ir.locations,
        diagnostics,
        map,
        "shortcutsOnMap",
        value.value,
        value.location,
        optionName
      );
      return true;
    }
    case "equipment_on_map": {
      const value = resolveSimpleBoolean(entry.value, ctx);
      setField(
        ir.locations,
        diagnostics,
        map,
        "equipmentOnMap",
        value.value,
        value.location,
        optionName
      );
      return true;
    }
    case "powerups_on_map": {
      const value = resolveSimpleBoolean(entry.value, ctx);
      setField(
        ir.locations,
        diagnostics,
        map,
        "powerupsOnMap",
        value.value,
        value.location,
        optionName
      );
      return true;
    }
    case "turrets_on_map": {
      const value = resolveSimpleBoolean(entry.value, ctx);
      setField(
        ir.locations,
        diagnostics,
        map,
        "turretsOnMap",
        value.value,
        value.location,
        optionName
      );
      return true;
    }
    case "indestructible_vehicles": {
      const value = resolveSimpleNumber(entry.value, ctx);
      setField(
        ir.locations,
        diagnostics,
        map,
        "indestructibleVehicles",
        value.value,
        value.location,
        optionName
      );
      return true;
    }
    case "red_powerup_duration": {
      const value = resolveSimpleNumber(entry.value, ctx);
      assertPowerupDuration("red", value, ctx);
      setField(
        ir.locations,
        diagnostics,
        map,
        "redPowerupDurationSeconds",
        value.value,
        value.location,
        optionName
      );
      return true;
    }
    case "blue_powerup_duration": {
      const value = resolveSimpleNumber(entry.value, ctx);
      assertPowerupDuration("blue", value, ctx);
      setField(
        ir.locations,
        diagnostics,
        map,
        "bluePowerupDurationSeconds",
        value.value,
        value.location,
        optionName
      );
      return true;
    }
    case "yellow_powerup_duration": {
      const value = resolveSimpleNumber(entry.value, ctx);
      assertPowerupDuration("yellow", value, ctx);
      setField(
        ir.locations,
        diagnostics,
        map,
        "yellowPowerupDurationSeconds",
        value.value,
        value.location,
        optionName
      );
      return true;
    }
    case "weapon_set": {
      const value = lowerWeaponSet(entry.value, symbolTable);
      setField(
        ir.locations,
        diagnostics,
        map,
        "weaponSetAbsoluteIndex",
        value.value,
        value.location,
        optionName
      );
      return true;
    }
    case "vehicle_set": {
      const value = lowerVehicleSet(entry.value, symbolTable);
      setField(
        ir.locations,
        diagnostics,
        map,
        "vehicleSetAbsoluteIndex",
        value.value,
        value.location,
        optionName
      );
      return true;
    }
    default:
      return false;
  }
};
