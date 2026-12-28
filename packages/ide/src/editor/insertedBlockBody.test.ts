import { describe, expect, it } from "vitest";
import { findInsertedBlockBody } from "./insertedBlockBody";

const body = { lineNumber: 2, column: 2 };

describe("findInsertedBlockBody", () => {
  it.each([
    "trigger general",
    "variables global",
    "string_table english",
    "game_options",
  ])("moves into the body of `%s`", (header) => {
    expect(findInsertedBlockBody([header, "\t", "end"], 1)).toEqual(body);
    expect(findInsertedBlockBody([header, "\t", "end"], 3)).toEqual(body);
  });

  it.each([
    "trigger ",
    "variables ",
    "string_table ",
    "\taction for_each ",
  ])("stays on the unfinished header `%s`", (header) => {
    expect(findInsertedBlockBody([header, "\t", "end"], 1)).toBeNull();
  });

  it("stays put when the block already has statements", () => {
    const lines = ["trigger general", "\taction end_round", "end"];
    expect(findInsertedBlockBody(lines, 1)).toBeNull();
  });
});
