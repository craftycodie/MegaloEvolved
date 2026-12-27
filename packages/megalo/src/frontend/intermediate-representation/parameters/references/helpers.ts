import type { SourceLocation } from "src/diagnostics";
import { diagnosticMessages } from "src/diagnostics/messages";
import { SyntaxKind } from "src/frontend/abstract-syntax-tree/kinds";
import type { ASTParameterNode } from "src/frontend/abstract-syntax-tree/parameters";
import { LowerError } from "src/frontend/intermediate-representation/error";
import type { ParameterLoweringContext } from "src/frontend/intermediate-representation/parameters/context";
import {
  tryParseExplicitObject,
  tryParseExplicitPlayer,
  tryParseExplicitTeam,
} from "src/frontend/intermediate-representation/parameters/explicit";
import {
  getVariableSlot,
  type VariableSlotMap,
} from "src/frontend/intermediate-representation/preprocessing/symbols";
import {
  SymbolKind,
  type SymbolTable,
  type SymbolTableVariableEntry,
  VariableScope,
  VariableType,
} from "src/frontend/symbol-table";

export interface SplitMember {
  readonly base: string;
  readonly baseSymbol?: SymbolTableVariableEntry;
  /** Full parameter span (`base` or `base.member`). */
  readonly location: SourceLocation;
  readonly member?: string;
  /** Member token span only (when `member` is set). */
  readonly memberLocation?: SourceLocation;
}

/** Trigger kind each context-only built-in belongs to. */
const CONTEXT_VARIABLE_TRIGGERS: Readonly<Record<string, string>> = {
  current_player: "player",
  current_team: "team",
  current_object: "object",
  object_death_dead_object: "object_death",
  object_death_killing_object: "object_death",
  object_death_killing_player: "object_death",
  object_death_damage_type: "object_death",
};

/**
 * The parser only makes a REFERENCE (or a member root symbol) when the name
 * is in scope; anything else arrives as a KEYWORD. Variables must be bound, so
 * an unbound name is out of scope, declared later, or doesn't exist.
 */
const unboundReferenceError = (
  name: string,
  location: SourceLocation,
  symbolTable: SymbolTable
): LowerError => {
  const trigger = CONTEXT_VARIABLE_TRIGGERS[name];
  if (trigger !== undefined) {
    return new LowerError(
      diagnosticMessages.contextVariableOutsideTrigger(name, trigger),
      location
    );
  }
  // Megalo Headache #2: only bound when the targetTeam extension is on.
  if (name === "target_team") {
    return new LowerError(
      diagnosticMessages.megacrowExtensionRequired("targetTeam", "target_team"),
      location
    );
  }
  if (
    symbolTable
      .toArray()
      .some(
        (entry) =>
          entry.kind === SymbolKind.ObjectListItem && entry.name === name
      )
  ) {
    return new LowerError(
      diagnosticMessages.objectTypeUsedAsObjectReference(name),
      location
    );
  }
  return new LowerError(
    diagnosticMessages.unresolvedIdentifier(name),
    location
  );
};

export const splitParameterMember = (
  node: ASTParameterNode,
  symbolTable: SymbolTable
): SplitMember => {
  if (node.kind === SyntaxKind.MEMBER_REFERENCE) {
    if (node.rootSymbolId === undefined) {
      throw unboundReferenceError(node.root, node.location, symbolTable);
    }
    const entry = symbolTable.getSymbol(node.rootSymbolId);
    const baseSymbol = entry?.kind === SymbolKind.Variable ? entry : undefined;
    return {
      base: node.root,
      member: node.member.value,
      baseSymbol,
      location: node.location,
      memberLocation: node.member.location,
    };
  }

  if (node.kind === SyntaxKind.REFERENCE) {
    const entry = symbolTable.getSymbol(node.symbolId);
    return {
      base: node.identifier,
      baseSymbol: entry?.kind === SymbolKind.Variable ? entry : undefined,
      location: node.location,
    };
  }

  if (node.kind === SyntaxKind.KEYWORD) {
    throw unboundReferenceError(node.value, node.location, symbolTable);
  }

  if (node.kind === SyntaxKind.INTEGER) {
    return {
      base: String(node.value),
      location: node.location,
    };
  }

  throw new LowerError(
    `Expected a referenceable parameter, got ${node.kind}`,
    node.location
  );
};

export const isExplicitPlayerName = (name: string): boolean =>
  tryParseExplicitPlayer(name) !== undefined;

export const isExplicitTeamName = (name: string): boolean =>
  name === "neutral" ||
  name === "current_team" ||
  tryParseExplicitTeam(name) !== undefined;

export const isExplicitObjectName = (name: string): boolean => {
  if (name === "none" || name === "current_object") {
    return false;
  }
  return tryParseExplicitObject(name) !== undefined;
};

/** `symbol` is the bound base symbol from splitParameterMember. */
export const isPlayerReferenceBase = (
  base: string,
  symbol?: SymbolTableVariableEntry
): boolean =>
  isExplicitPlayerName(base) || symbol?.type === VariableType.Player;

export const resolveScopedVariableMemberIndex = (
  symbolTable: SymbolTable,
  slots: VariableSlotMap,
  scope: VariableScope,
  type: VariableType,
  member: string
): number | undefined => {
  // MegaloEdit Headache #1 - scoped variables always resolve first declared.
  const named = symbolTable
    .variablesOf(scope, type)
    .find((s: SymbolTableVariableEntry) => s.name === member);
  return named === undefined ? undefined : getVariableSlot(slots, named.id);
};

export const resolveScopedObjectMemberIndex = (
  symbolTable: SymbolTable,
  slots: VariableSlotMap,
  scope: VariableScope,
  member: string
): number | undefined =>
  resolveScopedVariableMemberIndex(
    symbolTable,
    slots,
    scope,
    VariableType.Object,
    member
  );

export const memberResolvesOnObjectScope = (
  symbolTable: SymbolTable,
  slots: VariableSlotMap,
  member: string
): boolean =>
  [VariableType.Object, VariableType.Number, VariableType.Timer].some(
    (type) =>
      resolveScopedVariableMemberIndex(
        symbolTable,
        slots,
        VariableScope.Object,
        type,
        member
      ) !== undefined
  );

export const memberResolvesOnTeamScope = (
  symbolTable: SymbolTable,
  slots: VariableSlotMap,
  member: string
): boolean =>
  [
    VariableType.Number,
    VariableType.Object,
    VariableType.Player,
    VariableType.Timer,
  ].some(
    (type) =>
      resolveScopedVariableMemberIndex(
        symbolTable,
        slots,
        VariableScope.Team,
        type,
        member
      ) !== undefined
  );

export const isObjectReferenceBase = (
  ctx: ParameterLoweringContext,
  base: string,
  member?: string,
  symbol?: SymbolTableVariableEntry
): boolean => {
  if (isPlayerReferenceBase(base, symbol)) {
    return false;
  }
  if (isExplicitTeamName(base) || symbol?.type === VariableType.Team) {
    return false;
  }
  if (
    member &&
    memberResolvesOnObjectScope(ctx.symbolTable, ctx.variableSlots, member)
  ) {
    return true;
  }
  if (base === "current_object" || symbol?.type === VariableType.Object) {
    return true;
  }
  return isExplicitObjectName(base);
};

export const isTeamReferenceBase = (
  ctx: ParameterLoweringContext,
  base: string,
  member?: string,
  symbol?: SymbolTableVariableEntry
): boolean => {
  if (isPlayerReferenceBase(base, symbol)) {
    return false;
  }
  if (
    base === "current_object" ||
    base === "none" ||
    symbol?.type === VariableType.Object ||
    isExplicitObjectName(base)
  ) {
    return false;
  }
  if (
    member &&
    memberResolvesOnTeamScope(ctx.symbolTable, ctx.variableSlots, member)
  ) {
    return true;
  }
  return isExplicitTeamName(base) || symbol?.type === VariableType.Team;
};
