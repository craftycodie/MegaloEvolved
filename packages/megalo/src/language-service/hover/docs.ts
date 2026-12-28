import type { HoverContribution } from "src/language-service/hover/types";
import { getLocale } from "src/localization";

/** Public docs of the latest release (`.github/workflows/pages.yml`). */
export const DOCS_SITE_URL =
  "https://craftycodie.github.io/MegaloEvolved/docs/";

const KEYWORD_PAGES: Record<string, string> = {
  action: "language/elements/trigger/action",
  begin: "language/elements/begin",
  condition: "language/elements/trigger/condition",
  not: "language/elements/trigger/condition",
};

const pageName = (id: string): string => id.replaceAll("_", "-");

/**
 * Docs page for a hover, relative to the docs root and without a locale.
 * Conditions share one page; an element's properties are on its own page.
 */
export const docsPathForContribution = ({
  kind,
  id,
}: Pick<HoverContribution, "id" | "kind">): string | undefined => {
  switch (kind) {
    case "action":
      return `language/actions/${pageName(id)}`;
    case "condition":
      return KEYWORD_PAGES.condition;
    case "element":
      return `language/elements/${pageName(id)}`;
    case "keyword":
      return KEYWORD_PAGES[id];
    case "param": {
      const [element, param] = id.split(".");
      return element === undefined || param === "end"
        ? undefined
        : `language/elements/${pageName(element)}`;
    }
    default: {
      const _exhaustive: never = kind;
      return _exhaustive;
    }
  }
};

/** Public URL of a hover's docs page in the active locale. */
export const docsUrlForContribution = (
  contribution: Pick<HoverContribution, "id" | "kind">
): string | undefined => {
  const path = docsPathForContribution(contribution);
  if (path === undefined) {
    return;
  }
  return `${DOCS_SITE_URL}${getLocale() === "ja" ? "ja/" : ""}${path}`;
};

/** Docs path of a {@link DOCS_SITE_URL} link, for hosts with their own copy. */
export const docsPathFromUrl = (url: string): string | undefined =>
  url.startsWith(DOCS_SITE_URL) ? url.slice(DOCS_SITE_URL.length) : undefined;
