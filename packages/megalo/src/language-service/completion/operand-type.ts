import {
  type ASTErrorNode,
  SyntaxKind,
} from "src/frontend/abstract-syntax-tree/kinds";
import type { ASTParameterNode } from "src/frontend/abstract-syntax-tree/parameters";
import {
  SymbolKind,
  VariableScope,
  VariableType,
} from "src/frontend/symbol-table";
import type { AnalysisSnapshot } from "src/language-service/snapshot";

const MEMBER_SCOPE: Partial<Record<VariableType, VariableScope>> = {
  [VariableType.Player]: VariableScope.Player,
  [VariableType.Team]: VariableScope.Team,
  [VariableType.Object]: VariableScope.Object,
};

/** Type of an operand already written, or `undefined` when it isn't known. */
export const operandType = (
  node: ASTParameterNode | ASTErrorNode | undefined,
  snapshot: AnalysisSnapshot
): VariableType | undefined => {
  const { symbolTable } = snapshot.ast;
  if (node?.kind === SyntaxKind.INTEGER) {
    return VariableType.Number;
  }
  if (node?.kind === SyntaxKind.REFERENCE) {
    // `none` fits an object, player or team.
    if (node.identifier === "none") {
      return;
    }
    const symbol = symbolTable.getSymbol(node.symbolId);
    if (
      symbol?.kind === SymbolKind.Constant ||
      symbol?.kind === SymbolKind.GameOption
    ) {
      return VariableType.Number;
    }
    return symbol?.kind === SymbolKind.Variable ? symbol.type : undefined;
  }
  if (node?.kind !== SyntaxKind.MEMBER_REFERENCE) {
    return;
  }
  const root =
    node.rootSymbolId === undefined
      ? undefined
      : symbolTable.getSymbol(node.rootSymbolId);
  const scope =
    root?.kind === SymbolKind.Variable ? MEMBER_SCOPE[root.type] : undefined;
  if (scope === undefined) {
    return;
  }
  const member = node.member.value;
  for (const entry of symbolTable.toArray()) {
    if (
      entry.kind === SymbolKind.Variable &&
      entry.scope === scope &&
      entry.name === member
    ) {
      return entry.type;
    }
  }
  // Otherwise a built-in member: `team`, or a number (`score`, a stat, ...).
  return member === "team" ? VariableType.Team : VariableType.Number;
};

export const isNumericType = (type: VariableType | undefined): boolean =>
  type === VariableType.Number || type === VariableType.Timer;
