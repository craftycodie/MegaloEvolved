import type { SourceCodeLocation } from "src/diagnostics";
import { diagnosticMessages } from "src/diagnostics/messages";
import {
  assertLocalTriggerWrite,
  type LocalTriggerWriteTarget,
} from "src/frontend/intermediate-representation/diagnostics/assertLocalTriggerWrite";
import {
  isWritableCustomTimer,
  isWritableCustomVariable,
  isWritableObjectReference,
  isWritablePlayerReference,
  isWritableTeamReference,
  isWritableVariantVariable,
} from "src/frontend/intermediate-representation/diagnostics/isWritable";
import { LowerError } from "src/frontend/intermediate-representation/error";
import type {
  CustomTimerReference,
  CustomVariableReference,
  ObjectReference,
  PlayerReference,
  TeamReference,
} from "src/frontend/intermediate-representation/game/megalogamengine/megalogamengine_references";
import {
  type VariantVariable,
  VariableType as VariantVariableType,
} from "src/frontend/intermediate-representation/game/megalogamengine/megalogamengine_variant_variable";
import type { ElementLowerContext } from "src/frontend/intermediate-representation/parameters/context";

export const assertWritableObject = (
  ref: ObjectReference,
  location: SourceCodeLocation,
  ctx: ElementLowerContext
): void => {
  if (!isWritableObjectReference(ref)) {
    throw new LowerError(
      diagnosticMessages.objectReferenceMustBeWritable(),
      location
    );
  }
  assertLocalTriggerWrite({ kind: "object", ref }, location, ctx);
};

export const assertWritablePlayer = (
  ref: PlayerReference,
  location: SourceCodeLocation,
  ctx: ElementLowerContext
): void => {
  if (!isWritablePlayerReference(ref)) {
    throw new LowerError(
      diagnosticMessages.playerReferenceMustBeWriteable(),
      location
    );
  }
  assertLocalTriggerWrite({ kind: "player", ref }, location, ctx);
};

export const assertWritableTeam = (
  ref: TeamReference,
  location: SourceCodeLocation,
  ctx: ElementLowerContext
): void => {
  if (!isWritableTeamReference(ref)) {
    throw new LowerError(
      diagnosticMessages.teamReferenceMustBeWriteable(),
      location
    );
  }
  assertLocalTriggerWrite({ kind: "team", ref }, location, ctx);
};

export const assertWritableNumeric = (
  ref: CustomVariableReference,
  location: SourceCodeLocation,
  ctx: ElementLowerContext
): void => {
  if (!isWritableCustomVariable(ref)) {
    throw new LowerError(
      diagnosticMessages.numericReferenceMustBeWriteable(),
      location
    );
  }
  assertLocalTriggerWrite({ kind: "number", ref }, location, ctx);
};

export const assertWritableTimer = (
  ref: CustomTimerReference,
  location: SourceCodeLocation,
  ctx: ElementLowerContext
): void => {
  if (!isWritableCustomTimer(ref)) {
    throw new LowerError(
      diagnosticMessages.numericReferenceMustBeWriteable(),
      location
    );
  }
  assertLocalTriggerWrite({ kind: "timer", ref }, location, ctx);
};

const variantWriteTarget = (ref: VariantVariable): LocalTriggerWriteTarget => {
  switch (ref.type) {
    case VariantVariableType.CustomVariable:
      return { kind: "number", ref: ref.customVariable };
    case VariantVariableType.Player:
      return { kind: "player", ref: ref.player };
    case VariantVariableType.Object:
      return { kind: "object", ref: ref.object };
    case VariantVariableType.Team:
      return { kind: "team", ref: ref.team };
    case VariantVariableType.CustomTimer:
      return { kind: "timer", ref: ref.customTimer };
  }
};

export const assertWritableVariant = (
  ref: VariantVariable,
  location: SourceCodeLocation,
  ctx: ElementLowerContext
): void => {
  if (isWritableVariantVariable(ref)) {
    assertLocalTriggerWrite(variantWriteTarget(ref), location, ctx);
    return;
  }
  switch (ref.type) {
    case VariantVariableType.CustomVariable:
      throw new LowerError(
        diagnosticMessages.numericReferenceMustBeWriteable(),
        location
      );
    case VariantVariableType.Player:
      throw new LowerError(
        diagnosticMessages.playerReferenceMustBeWriteable(),
        location
      );
    case VariantVariableType.Object:
      throw new LowerError(
        diagnosticMessages.objectReferenceMustBeWritable(),
        location
      );
    case VariantVariableType.Team:
      throw new LowerError(
        diagnosticMessages.teamReferenceMustBeWriteable(),
        location
      );
    case VariantVariableType.CustomTimer:
      throw new LowerError(
        diagnosticMessages.numericReferenceMustBeWriteable(),
        location
      );
  }
};
