import type { MegaloCompilerContext } from "src/context";
import {
  spanSourceCodeLocations as locationSpan,
  type SourceCodeLocation,
} from "src/diagnostics";
import { diagnosticMessages } from "src/diagnostics/messages";
import type { ParserContext } from "src/frontend/abstract-syntax-tree/context";
import {
  type ASTConditionOperandNode,
  type ConditionOperandParser,
  isComparisonToken,
  parseIfOperand,
} from "src/frontend/abstract-syntax-tree/elements/trigger/operand";
import {
  type ASTNode,
  SyntaxKind,
} from "src/frontend/abstract-syntax-tree/kinds";
import {
  KeywordParameter,
  ObjectListParameter,
  type ParameterParser,
  type ParameterSignature,
  ParameterType,
  parameterParserBuilder,
} from "src/frontend/abstract-syntax-tree/parameters";
import {
  DISPOSITION_KEYWORDS,
  KILLER_TYPE_KEYWORDS,
} from "src/frontend/language-configuration/omni/conditions";
import { ObjectListType } from "src/frontend/object-lists";
import { type Token, TokenKind } from "src/frontend/tokens";
import type { MegaloVersion } from "src/version";

export type ConditionStatementNode = ASTNode<SyntaxKind.CONDITION> & {
  negated: boolean;
  notLocation?: SourceCodeLocation;
  unionOr: boolean;
  orLocation?: SourceCodeLocation;
  name: { value: string; location: SourceCodeLocation };
  operands: ASTConditionOperandNode[];
};

const parseConditionName = (
  ctx: ParserContext,
  anchor: Token
): ConditionStatementNode["name"] | undefined => {
  const token = ctx.peekToken();
  if (token?.kind !== TokenKind.Identifier) {
    ctx.diagnostics.addError(
      diagnosticMessages.expectedTokenKind(
        TokenKind.Identifier,
        token?.kind ?? TokenKind.None,
        token?.value ?? ""
      ),
      token?.location ?? anchor.location
    );
    return;
  }

  const nameToken = ctx.getToken();
  return {
    value: nameToken.value,
    location: nameToken.location,
  };
};

const consumeTrailingOr = (
  ctx: ParserContext
): SourceCodeLocation | undefined => {
  const token = ctx.peekToken();
  if (token?.kind === TokenKind.Identifier && token.value === "or") {
    return ctx.getToken().location;
  }

  return;
};

export const parseCondition = (
  ctx: ParserContext,
  conditionToken: Token
): ConditionStatementNode => {
  let notLocation: SourceCodeLocation | undefined;

  const maybeNot = ctx.peekToken();
  if (maybeNot?.kind === TokenKind.Identifier && maybeNot.value === "not") {
    notLocation = ctx.getToken().location;
  }

  const name = parseConditionName(ctx, conditionToken);
  if (name === undefined) {
    return {
      kind: SyntaxKind.CONDITION,
      negated: notLocation !== undefined,
      notLocation,
      unionOr: false,
      name: {
        value: "",
        location: conditionToken.location,
      },
      operands: [],
      location: conditionToken.location,
    };
  }

  const parser = ctx.conditionParserRepository.getParser(name.value);
  let operands: ReturnType<NonNullable<typeof parser>> = [];
  if (parser) {
    operands = parser(ctx, name.location);
  } else {
    ctx.diagnostics.addError(
      diagnosticMessages.unknownCondition(name.value),
      name.location
    );
  }

  const orLocation = consumeTrailingOr(ctx);

  const lastOperand = operands.at(-1);
  const endLocation =
    orLocation ??
    (lastOperand !== undefined && lastOperand.kind !== SyntaxKind.INVALID
      ? lastOperand.location
      : name.location);

  return {
    kind: SyntaxKind.CONDITION,
    negated: notLocation !== undefined,
    notLocation,
    unionOr: orLocation !== undefined,
    orLocation,
    name,
    operands,
    location: locationSpan(conditionToken.location, endLocation),
  };
};

const parseIfConditionOperands = (
  ctx: ParserContext,
  anchor: SourceCodeLocation
): ASTConditionOperandNode[] => {
  const left = parseIfOperand(ctx, anchor);

  const comparisonToken = ctx.peekToken();
  if (
    comparisonToken === undefined ||
    !isComparisonToken(comparisonToken.kind, comparisonToken.value)
  ) {
    ctx.diagnostics.addError(
      diagnosticMessages.expectedParameterType(
        "comparison operator",
        comparisonToken?.value ?? ""
      ),
      comparisonToken?.location ?? anchor
    );
    return [left];
  }

  const consumedComparison = ctx.getToken();
  const comparison: ASTConditionOperandNode = {
    kind: SyntaxKind.KEYWORD,
    value: consumedComparison.value,
    location: consumedComparison.location,
  };

  const right = parseIfOperand(ctx, anchor);
  return [left, comparison, right];
};

const asConditionParser =
  (parser: ParameterParser): ConditionOperandParser =>
  (ctx, anchor) =>
    parser(ctx, anchor);

const keywordUnion = (...values: readonly string[]) =>
  values.map((value) => KeywordParameter(value));

export class ConditionParserRepository {
  private readonly parsers = new Map<string, ConditionOperandParser>();
  private readonly signatures = new Map<
    string,
    readonly ParameterSignature[]
  >();

  private registerParser(name: string, parser: ConditionOperandParser) {
    this.parsers.set(name, parser);
  }

  private registerSignature(name: string, ...signatures: ParameterSignature[]) {
    this.signatures.set(name, signatures);
    this.registerParser(
      name,
      asConditionParser(parameterParserBuilder(...signatures))
    );
  }

  private registerParsers(_megaloVersion: MegaloVersion) {
    this.registerParser("if", parseIfConditionOperands);

    this.registerSignature("object_in_area", [
      ParameterType.Object,
      ParameterType.Object,
    ]);

    this.registerSignature("player_died", [
      ParameterType.Player,
      keywordUnion(...KILLER_TYPE_KEYWORDS),
    ]);

    this.registerSignature("team_disposition", [
      ParameterType.Team,
      keywordUnion(...DISPOSITION_KEYWORDS),
      ParameterType.Team,
    ]);

    this.registerSignature("timer_expired", [ParameterType.Timer]);

    this.registerSignature("object_is_type", [
      ParameterType.Object,
      [
        ObjectListParameter(ObjectListType.Objects),
        ParameterType.QuotedString,
        ParameterType.Keyword,
      ],
    ]);

    this.registerSignature("team_is_active", [ParameterType.Team]);
    this.registerSignature("object_out_of_bounds", [ParameterType.Object]);
    this.registerSignature("player_is_fire_team_leader", [
      ParameterType.Player,
    ]);
    this.registerSignature("player_assisted_with_kill", [
      ParameterType.Player,
      ParameterType.Player,
    ]);
    this.registerSignature("object_matches_filter", [
      ParameterType.Object,
      ParameterType.ObjectFilter,
    ]);
    this.registerSignature("player_is_active", [ParameterType.Player]);
    this.registerSignature("equipment_is_active", [ParameterType.Object]);
    this.registerSignature("player_is_spartan", [ParameterType.Player]);
    this.registerSignature("player_is_elite", [ParameterType.Player]);
    this.registerSignature("player_is_editor", [ParameterType.Player]);
    this.registerSignature("game_is_forge", []);
  }

  public constructor(frontend: MegaloCompilerContext) {
    this.registerParsers(frontend.megaloVersion);
  }

  public getParser(name: string): ConditionOperandParser | undefined {
    return this.parsers.get(name);
  }

  /** Operand signatures, for conditions parsed from signatures alone. */
  public getSignatures(
    name: string
  ): readonly ParameterSignature[] | undefined {
    return this.signatures.get(name);
  }
}
