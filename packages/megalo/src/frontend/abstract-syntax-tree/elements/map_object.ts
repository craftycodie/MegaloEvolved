import type { SourceCodeLocation } from "src/diagnostics";
import { diagnosticMessages } from "src/diagnostics/messages";
import {
  type ASTErrorNode,
  type ASTIntegerNode,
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
import type { ASTKeywordParameterNode } from "src/frontend/abstract-syntax-tree/parameters";
import {
  type ASTStringLiteralOrReference,
  parseStringLiteralOrReference,
} from "src/frontend/abstract-syntax-tree/parameters/string_literal_or_reference";
import { objectTeamFilter } from "src/frontend/intermediate-representation/game/megalogamengine/megalogamengine_map_objects";
import {
  isMapObjectPropertyKey,
  MAP_OBJECT_PROPERTY_KEYS,
  type MapObjectPropertyKey,
} from "src/frontend/language-configuration/omni/map_object";
import { ObjectListType } from "src/frontend/object-lists";
import type { SymbolId } from "src/frontend/symbol-table";
import { type Token, TokenKind } from "src/frontend/tokens";

interface MapObjectFilterNameNode {
  location: SourceCodeLocation;
  symbolId: SymbolId;
  value: string;
}

export type MapObjectPropertyValueNode =
  | ASTStringLiteralOrReference
  | ASTKeywordParameterNode
  | ASTIntegerNode;

export interface MapObjectPropertyNode {
  key: MapObjectPropertyKey;
  location: SourceCodeLocation;
  value: MapObjectPropertyValueNode;
}

export type MapObjectElementNode = ASTElementBase<ElementKind.MAP_OBJECT> & {
  filterName: MapObjectFilterNameNode | ASTErrorNode;
  properties: MapObjectPropertyNode[];
};

const consumeValueTokenIfPresent = (ctx: ParserContext): void => {
  const next = ctx.peekToken();
  if (next && !(next.kind === TokenKind.Identifier && next.value === "end")) {
    ctx.getToken();
  }
};

const parseFilterName = (
  ctx: ParserContext,
  elementToken: Token
): MapObjectElementNode["filterName"] => {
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

  const filterName = parseIdentifier(ctx, elementToken);
  if (isAstErrorNode(filterName)) {
    return filterName;
  }

  const symbolId = ctx.symbolParser.addObjectFilterToScope(
    filterName.value,
    filterName.location
  );

  return {
    value: filterName.value,
    location: filterName.location,
    symbolId,
  };
};

const parseTypePropertyValue = (
  ctx: ParserContext,
  anchor: Token
): ASTReferenceNode | ASTErrorNode => {
  const token = ctx.getToken();
  // In this instance, the ObjectList is referenced with a quoted string.
  // Megalo is inconsistent with this.
  if (token.kind !== TokenKind.QuotedString) {
    ctx.diagnostics.addError(
      // TODO: make a custom diagnostic message for this
      // We should explain that quotes are needed.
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
  }

  const symbolId = ctx.symbolParser.lookupObjectListItem(
    ObjectListType.Objects,
    token.value
  );
  if (symbolId === undefined) {
    ctx.diagnostics.addError(
      diagnosticMessages.invalidObjectType(),
      token.location
    );
    return {
      kind: SyntaxKind.INVALID,
      location: token.location,
    };
  }

  ctx.symbolParser.recordReference(symbolId, token.location);
  return {
    kind: SyntaxKind.REFERENCE,
    identifier: token.value,
    symbolId,
    location: token.location,
  };
};

const parseTeamPropertyValue = (
  ctx: ParserContext,
  anchor: Token
): ASTKeywordParameterNode | ASTErrorNode => {
  const token = ctx.getToken();
  if (token.kind === TokenKind.Identifier) {
    return {
      kind: SyntaxKind.KEYWORD,
      value: token.value,
      location: token.location,
    };
  }

  // MegaloEdit.exe: Expected a valid team designator or 'each' (for any token).
  ctx.diagnostics.addError(
    diagnosticMessages.expectedOneOf(
      objectTeamFilter.names.map((name) => `'${name}'`),
      token.value
    ),
    token.location
  );
  return {
    kind: SyntaxKind.INVALID,
    location: anchor.location,
  };
};

const parseIntegerPropertyValue = (
  ctx: ParserContext,
  anchor: Token
): ASTIntegerNode | ASTErrorNode => {
  const token = ctx.getToken();
  if (token.kind === TokenKind.Integer) {
    return {
      kind: SyntaxKind.INTEGER,
      value: Number.parseInt(token.value, 10),
      location: token.location,
    };
  }

  ctx.diagnostics.addError(
    diagnosticMessages.expectedTokenKind(
      TokenKind.Integer,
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

const parsePropertyValue = (
  ctx: ParserContext,
  anchor: Token,
  key: MapObjectPropertyKey
): MapObjectPropertyValueNode => {
  const next = ctx.peekToken();
  if (key !== "label" && (next === undefined || isEndToken(next))) {
    // Leave `end` to close the block; `label` does this itself.
    ctx.diagnostics.addError(
      key === "team"
        ? diagnosticMessages.expectedOneOf(
            objectTeamFilter.names.map((name) => `'${name}'`),
            next?.value ?? ""
          )
        : diagnosticMessages.expectedTokenKind(
            key === "type" ? TokenKind.QuotedString : TokenKind.Integer,
            next?.kind ?? TokenKind.None,
            next?.value ?? ""
          ),
      anchor.location
    );
    return { kind: SyntaxKind.INVALID, location: anchor.location };
  }
  switch (key) {
    case "label":
      return parseStringLiteralOrReference(ctx, anchor);
    case "type":
      return parseTypePropertyValue(ctx, anchor);
    case "team":
      return parseTeamPropertyValue(ctx, anchor);
    case "user_data":
    case "min":
      return parseIntegerPropertyValue(ctx, anchor);
    default:
      return {
        kind: SyntaxKind.INVALID,
        location: anchor.location,
      };
  }
};

export const mapObjectParser = (
  ctx: ParserContext,
  elementToken: Token
): MapObjectElementNode => {
  const filterName = parseFilterName(ctx, elementToken);
  const properties: MapObjectPropertyNode[] = [];

  while (ctx.hasMore()) {
    const token = ctx.peekToken();
    if (!token) {
      break;
    }

    if (isEndToken(token)) {
      const endToken = ctx.getToken();
      return {
        kind: SyntaxKind.ELEMENT,
        elementKind: ElementKind.MAP_OBJECT,
        keywordLocation: elementToken.location,
        filterName,
        properties,
        location: locationSpan(elementToken.location, endToken.location),
      };
    }

    const key = parseIdentifier(ctx, elementToken);
    if (isAstErrorNode(key)) {
      consumeValueTokenIfPresent(ctx);
      continue;
    }

    if (!isMapObjectPropertyKey(key.value)) {
      // MegaloEdit.exe: Expected 'label', 'type', 'user_data', 'team', 'min', or 'end'
      ctx.diagnostics.addError(
        diagnosticMessages.expectedOneOf(
          [...MAP_OBJECT_PROPERTY_KEYS, "end"],
          key.value
        ),
        key.location
      );
      consumeValueTokenIfPresent(ctx);
      continue;
    }

    const value = parsePropertyValue(ctx, elementToken, key.value);
    if (
      key.value === "label" &&
      value.kind !== SyntaxKind.INVALID &&
      !isAstErrorNode(filterName)
    ) {
      ctx.symbolParser.markObjectFilterLabelled(filterName.symbolId);
    }
    properties.push({
      key: key.value,
      value,
      location: key.location,
    });
  }

  ctx.diagnostics.addError(
    diagnosticMessages.expectedEndBeforeEof(),
    elementToken.location
  );
  return {
    kind: SyntaxKind.ELEMENT,
    elementKind: ElementKind.MAP_OBJECT,
    keywordLocation: elementToken.location,
    filterName,
    properties,
    location: locationSpan(
      elementToken.location,
      ctx.peekToken(-1)?.location ?? elementToken.location
    ),
  };
};
