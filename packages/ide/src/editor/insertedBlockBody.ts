/** Block headers that are unfinished until something follows the keyword. */
const HEADER_NEEDS_NAME =
  /^\s*(trigger|(action\s+)?for_each|variables|map_object|loadout|loadout_palette|requisition_palette|string_table)\s*$/i;

/**
 * Where the cursor belongs after inserting or completing a
 * `header / blank line / end` block, whether it stayed on the header or landed
 * after `end`. Null when there is no such block or its header still needs a
 * name, type, scope or language. Lines and columns are 1-based.
 */
export const findInsertedBlockBody = (
  lines: readonly string[],
  cursorLine: number
): { lineNumber: number; column: number } | null => {
  for (const headerLine of [cursorLine, cursorLine - 2]) {
    const header = lines[headerLine - 1];
    const body = lines[headerLine];
    const closer = lines[headerLine + 1];
    if (header === undefined || body === undefined || closer === undefined) {
      continue;
    }
    if (body.trim() !== "" || closer.trim() !== "end") {
      continue;
    }
    if (HEADER_NEEDS_NAME.test(header)) {
      continue;
    }
    return { lineNumber: headerLine + 1, column: body.length + 1 };
  }
  return null;
};
