import type { SourceLocation } from "src/diagnostics";
import { diagnosticMessages } from "src/diagnostics/messages";
import type { ASTParameterNode } from "src/frontend/abstract-syntax-tree/parameters";
import { LowerError } from "src/frontend/intermediate-representation/error";
import { ExplicitObject } from "src/frontend/intermediate-representation/game/megalogamengine/megalogamengine_explicit_object";
import { ExplicitPlayer } from "src/frontend/intermediate-representation/game/megalogamengine/megalogamengine_explicit_player";
import { ExplicitTeam } from "src/frontend/intermediate-representation/game/megalogamengine/megalogamengine_explicit_team";
import {
  type ObjectReference,
  ObjectReferenceType,
} from "src/frontend/intermediate-representation/game/megalogamengine/megalogamengine_references";
import type { ParameterLoweringContext } from "src/frontend/intermediate-representation/parameters/context";
import {
  enumSlotValue,
  tryParseExplicitObject,
} from "src/frontend/intermediate-representation/parameters/explicit";
import {
  resolveExplicitObjectForBase,
  resolveExplicitPlayerForBase,
  resolveExplicitTeamForBase,
} from "src/frontend/intermediate-representation/parameters/references/explicitResolve";
import {
  isPlayerReferenceBase,
  isTeamReferenceBase,
  resolveScopedObjectMemberIndex,
  resolveScopedVariableMemberIndex,
  splitParameterMember,
} from "src/frontend/intermediate-representation/parameters/references/helpers";
import {
  requireResolvedVariableSlot,
  type VariableSlotMap,
} from "src/frontend/intermediate-representation/preprocessing/symbols";
import {
  isBuiltInVariable,
  type SymbolTableVariableEntry,
  VariableScope,
  VariableType,
} from "src/frontend/symbol-table";

export const encodeNoObjectReference = (): ObjectReference => ({
  type: ObjectReferenceType.GlobalObject,
  object: ExplicitObject.None,
});

const encodeGlobalObjectReference = (index: number): ObjectReference => ({
  type: ObjectReferenceType.GlobalObject,
  object: enumSlotValue(ExplicitObject, "Global", index),
});

const encodeTemporaryObjectReference = (index: number): ObjectReference => ({
  type: ObjectReferenceType.GlobalObject,
  object: enumSlotValue(ExplicitObject, "Temporary", index),
});

const encodeObjectVariableReference = (
  slot: SymbolTableVariableEntry,
  slots: VariableSlotMap
): ObjectReference => {
  const resolved = requireResolvedVariableSlot(slots, slot.id);
  const variableIndex = resolved.index;
  switch (resolved.scope) {
    case VariableScope.Global:
      return encodeGlobalObjectReference(variableIndex);
    case VariableScope.Temporary:
      return encodeTemporaryObjectReference(variableIndex);
    case VariableScope.Object:
      return {
        type: ObjectReferenceType.ObjectObject,
        object: ExplicitObject.Current,
        variableIndex,
      };
    case VariableScope.Player:
      return {
        type: ObjectReferenceType.PlayerObject,
        player: ExplicitPlayer.Current,
        variableIndex,
      };
    case VariableScope.Team:
      return {
        type: ObjectReferenceType.TeamObject,
        team: ExplicitTeam.CurrentTeam,
        variableIndex,
      };
  }
};

const unresolvedMember = (
  base: string,
  member: string,
  location: SourceLocation
): never => {
  throw new LowerError(
    diagnosticMessages.unresolvedScopedIdentifier(base, member),
    location
  );
};

export type ObjectReferenceSubtype = ObjectReferenceType;

export const resolveObjectReference = (
  node: ASTParameterNode,
  ctx: ParameterLoweringContext,
  acceptedSubtypes?: readonly ObjectReferenceType[]
): ObjectReference => {
  const ref = resolveObjectReferenceUnchecked(node, ctx);
  if (
    acceptedSubtypes !== undefined &&
    acceptedSubtypes.length > 0 &&
    !acceptedSubtypes.includes(ref.type)
  ) {
    throw new LowerError(
      `Object reference type ${ObjectReferenceType[ref.type]} is not accepted`,
      node.location
    );
  }
  return ref;
};

const resolveObjectReferenceUnchecked = (
  node: ASTParameterNode,
  ctx: ParameterLoweringContext
): ObjectReference => {
  const { base, member, baseSymbol, location } = splitParameterMember(
    node,
    ctx.symbolTable
  );

  if (
    baseSymbol?.type === VariableType.Object &&
    !member &&
    !isBuiltInVariable(baseSymbol)
  ) {
    return encodeObjectVariableReference(baseSymbol, ctx.variableSlots);
  }

  if (!member && base === "none") {
    return encodeNoObjectReference();
  }

  if (isPlayerReferenceBase(base, baseSymbol)) {
    if (member) {
      const playerMemberIndex = resolveScopedVariableMemberIndex(
        ctx.symbolTable,
        ctx.variableSlots,
        VariableScope.Player,
        VariableType.Player,
        member
      );
      if (playerMemberIndex !== undefined) {
        return {
          type: ObjectReferenceType.PlayerPlayerBiped,
          player: resolveExplicitPlayerForBase(ctx, base, baseSymbol),
          variableIndex: playerMemberIndex,
        };
      }
      return {
        type: ObjectReferenceType.PlayerObject,
        player: resolveExplicitPlayerForBase(ctx, base, baseSymbol),
        variableIndex:
          resolveScopedObjectMemberIndex(
            ctx.symbolTable,
            ctx.variableSlots,
            VariableScope.Player,
            member
          ) ?? unresolvedMember(base, member, location),
      };
    }
    return {
      type: ObjectReferenceType.PlayerBiped,
      player: resolveExplicitPlayerForBase(ctx, base, baseSymbol),
    };
  }

  if (isTeamReferenceBase(ctx, base, member, baseSymbol)) {
    const teamPlayerIndex = member
      ? resolveScopedVariableMemberIndex(
          ctx.symbolTable,
          ctx.variableSlots,
          VariableScope.Team,
          VariableType.Player,
          member
        )
      : undefined;
    if (teamPlayerIndex !== undefined) {
      return {
        type: ObjectReferenceType.TeamPlayerBiped,
        team: resolveExplicitTeamForBase(ctx, base, baseSymbol, location),
        variableIndex: teamPlayerIndex,
      };
    }
    const teamObjectIndex = member
      ? resolveScopedObjectMemberIndex(
          ctx.symbolTable,
          ctx.variableSlots,
          VariableScope.Team,
          member
        )
      : undefined;
    return {
      type: ObjectReferenceType.TeamObject,
      team: resolveExplicitTeamForBase(ctx, base, baseSymbol, location),
      variableIndex: teamObjectIndex ?? 0,
    };
  }

  if (member) {
    const objectPlayerIndex = resolveScopedVariableMemberIndex(
      ctx.symbolTable,
      ctx.variableSlots,
      VariableScope.Object,
      VariableType.Player,
      member
    );
    if (objectPlayerIndex !== undefined) {
      return {
        type: ObjectReferenceType.ObjectPlayerBiped,
        object: resolveExplicitObjectForBase(ctx, base, baseSymbol),
        variableIndex: objectPlayerIndex,
      };
    }
    const objectNumberIndex = resolveScopedVariableMemberIndex(
      ctx.symbolTable,
      ctx.variableSlots,
      VariableScope.Object,
      VariableType.Number,
      member
    );
    if (objectNumberIndex !== undefined) {
      return {
        type: ObjectReferenceType.ObjectObject,
        object: resolveExplicitObjectForBase(ctx, base, baseSymbol),
        variableIndex: objectNumberIndex,
      };
    }
    const objectObjectIndex = resolveScopedObjectMemberIndex(
      ctx.symbolTable,
      ctx.variableSlots,
      VariableScope.Object,
      member
    );
    if (objectObjectIndex !== undefined) {
      return {
        type: ObjectReferenceType.ObjectObject,
        object: resolveExplicitObjectForBase(ctx, base, baseSymbol),
        variableIndex: objectObjectIndex,
      };
    }
  }

  if (member) {
    unresolvedMember(base, member, location);
  }

  // Built-in object names (current_object, none, etc.)
  if (
    baseSymbol &&
    isBuiltInVariable(baseSymbol) &&
    baseSymbol.type === VariableType.Object
  ) {
    return {
      type: ObjectReferenceType.GlobalObject,
      object: resolveExplicitObjectForBase(ctx, base, baseSymbol),
    };
  }

  if (tryParseExplicitObject(base) !== undefined) {
    return {
      type: ObjectReferenceType.GlobalObject,
      object: resolveExplicitObjectForBase(ctx, base, baseSymbol),
    };
  }

  throw new LowerError(diagnosticMessages.unresolvedIdentifier(base), location);
};
