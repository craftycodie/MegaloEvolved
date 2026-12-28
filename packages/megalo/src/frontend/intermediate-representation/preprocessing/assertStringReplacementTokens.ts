import type { MegaloCompilerContext } from "src/context";
import { type Diagnostics, SourceLocationType } from "src/diagnostics";
import { diagnosticMessages } from "src/diagnostics/messages";
import { scanDynamicStringPlaceholders } from "src/frontend/abstract-syntax-tree/parameters";
import type { StringTableLanguage } from "src/frontend/language-configuration/omni/strings";
import {
  SymbolKind,
  type SymbolTable,
  type SymbolTableStringEntry,
} from "src/frontend/symbol-table";

const sameTokens = (a: readonly unknown[], b: readonly unknown[]): boolean =>
  a.length === b.length && a.every((token, index) => token === b[index]);

/**
 * Reports each translation of a used string whose `%` replacement tokens
 * differ (in kind, count or order) from the reference language: english when
 * declared, otherwise the first declared language. Matches MegaloEdit, which
 * only checks strings the script uses.
 *
 * Also reports a used string with tokens but no english text: MegaloEdit
 * reads tokens from english only, so it would not accept the replacement
 * values. An error without the `nonEnglishStringTokens` extension, a warning
 * with it.
 */
export const assertStringReplacementTokens = (
  frontend: MegaloCompilerContext,
  symbolTable: SymbolTable,
  diagnostics: Diagnostics
): void => {
  for (const symbol of symbolTable.toArray()) {
    if (symbol.kind !== SymbolKind.String || symbol.references.length === 0) {
      continue;
    }
    assertStringTokensMatch(symbol, diagnostics);
    assertTokensWithEnglish(
      symbol,
      diagnostics,
      frontend.megacrowExtensions.nonEnglishStringTokens
    );
  }
};

const assertStringTokensMatch = (
  symbol: SymbolTableStringEntry,
  diagnostics: Diagnostics
): void => {
  const languages = (
    Object.keys(symbol.languageContents) as StringTableLanguage[]
  ).filter((language) => symbol.languageContents[language] !== undefined);
  if (languages.length < 2) {
    return;
  }

  const referenceLanguage = languages.includes("english")
    ? "english"
    : languages[0]!;
  const referenceTokens = scanDynamicStringPlaceholders(
    symbol.languageContents[referenceLanguage]!
  );

  for (const language of languages) {
    if (language === referenceLanguage) {
      continue;
    }
    const tokens = scanDynamicStringPlaceholders(
      symbol.languageContents[language]!
    );
    const declaration = symbol.languageDeclarations[language];
    if (
      sameTokens(tokens, referenceTokens) ||
      declaration?.type !== SourceLocationType.SOURCE_CODE
    ) {
      continue;
    }
    diagnostics.addError(
      diagnosticMessages.stringReplacementTokensDiffer(symbol.name, language),
      declaration
    );
  }
};

const assertTokensWithEnglish = (
  symbol: SymbolTableStringEntry,
  diagnostics: Diagnostics,
  allowed: boolean
): void => {
  if (symbol.languageContents.english !== undefined) {
    return;
  }
  const entry = Object.entries(symbol.languageContents).find(
    ([, content]) => content !== undefined
  );
  if (
    entry === undefined ||
    scanDynamicStringPlaceholders(entry[1]).length === 0
  ) {
    return;
  }
  const declaration =
    symbol.languageDeclarations[entry[0] as StringTableLanguage];
  if (declaration?.type !== SourceLocationType.SOURCE_CODE) {
    return;
  }
  const message = diagnosticMessages.stringTokensIgnoredWithoutEnglish(
    symbol.name
  );
  if (allowed) {
    diagnostics.addWarning(message, declaration);
  } else {
    diagnostics.addError(message, declaration);
  }
};
