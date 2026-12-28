import type { StringTableElementNode } from "src/frontend/abstract-syntax-tree/elements/string_table";
import {
  STRING_TABLE_LANGUAGES,
  type StringTableLanguage,
} from "src/frontend/language-configuration/omni/strings";
import { SymbolKind } from "src/frontend/symbol-table";
import { enclosingBlocksAreClosed } from "src/language-service/completion/block-closed";
import { isSameLineAs } from "src/language-service/completion/elements/property";
import {
  filterByPrefix,
  forReplacingToken,
  snippetTabstop,
  suggestKeywords,
  withBlockEndSnippet,
  withEnterBlockBody,
} from "src/language-service/completion/helpers";
import type {
  CompletionItem,
  ElementCompletionContext,
} from "src/language-service/completion/types";

const isLanguage = (value: string): value is StringTableLanguage =>
  (STRING_TABLE_LANGUAGES as readonly string[]).includes(value);

const suggestLanguages = (ctx: ElementCompletionContext): CompletionItem[] => {
  const wrap = enclosingBlocksAreClosed(ctx.snapshot, ctx.offset)
    ? withEnterBlockBody
    : withBlockEndSnippet;
  const items = STRING_TABLE_LANGUAGES.map((label, index) =>
    wrap({
      label,
      kind: "enumMember",
      // Keep the engine's order, which puts english first.
      sortText: String(index).padStart(2, "0"),
    })
  );
  // On a complete language, offer the others to switch to.
  return isLanguage(ctx.prefix.text)
    ? forReplacingToken(ctx, items)
    : filterByPrefix(items, ctx.prefix.text);
};

/** Strings declared in another language's table but not in this one. */
const suggestMissingStrings = (
  ctx: ElementCompletionContext,
  language: StringTableLanguage
): CompletionItem[] => {
  const items: CompletionItem[] = [];
  for (const entry of ctx.snapshot.ast.symbolTable.toArray()) {
    if (
      entry.kind !== SymbolKind.String ||
      entry.languageDeclarations[language] !== undefined
    ) {
      continue;
    }
    const source = STRING_TABLE_LANGUAGES.find(
      (candidate) => entry.languageDeclarations[candidate] !== undefined
    );
    if (source === undefined) {
      continue;
    }
    items.push({
      label: entry.name,
      kind: "constant",
      sortText: entry.name,
      detail: `${source}: "${entry.languageContents[source] ?? ""}"`,
      insertText: `${entry.name} "${snippetTabstop(1).trim()}"`,
      insertAsSnippet: true,
    });
  }
  return filterByPrefix(items, ctx.prefix.text);
};

export const completeStringTable = (
  ctx: ElementCompletionContext
): CompletionItem[] => {
  const element = ctx.element as StringTableElementNode;
  const lineStart = ctx.snapshot.lineStarts[ctx.prefix.range.start.line] ?? 0;
  const beforePrefix = ctx.snapshot.source.slice(
    lineStart,
    lineStart + ctx.prefix.range.start.character
  );

  if (
    isSameLineAs(ctx.snapshot, ctx.offset, element.keywordLocation) &&
    ctx.offset >= element.keywordLocation.end.localOffset
  ) {
    // Only the language goes here; nothing follows it on the header.
    return /^\s*string_table\s+$/.test(beforePrefix)
      ? suggestLanguages(ctx)
      : [];
  }

  // Past the string's name there is only its quoted text.
  if (ctx.prefix.quoted || beforePrefix.trim() !== "") {
    return [];
  }

  const { value: language } = element.language;
  return [
    ...(isLanguage(language) ? suggestMissingStrings(ctx, language) : []),
    ...suggestKeywords(ctx, ["end"], "keyword"),
  ];
};
