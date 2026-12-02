import type { MegaloCompilerContext } from "src/context";
import type { Diagnostics } from "src/diagnostics";
import { diagnosticMessages } from "src/diagnostics/messages";
import type { AST } from "src/frontend/abstract-syntax-tree";
import { SyntaxKind } from "src/frontend/abstract-syntax-tree/kinds";
import type { ASTDynamicStringNode } from "src/frontend/abstract-syntax-tree/parameters/types/dynamic-string";

const isDynamicString = (value: object): value is ASTDynamicStringNode =>
  "kind" in value &&
  value.kind === SyntaxKind.DYNAMIC_STRING &&
  "replacements" in value &&
  Array.isArray(value.replacements);

/**
 * Reports every dynamic string with more `%` replacements than the version's
 * `dynamicStringTokens` limit (MegaloEdit: "Too many replacement tokens!").
 * Runs on the AST before lowering, so every action that takes a dynamic
 * string is covered.
 */
export const assertDynamicStringTokens = (
  frontend: MegaloCompilerContext,
  ast: AST,
  diagnostics: Diagnostics
): void => {
  const max = frontend.versionConfiguration.limits.dynamicStringTokens;
  const visited = new Set<object>();
  const stack: unknown[] = [...ast.elements];

  while (stack.length > 0) {
    const value = stack.pop();
    if (typeof value !== "object" || value === null || visited.has(value)) {
      continue;
    }
    visited.add(value);

    if (isDynamicString(value) && value.replacements.length > max) {
      diagnostics.addError(
        diagnosticMessages.tooManyDynamicStringTokens(
          max,
          value.replacements.length
        ),
        value.location
      );
    }

    for (const child of Object.values(value)) {
      if (typeof child === "object" && child !== null) {
        stack.push(child);
      }
    }
  }
};
