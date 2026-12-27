import type { SourceCodeLocation } from "src/diagnostics";
import { diagnosticMessages } from "src/diagnostics/messages";
import { LowerError } from "src/frontend/intermediate-representation/error";
import { ExplicitObject } from "src/frontend/intermediate-representation/game/megalogamengine/megalogamengine_explicit_object";
import { ExplicitPlayer } from "src/frontend/intermediate-representation/game/megalogamengine/megalogamengine_explicit_player";
import { ExplicitTeam } from "src/frontend/intermediate-representation/game/megalogamengine/megalogamengine_explicit_team";
import {
  type CustomTimerReference,
  type CustomVariableReference,
  CustomVariableType,
  type ObjectReference,
  ObjectReferenceType,
  type PlayerReference,
  PlayerReferenceType,
  type TeamReference,
  TeamReferenceType,
} from "src/frontend/intermediate-representation/game/megalogamengine/megalogamengine_references";
import { MegaloVariableNetworkState } from "src/frontend/intermediate-representation/game/megalogamengine/megalogamengine_variable_metadata";
import type { ElementLowerContext } from "src/frontend/intermediate-representation/parameters/context";
import { findVariableBySlot } from "src/frontend/intermediate-representation/preprocessing/symbols";
import { VariableScope, VariableType } from "src/frontend/symbol-table";

export type LocalTriggerWriteTarget =
  | { kind: "number"; ref: CustomVariableReference }
  | { kind: "object"; ref: ObjectReference }
  | { kind: "player"; ref: PlayerReference }
  | { kind: "team"; ref: TeamReference }
  | { kind: "timer"; ref: CustomTimerReference };

// "team" means a team variable. The engine (and MegaloEdit) always network team
// variables, whatever they are declared as (Megalo Headache #4).
type WriteNetworking = "local" | "networked" | "team";

const declaredNetworking = (
  ctx: ElementLowerContext,
  scope: VariableScope,
  type: VariableType,
  index: number
): WriteNetworking => {
  // Overflowed temporaries find their temporary symbol, which is local.
  const state = findVariableBySlot(
    ctx.symbolTable,
    ctx.variableSlots,
    scope,
    type,
    index
  )?.networkState;
  return state === MegaloVariableNetworkState.networked ||
    state === MegaloVariableNetworkState.networked_high
    ? "networked"
    : "local";
};

const numberNetworking = (
  ctx: ElementLowerContext,
  ref: CustomVariableReference
): WriteNetworking => {
  switch (ref.type) {
    case CustomVariableType.GlobalNumber:
      return declaredNetworking(
        ctx,
        VariableScope.Global,
        VariableType.Number,
        ref.variableIndex
      );
    case CustomVariableType.PlayerNumber:
      return declaredNetworking(
        ctx,
        VariableScope.Player,
        VariableType.Number,
        ref.variableIndex
      );
    case CustomVariableType.ObjectNumber:
      return declaredNetworking(
        ctx,
        VariableScope.Object,
        VariableType.Number,
        ref.variableIndex
      );
    case CustomVariableType.TeamNumber:
      return declaredNetworking(
        ctx,
        VariableScope.Team,
        VariableType.Number,
        ref.variableIndex
      );
    case CustomVariableType.PlayerScore:
    case CustomVariableType.TeamScore:
    case CustomVariableType.PlayerMoney:
    case CustomVariableType.PlayerStat:
    case CustomVariableType.TeamStat:
      return "networked";
    default:
      return "local";
  }
};

const objectNetworking = (
  ctx: ElementLowerContext,
  ref: ObjectReference
): WriteNetworking => {
  switch (ref.type) {
    case ObjectReferenceType.GlobalObject:
      return ref.object >= ExplicitObject.Global0 &&
        ref.object <= ExplicitObject.Global15
        ? declaredNetworking(
            ctx,
            VariableScope.Global,
            VariableType.Object,
            ref.object - ExplicitObject.Global0
          )
        : "local";
    case ObjectReferenceType.PlayerObject:
      return declaredNetworking(
        ctx,
        VariableScope.Player,
        VariableType.Object,
        ref.variableIndex
      );
    case ObjectReferenceType.ObjectObject:
      return declaredNetworking(
        ctx,
        VariableScope.Object,
        VariableType.Object,
        ref.variableIndex
      );
    case ObjectReferenceType.TeamObject:
      return declaredNetworking(
        ctx,
        VariableScope.Team,
        VariableType.Object,
        ref.variableIndex
      );
    default:
      return "local";
  }
};

const playerNetworking = (
  ctx: ElementLowerContext,
  ref: PlayerReference
): WriteNetworking => {
  switch (ref.type) {
    case PlayerReferenceType.GlobalPlayer:
      return ref.player >= ExplicitPlayer.Global0 &&
        ref.player <= ExplicitPlayer.Global7
        ? declaredNetworking(
            ctx,
            VariableScope.Global,
            VariableType.Player,
            ref.player - ExplicitPlayer.Global0
          )
        : "local";
    case PlayerReferenceType.PlayerPlayer:
      return declaredNetworking(
        ctx,
        VariableScope.Player,
        VariableType.Player,
        ref.variableIndex
      );
    case PlayerReferenceType.ObjectPlayer:
      return declaredNetworking(
        ctx,
        VariableScope.Object,
        VariableType.Player,
        ref.variableIndex
      );
    case PlayerReferenceType.TeamPlayer:
      return declaredNetworking(
        ctx,
        VariableScope.Team,
        VariableType.Player,
        ref.variableIndex
      );
  }
};

const teamNetworking = (ref: TeamReference): WriteNetworking => {
  switch (ref.type) {
    case TeamReferenceType.GlobalTeam:
      // Explicit temporaries are local; globals are team variables.
      return ref.team >= ExplicitTeam.Global0 &&
        ref.team <= ExplicitTeam.Global7
        ? "team"
        : "local";
    case TeamReferenceType.PlayerTeam:
    case TeamReferenceType.ObjectTeam:
    case TeamReferenceType.TeamTeam:
      return "team";
    // Built-in owner teams (`current_player.team`, `current_object.team`).
    case TeamReferenceType.PlayerOwnerTeam:
    case TeamReferenceType.ObjectOwnerTeam:
      return "networked";
  }
};

const writeNetworking = (
  ctx: ElementLowerContext,
  target: LocalTriggerWriteTarget
): WriteNetworking => {
  switch (target.kind) {
    case "number":
      return numberNetworking(ctx, target.ref);
    case "object":
      return objectNetworking(ctx, target.ref);
    case "player":
      return playerNetworking(ctx, target.ref);
    case "team":
      return teamNetworking(target.ref);
    // Timers are always networked.
    case "timer":
      return "networked";
  }
};

/**
 * MegaloEdit rejects writes to networked variables inside a local trigger
 * (and triggers nested in one): `local` and temporary variables only.
 * MegaloEdit treats pregame triggers as local too.
 */
export const assertLocalTriggerWrite = (
  target: LocalTriggerWriteTarget,
  location: SourceCodeLocation,
  ctx: ElementLowerContext
): void => {
  if (!(ctx.inLocalTrigger || ctx.inPregameTrigger)) {
    return;
  }
  switch (writeNetworking(ctx, target)) {
    case "local":
      return;
    case "networked":
      throw new LowerError(
        diagnosticMessages.networkedVariableWrittenInLocalTrigger(),
        location
      );
    case "team":
      throw new LowerError(
        diagnosticMessages.teamVariableWrittenInLocalTrigger(),
        location
      );
  }
};
