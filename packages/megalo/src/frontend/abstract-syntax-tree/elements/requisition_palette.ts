import { type SourceCodeLocation, SourceLocationType } from "src/diagnostics";
import { diagnosticMessages } from "src/diagnostics/messages";
import {
  type ASTErrorNode,
  type ASTIntegerNode,
  type ASTNode,
  type ASTReferenceNode,
  SyntaxKind,
} from "src/frontend/abstract-syntax-tree";
import type { ParserContext } from "src/frontend/abstract-syntax-tree/context";
import {
  type ASTElementBase,
  ElementKind,
} from "src/frontend/abstract-syntax-tree/elements";
import {
  isEndToken,
  locationSpan,
  parseIdentifier,
} from "src/frontend/abstract-syntax-tree/elements/game_options/shared";
import { isAstErrorNode } from "src/frontend/abstract-syntax-tree/kinds";
import {
  type ASTKeywordParameterNode,
  ObjectListParameter,
  ParameterType,
  tryParseParameterValue,
} from "src/frontend/abstract-syntax-tree/parameters";
import { ObjectListType } from "src/frontend/object-lists";
import { type Token, TokenKind } from "src/frontend/tokens";

interface RequisitionPaletteIdentifierNode {
  location: SourceCodeLocation;
  value: string;
}

type RequisitionPaletteNameNode =
  | RequisitionPaletteIdentifierNode
  | ASTErrorNode;

type RequisitionPaletteItemNameNode =
  | (ASTNode<SyntaxKind.QUOTED_STRING> & { value: string })
  | ASTReferenceNode
  | ASTErrorNode;

export type RequisitionPaletteBaselineNode =
  | ASTKeywordParameterNode
  | ASTErrorNode;

export type RequisitionPaletteItemStateNode =
  | ASTKeywordParameterNode
  | ASTIntegerNode
  | ASTErrorNode;

export interface RequisitionPaletteItemNode {
  keywordLocation: SourceCodeLocation;
  location: SourceCodeLocation;
  name: RequisitionPaletteItemNameNode;
  state: RequisitionPaletteItemStateNode;
}

export type RequisitionPaletteElementNode =
  ASTElementBase<ElementKind.REQUISITION_PALETTE> & {
    name: RequisitionPaletteNameNode;
    baseline?: RequisitionPaletteBaselineNode;
    /** Every `baseline` keyword; the last one's value is used. */
    baselineKeywords: SourceCodeLocation[];
    items: RequisitionPaletteItemNode[];
  };

const parsePaletteName = (
  ctx: ParserContext,
  elementToken: Token
): RequisitionPaletteElementNode["name"] => {
  const next = ctx.peekToken();
  if (
    !next ||
    next.kind !== TokenKind.Identifier ||
    next.location.start.line !== elementToken.location.start.line
  ) {
    ctx.diagnostics.addError(
      diagnosticMessages.expectedTokenKind(
        TokenKind.Identifier,
        next?.kind ?? TokenKind.None,
        next?.value ?? ""
      ),
      elementToken.location
    );
    return {
      kind: SyntaxKind.INVALID,
      location: elementToken.location,
    };
  }

  const name = parseIdentifier(ctx, elementToken);
  if (isAstErrorNode(name)) {
    return name;
  }

  ctx.symbolParser.addRequisitionPaletteToScope(name.value, name.location);
  return {
    value: name.value,
    location: name.location,
  };
};

/** The block's `end` (or the end of the file) comes where a value should be. */
const isValueMissing = (ctx: ParserContext): boolean => {
  const next = ctx.peekToken();
  return next === undefined || isEndToken(next);
};

const missingValue = (
  ctx: ParserContext,
  expected: TokenKind,
  location: SourceCodeLocation
): ASTErrorNode => {
  const next = ctx.peekToken();
  ctx.diagnostics.addError(
    diagnosticMessages.expectedTokenKind(
      expected,
      next?.kind ?? TokenKind.None,
      next?.value ?? ""
    ),
    location
  );
  return { kind: SyntaxKind.INVALID, location };
};

const parseItemName = (
  ctx: ParserContext,
  anchor: Token
): RequisitionPaletteItemNameNode => {
  if (isValueMissing(ctx)) {
    return missingValue(ctx, TokenKind.QuotedString, anchor.location);
  }
  const objectListNode = tryParseParameterValue(
    ctx,
    ObjectListParameter(ObjectListType.Objects)
  );
  if (
    objectListNode !== undefined &&
    objectListNode.kind === SyntaxKind.REFERENCE
  ) {
    return objectListNode;
  }

  const quoted = tryParseParameterValue(ctx, ParameterType.QuotedString);
  if (quoted !== undefined && quoted.kind === SyntaxKind.QUOTED_STRING) {
    return quoted;
  }

  const token = ctx.getToken();
  ctx.diagnostics.addError(
    diagnosticMessages.expectedTokenKind(
      TokenKind.QuotedString,
      token.kind,
      token.value
    ),
    token.location
  );
  return {
    kind: SyntaxKind.INVALID,
    location: anchor.location,
  };
};

const parseItemState = (
  ctx: ParserContext,
  anchor: Token
): RequisitionPaletteItemStateNode => {
  if (isValueMissing(ctx)) {
    return missingValue(ctx, TokenKind.Identifier, anchor.location);
  }
  const token = ctx.peekToken();
  if (token?.kind === TokenKind.Integer) {
    const integerToken = ctx.getToken();
    return {
      kind: SyntaxKind.INTEGER,
      value: Number(integerToken.value),
      location: integerToken.location,
    };
  }
  if (token?.kind === TokenKind.Identifier) {
    const identifierToken = ctx.getToken();
    return {
      kind: SyntaxKind.KEYWORD,
      value: identifierToken.value,
      location: identifierToken.location,
    };
  }

  const consumed = ctx.getToken();
  ctx.diagnostics.addError(
    diagnosticMessages.expectedTokenKind(
      TokenKind.Identifier,
      consumed.kind,
      consumed.value
    ),
    consumed.location
  );
  return {
    kind: SyntaxKind.INVALID,
    location: anchor.location,
  };
};

const parseBaseline = (
  ctx: ParserContext,
  anchor: Token
): RequisitionPaletteBaselineNode => {
  if (isValueMissing(ctx)) {
    return missingValue(ctx, TokenKind.Identifier, anchor.location);
  }
  const token = ctx.getToken();
  if (token.kind === TokenKind.Identifier) {
    return {
      kind: SyntaxKind.KEYWORD,
      value: token.value,
      location: token.location,
    };
  }

  ctx.diagnostics.addError(
    diagnosticMessages.expectedTokenKind(
      TokenKind.Identifier,
      token.kind,
      token.value
    ),
    token.location
  );
  return {
    kind: SyntaxKind.INVALID,
    location: anchor.location,
  };
};

const parseItem = (
  ctx: ParserContext,
  elementToken: Token,
  itemKeyword: { value: string; location: SourceCodeLocation }
): RequisitionPaletteItemNode => {
  const name = parseItemName(ctx, elementToken);
  const state = parseItemState(ctx, elementToken);

  return {
    keywordLocation: itemKeyword.location,
    name,
    state,
    location: {
      type: SourceLocationType.SOURCE_CODE,
      start: itemKeyword.location.start,
      // Error nodes sit on the element keyword, before the item.
      end: ([state, name].find((node) => !isAstErrorNode(node)) ?? itemKeyword)
        .location.end,
    },
  };
};

export const requisitionPaletteParser = (
  ctx: ParserContext,
  elementToken: Token
): RequisitionPaletteElementNode => {
  const name = parsePaletteName(ctx, elementToken);
  let baseline: RequisitionPaletteBaselineNode | undefined;
  const baselineKeywords: SourceCodeLocation[] = [];
  const items: RequisitionPaletteItemNode[] = [];

  while (ctx.hasMore()) {
    const token = ctx.peekToken();
    if (!token) {
      break;
    }

    if (isEndToken(token)) {
      const endToken = ctx.getToken();
      return {
        kind: SyntaxKind.ELEMENT,
        elementKind: ElementKind.REQUISITION_PALETTE,
        keywordLocation: elementToken.location,
        name,
        baseline,
        baselineKeywords,
        items,
        location: locationSpan(elementToken.location, endToken.location),
      };
    }

    const keyword = parseIdentifier(ctx, elementToken);
    if (isAstErrorNode(keyword)) {
      continue;
    }

    if (keyword.value === "baseline") {
      baselineKeywords.push(keyword.location);
      baseline = parseBaseline(ctx, elementToken);
      continue;
    }

    if (keyword.value === "item") {
      items.push(parseItem(ctx, elementToken, keyword));
      continue;
    }

    ctx.diagnostics.addError(
      diagnosticMessages.expectedParameterType(
        "baseline, item, or end",
        keyword.value
      ),
      keyword.location
    );
  }

  ctx.diagnostics.addError(
    diagnosticMessages.expectedEndBeforeEof(),
    elementToken.location
  );
  return {
    kind: SyntaxKind.ELEMENT,
    elementKind: ElementKind.REQUISITION_PALETTE,
    keywordLocation: elementToken.location,
    name,
    baseline,
    baselineKeywords,
    items,
    location: locationSpan(
      elementToken.location,
      ctx.peekToken(-1)?.location ?? elementToken.location
    ),
  };
};
