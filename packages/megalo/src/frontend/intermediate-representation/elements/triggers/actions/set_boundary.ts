import type { SourceCodeLocation } from "src/diagnostics";
import { diagnosticMessages } from "src/diagnostics/messages";
import { SyntaxKind } from "src/frontend/abstract-syntax-tree";
import type { ASTParameterNode } from "src/frontend/abstract-syntax-tree/parameters";
import { requireKeyword } from "src/frontend/intermediate-representation/elements/triggers/helpers";
import { LowerError } from "src/frontend/intermediate-representation/error";
import {
  type Action,
  ActionType,
  BoundaryShape,
  boundaryShape,
} from "src/frontend/intermediate-representation/game/megalogamengine/megalogamengine_actions";
import type { CustomVariableReference } from "src/frontend/intermediate-representation/game/megalogamengine/megalogamengine_references";
import {
  resolveCustomVariableReference,
  resolveObjectReference,
} from "src/frontend/intermediate-representation/parameters";
import {
  asParameterLoweringContext,
  type ElementLowerContext,
} from "src/frontend/intermediate-representation/parameters/context";

const parseBoundaryShape = (
  node: ASTParameterNode,
  location: SourceCodeLocation
): BoundaryShape => {
  const name = requireKeyword(node, location).toLowerCase();
  const shape = boundaryShape.parse(name);
  if (shape === undefined) {
    throw new LowerError(
      diagnosticMessages.expectedParameterType("boundary shape", name),
      node.location
    );
  }
  return shape;
};

const isDimensionKeyword = (value: string): boolean =>
  value === "width" ||
  value === "radius" ||
  value === "length" ||
  value === "depth" ||
  value === "neg_height" ||
  value === "pos_height" ||
  value === "height";

/**
 * MegaloEdit uses positional custom vars after the shape. Docs-style keyword
 * forms (`width N`, `radius N`, …) are also accepted.
 */
const collectBoundaryDimensions = (
  parameters: ASTParameterNode[],
  startIndex: number,
  paramCtx: ReturnType<typeof asParameterLoweringContext>,
  location: SourceCodeLocation
): {
  positional: CustomVariableReference[];
  byKeyword: Map<string, CustomVariableReference>;
} => {
  const byKeyword = new Map<string, CustomVariableReference>();
  const positional: CustomVariableReference[] = [];

  for (let i = startIndex; i < parameters.length; i++) {
    const parameter = parameters[i]!;
    if (
      parameter.kind === SyntaxKind.KEYWORD &&
      isDimensionKeyword(parameter.value)
    ) {
      const valueNode = parameters[i + 1];
      if (valueNode === undefined) {
        throw new LowerError(
          diagnosticMessages.invalidParameterCount(i + 2, parameters.length),
          location
        );
      }
      byKeyword.set(
        parameter.value,
        resolveCustomVariableReference(valueNode, paramCtx)
      );
      i++;
      continue;
    }
    positional.push(resolveCustomVariableReference(parameter, paramCtx));
  }

  return { positional, byKeyword };
};

export const lowerSetBoundary = (
  parameters: ASTParameterNode[],
  ctx: ElementLowerContext,
  location: SourceCodeLocation
): Action => {
  if (parameters.length < 2) {
    throw new LowerError(
      diagnosticMessages.invalidParameterCount(2, parameters.length),
      location
    );
  }
  const paramCtx = asParameterLoweringContext(ctx);
  const object = resolveObjectReference(parameters[0]!, paramCtx);
  const shape = parseBoundaryShape(parameters[1]!, location);

  if (shape === BoundaryShape.none) {
    // MegaloEdit reads nothing after `none`.
    if (parameters.length > 2) {
      throw new LowerError(
        diagnosticMessages.invalidParameterCount(2, parameters.length),
        parameters[2]!.location
      );
    }
    return {
      type: ActionType.set_boundary,
      parameters: {
        object,
        shape: BoundaryShape.none,
      },
    };
  }

  const { positional, byKeyword } = collectBoundaryDimensions(
    parameters,
    2,
    paramCtx,
    location
  );

  switch (shape) {
    case BoundaryShape.sphere: {
      const radius = byKeyword.get("radius") ?? positional[0];
      if (radius === undefined) {
        throw new LowerError(
          diagnosticMessages.expectedParameterType("radius", ""),
          location
        );
      }
      return {
        type: ActionType.set_boundary,
        parameters: { object, shape, radius },
      };
    }
    case BoundaryShape.box: {
      const width = byKeyword.get("width") ?? positional[0];
      const depth =
        byKeyword.get("length") ?? byKeyword.get("depth") ?? positional[1];
      const negHeight = byKeyword.get("neg_height") ?? positional[2];
      const posHeight =
        byKeyword.get("pos_height") ??
        byKeyword.get("height") ??
        positional[3] ??
        // Keyword forms may give one `height`; positional forms list both.
        (byKeyword.size > 0 ? negHeight : undefined);
      if (
        width === undefined ||
        depth === undefined ||
        negHeight === undefined ||
        posHeight === undefined
      ) {
        throw new LowerError(
          diagnosticMessages.expectedParameterType(
            "box boundary dimensions",
            ""
          ),
          location
        );
      }
      return {
        type: ActionType.set_boundary,
        parameters: {
          object,
          shape,
          width,
          depth,
          negHeight,
          posHeight,
        },
      };
    }
    case BoundaryShape.cylinder: {
      const radius = byKeyword.get("radius") ?? positional[0];
      const negHeight = byKeyword.get("neg_height") ?? positional[1];
      const posHeight =
        byKeyword.get("pos_height") ??
        byKeyword.get("height") ??
        positional[2] ??
        // Keyword forms may give one `height`; positional forms list both.
        (byKeyword.size > 0 ? negHeight : undefined);
      if (
        radius === undefined ||
        negHeight === undefined ||
        posHeight === undefined
      ) {
        throw new LowerError(
          diagnosticMessages.expectedParameterType(
            "cylinder boundary dimensions",
            ""
          ),
          location
        );
      }
      return {
        type: ActionType.set_boundary,
        parameters: {
          object,
          shape,
          radius,
          negHeight,
          posHeight,
        },
      };
    }
  }
};
