import { MegaloCompilerContext } from "src/context";
import { ActionParserRepository } from "src/frontend/abstract-syntax-tree/elements/trigger/action";
import { ConditionParserRepository } from "src/frontend/abstract-syntax-tree/elements/trigger/condition";
import { SyntaxKind } from "src/frontend/abstract-syntax-tree/kinds";
import {
  type ASTParameterNode,
  type ParameterSignature,
  type ParameterSlot,
  type ParameterSpec,
  ParameterType,
  scanDynamicStringPlaceholders,
} from "src/frontend/abstract-syntax-tree/parameters";
import { SymbolKind, VariableType } from "src/frontend/symbol-table";
import {
  suggestKeywords,
  suggestObjectList,
  suggestTyped,
  withContinueCompletion,
} from "src/language-service/completion/helpers";
import type {
  ActionCompletionContext,
  CompletionItem,
  ConditionCompletionContext,
} from "src/language-service/completion/types";
import type { AnalysisSnapshot } from "src/language-service/snapshot";

interface Repositories {
  actions: ActionParserRepository;
  conditions: ConditionParserRepository;
}

const repositoryCache = new Map<string, Repositories>();

/** Parser repositories for a snapshot's version and extensions (cached). */
const repositoriesFor = (snapshot: AnalysisSnapshot): Repositories => {
  const key = `${snapshot.version.version}:${JSON.stringify(snapshot.megacrowExtensions)}`;
  let repositories = repositoryCache.get(key);
  if (repositories === undefined) {
    const frontend = new MegaloCompilerContext(
      snapshot.version,
      snapshot.megacrowExtensions
    );
    repositories = {
      actions: new ActionParserRepository(frontend),
      conditions: new ConditionParserRepository(frontend),
    };
    repositoryCache.set(key, repositories);
  }
  return repositories;
};

/** What the signatures expect at the completion slot. */
export type SlotPlan =
  /** Every matching signature is complete: nothing more to type. */
  | { kind: "end" }
  /** Operands any matching signature takes at this slot. */
  | { kind: "specs"; specs: readonly ParameterSpec[] }
  /** A `%` replacement of the dynamic string before the slot. */
  | { kind: "replacement"; type: ParameterType };

const slotSpecs = (slot: ParameterSlot): readonly ParameterSpec[] =>
  Array.isArray(slot) ? slot : [slot as ParameterSpec];

const isOptional = (
  slot: ParameterSlot
): slot is Extract<ParameterSlot, { kind: "optional" }> =>
  !Array.isArray(slot) &&
  typeof slot === "object" &&
  (slot as { kind?: string }).kind === "optional";

const NUMERIC = new Set([ParameterType.Integer, ParameterType.Float]);

/** Specs a variable can fill; only these are checked against its type. */
const VARIABLE_SPECS = new Set([
  ParameterType.Integer,
  ParameterType.Float,
  ParameterType.Timer,
  ParameterType.Team,
  ParameterType.Player,
  ParameterType.Object,
]);

/** Parameter types a variable of this type can fill. */
const variableFits = (type: VariableType, spec: ParameterType): boolean => {
  switch (type) {
    case VariableType.Number:
      return NUMERIC.has(spec);
    case VariableType.Timer:
      return spec === ParameterType.Timer;
    case VariableType.Team:
      return spec === ParameterType.Team;
    case VariableType.Player:
      // A player stands in for its biped where an object is expected.
      return spec === ParameterType.Player || spec === ParameterType.Object;
    case VariableType.Object:
      return spec === ParameterType.Object;
    default:
      return true;
  }
};

/**
 * Whether an operand already written could be this spec. Only rejects clear
 * mismatches (a keyword another form uses, a variable of another type, a
 * literal of the wrong kind), so half-typed operands still count.
 */
const nodeMatches = (
  node: ASTParameterNode,
  spec: ParameterSpec,
  keywords: ReadonlySet<string>,
  snapshot: AnalysisSnapshot
): boolean => {
  if (node.kind === SyntaxKind.INVALID) {
    return true;
  }
  if (typeof spec === "object") {
    if (spec.kind === "keyword") {
      return node.kind === SyntaxKind.KEYWORD && node.value === spec.value;
    }
    return true;
  }
  if (spec === ParameterType.Keyword) {
    return node.kind === SyntaxKind.KEYWORD;
  }
  if (node.kind === SyntaxKind.KEYWORD) {
    return !keywords.has(node.value);
  }
  if (
    node.kind === SyntaxKind.INTEGER ||
    node.kind === SyntaxKind.FLOATING_POINT
  ) {
    return NUMERIC.has(spec);
  }
  // `none` stands in for any object, player or team.
  if (node.kind === SyntaxKind.REFERENCE && node.identifier !== "none") {
    const symbol = snapshot.ast.symbolTable.getSymbol(node.symbolId);
    if (symbol?.kind === SymbolKind.Variable && VARIABLE_SPECS.has(spec)) {
      return variableFits(symbol.type, spec);
    }
    if (
      symbol?.kind === SymbolKind.Constant ||
      symbol?.kind === SymbolKind.GameOption
    ) {
      return NUMERIC.has(spec);
    }
  }
  return true;
};

/** Every keyword literal the signatures use, to tell them from names. */
const keywordLiterals = (
  signatures: readonly ParameterSignature[]
): Set<string> => {
  const keywords = new Set<string>();
  for (const signature of signatures) {
    for (const slot of signature) {
      if (isOptional(slot)) {
        keywords.add(slot.name);
        continue;
      }
      for (const spec of slotSpecs(slot)) {
        if (typeof spec === "object" && spec.kind === "keyword") {
          keywords.add(spec.value);
        }
      }
    }
  }
  return keywords;
};

const placeholdersOf = (
  node: ASTParameterNode | undefined,
  snapshot: AnalysisSnapshot
): ParameterType[] => {
  const stringNode =
    node?.kind === SyntaxKind.DYNAMIC_STRING ? node.string : node;
  if (stringNode?.kind === SyntaxKind.QUOTED_STRING) {
    return scanDynamicStringPlaceholders(stringNode.value);
  }
  if (stringNode?.kind === SyntaxKind.REFERENCE) {
    const symbol = snapshot.ast.symbolTable.getSymbol(stringNode.symbolId);
    if (symbol?.kind === SymbolKind.String) {
      const text =
        symbol.languageContents.english ??
        Object.values(symbol.languageContents).find(
          (content) => content !== undefined
        );
      return text === undefined ? [] : scanDynamicStringPlaceholders(text);
    }
  }
  return [];
};

/**
 * Walk one signature over the written operands. Returns the plan at
 * `slotIndex`, or `undefined` when the operands don't fit the signature.
 */
const planSignature = (
  signature: ParameterSignature,
  parameters: readonly ASTParameterNode[],
  slotIndex: number,
  snapshot: AnalysisSnapshot,
  keywords: ReadonlySet<string>,
  offset: number
): SlotPlan[] | undefined => {
  const walk = (slot: number, param: number): SlotPlan[] | undefined => {
    if (param === slotIndex) {
      if (slot >= signature.length) {
        return [{ kind: "end" }];
      }
      const current = signature[slot]!;
      if (isOptional(current)) {
        // Either the optional keyword here, or whatever follows it.
        const rest = walk(slot + 1, param) ?? [];
        return [
          { kind: "specs", specs: [{ kind: "keyword", value: current.name }] },
          ...rest,
        ];
      }
      return [{ kind: "specs", specs: slotSpecs(current) }];
    }
    const node = parameters[param];
    if (node === undefined || slot >= signature.length) {
      return;
    }
    const current = signature[slot]!;
    if (isOptional(current)) {
      const present =
        node.kind === SyntaxKind.KEYWORD && node.value === current.name;
      if (!present) {
        return walk(slot + 1, param);
      }
      if (current.specs === undefined) {
        return walk(slot + 1, param + 1);
      }
      if (param + 1 === slotIndex) {
        return [{ kind: "specs", specs: current.specs }];
      }
      return walk(slot + 1, param + 2);
    }
    const specs = slotSpecs(current);
    if (specs.includes(ParameterType.DynamicString)) {
      // Replacements follow the string. A dynamic-string node holds them
      // (missing ones as placeholders); otherwise they are the next operands.
      const placeholders = placeholdersOf(node, snapshot);
      const dynamic = node.kind === SyntaxKind.DYNAMIC_STRING;
      const filled = dynamic
        ? node.replacements.filter(
            (replacement) =>
              replacement.kind !== SyntaxKind.INVALID &&
              replacement.location.end.localOffset < offset
          ).length
        : 0;
      const index = filled + (slotIndex - param - 1);
      if (index < placeholders.length) {
        return [{ kind: "replacement", type: placeholders[index]! }];
      }
      const after = param + 1 + (dynamic ? 0 : placeholders.length);
      return after > slotIndex ? [{ kind: "end" }] : walk(slot + 1, after);
    }
    if (!specs.some((spec) => nodeMatches(node, spec, keywords, snapshot))) {
      return;
    }
    return walk(slot + 1, param + 1);
  };
  return walk(0, 0);
};

/**
 * The plan for `slotIndex` across every signature the written operands fit.
 * `undefined` when no signature fits (let the caller fall back).
 */
export const planSlot = (
  signatures: readonly ParameterSignature[],
  parameters: readonly ASTParameterNode[],
  slotIndex: number,
  snapshot: AnalysisSnapshot,
  /** Cursor offset, to tell typed replacements from missing ones. */
  offset: number
): SlotPlan | undefined => {
  const specs: ParameterSpec[] = [];
  let replacement: ParameterType | undefined;
  let ended = false;
  let matched = false;
  const keywords = keywordLiterals(signatures);
  for (const signature of signatures) {
    const plans = planSignature(
      signature,
      parameters,
      slotIndex,
      snapshot,
      keywords,
      offset
    );
    if (plans === undefined) {
      continue;
    }
    matched = true;
    for (const plan of plans) {
      if (plan.kind === "end") {
        ended = true;
      } else if (plan.kind === "replacement") {
        replacement ??= plan.type;
      } else {
        specs.push(...plan.specs);
      }
    }
    // The parser takes the first form that fits, so a form complete here
    // hides longer forms after it (`set_progress_bar <object> no_one`).
    if (ended) {
      break;
    }
  }
  if (!matched) {
    return;
  }
  if (replacement !== undefined) {
    return { kind: "replacement", type: replacement };
  }
  if (specs.length > 0) {
    return { kind: "specs", specs };
  }
  return ended ? { kind: "end" } : undefined;
};

/** Completion items for a plan. */
export const suggestPlan = (
  ctx: ActionCompletionContext | ConditionCompletionContext,
  plan: SlotPlan
): CompletionItem[] => {
  if (plan.kind === "end") {
    return [];
  }
  if (plan.kind === "replacement") {
    return suggestTyped(ctx, plan.type);
  }
  const keywords: string[] = [];
  const types: ParameterType[] = [];
  const items: CompletionItem[] = [];
  for (const spec of plan.specs) {
    if (typeof spec === "number") {
      if (spec !== ParameterType.Keyword && !types.includes(spec)) {
        types.push(spec);
      }
    } else if (spec.kind === "keyword") {
      if (!keywords.includes(spec.value)) {
        keywords.push(spec.value);
      }
    } else {
      items.push(...suggestObjectList(ctx, spec.objectType, { quoted: true }));
    }
  }
  if (keywords.length > 0) {
    items.unshift(...suggestKeywords(ctx, keywords, "enumMember"));
  }
  if (types.length > 0) {
    items.push(...suggestTyped(ctx, types));
  }
  const seen = new Set<string>();
  return items.filter((item) => {
    if (seen.has(item.label)) {
      return false;
    }
    seen.add(item.label);
    return true;
  });
};

/**
 * The operands already written before the cursor, with a dynamic string's
 * finished `%` replacements as operands of their own.
 */
const operandsBefore = (
  parameters: readonly ASTParameterNode[],
  slotIndex: number,
  offset: number
): ASTParameterNode[] => {
  const operands: ASTParameterNode[] = [];
  for (const [index, node] of parameters.entries()) {
    if (index > slotIndex) {
      break;
    }
    if (node.kind !== SyntaxKind.DYNAMIC_STRING) {
      if (index < slotIndex) {
        operands.push(node);
      }
      continue;
    }
    if (node.string.location.end.localOffset < offset) {
      operands.push(
        node.string,
        ...node.replacements.filter(
          (replacement) =>
            replacement.kind !== SyntaxKind.INVALID &&
            replacement.location.end.localOffset < offset
        )
      );
    }
  }
  return operands;
};

/** The operand an item becomes once accepted, as the parser would read it. */
const nodeForItem = (
  ctx: ActionCompletionContext | ConditionCompletionContext,
  entry: CompletionItem
): ASTParameterNode => {
  const { location } = ctx.statement.name;
  if (ctx.prefix.memberOf === undefined) {
    if (entry.kind === "enumMember" || entry.kind === "keyword") {
      return { kind: SyntaxKind.KEYWORD, value: entry.label, location };
    }
    const symbol = ctx.snapshot.ast.symbolTable
      .toArray()
      .find((candidate) => candidate.name === entry.label);
    if (symbol !== undefined) {
      return {
        kind: SyntaxKind.REFERENCE,
        identifier: entry.label,
        symbolId: symbol.id,
        location,
      };
    }
  }
  return { kind: SyntaxKind.INVALID, location };
};

/** Whether anything but a comment follows the token at the cursor. */
const hasOperandsAfterCursor = (
  ctx: ActionCompletionContext | ConditionCompletionContext
): boolean => {
  const { source } = ctx.snapshot;
  const lineEnd = source.indexOf("\n", ctx.offset);
  const rest = source.slice(ctx.offset, lineEnd === -1 ? undefined : lineEnd);
  return REST_OF_LINE_OPERANDS.test(rest);
};

/** Skips the rest of the token being replaced, then wants a non-comment. */
const REST_OF_LINE_OPERANDS = /^[\w.]*\s*[^\s;]/;

/**
 * Reopen suggestions after accepting an item the statement needs more operands
 * after. `needsMore` decides per item: `everyone` may finish a statement that
 * `player` does not.
 */
export const continueToNextOperand = (
  ctx: ActionCompletionContext | ConditionCompletionContext,
  items: CompletionItem[],
  needsMore: (entry: CompletionItem) => boolean
): CompletionItem[] => {
  // A space inside quotes would become part of the string.
  if (ctx.prefix.quoted || hasOperandsAfterCursor(ctx)) {
    return items;
  }
  return items.map((entry) =>
    needsMore(entry) ? withContinueCompletion(entry) : entry
  );
};

/** {@link continueToNextOperand}, going by the parser's signatures. */
export const continueBySignatures = (
  ctx: ActionCompletionContext | ConditionCompletionContext,
  items: CompletionItem[],
  signatures: readonly ParameterSignature[],
  parameters: readonly ASTParameterNode[]
): CompletionItem[] => {
  const before = operandsBefore(parameters, ctx.slotIndex, ctx.offset);
  const keywords = keywordLiterals(signatures);
  return continueToNextOperand(ctx, items, (entry) => {
    const operands = [...before, nodeForItem(ctx, entry)];
    // The parser takes the first form that fits. Stop where that form is
    // complete, or has only optional operands left.
    for (const signature of signatures) {
      const plans = planSignature(
        signature,
        operands,
        operands.length,
        ctx.snapshot,
        keywords,
        ctx.offset
      );
      if (plans !== undefined) {
        return !plans.some((plan) => plan.kind === "end");
      }
    }
    return false;
  });
};

export const actionSignatures = (
  snapshot: AnalysisSnapshot,
  name: string
): readonly ParameterSignature[] | undefined =>
  repositoriesFor(snapshot).actions.getSignatures(name);

export const conditionSignatures = (
  snapshot: AnalysisSnapshot,
  name: string
): readonly ParameterSignature[] | undefined =>
  repositoriesFor(snapshot).conditions.getSignatures(name);
