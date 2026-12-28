import { describe, expect, it } from "vitest";
import {
  analyzeDocument,
  completionsAtPosition,
} from "../src/language-service";
import { snippetTabstop } from "../src/language-service/completion/helpers";
import { MEGALO_VERSIONS } from "../src/version";

const version = MEGALO_VERSIONS["107-mcc"];

/** Completions at the `|` marker. */
const completeAt = async (marked: string) => {
  const offset = marked.indexOf("|");
  const before = marked.slice(0, offset).split("\n");
  const snapshot = await analyzeDocument(marked.replace("|", ""), { version });
  return completionsAtPosition(snapshot, {
    line: before.length - 1,
    character: before.at(-1)!.length,
  });
};

const find = async (marked: string, label: string) => {
  const entry = (await completeAt(marked)).find((item) => item.label === label);
  expect(entry).toBeDefined();
  return entry!;
};

describe("completing the header of an existing block", () => {
  it.each([
    ["with actions", "trigger |\n\taction end_round\nend\n"],
    [
      "with nested blocks",
      "trigger |\n\taction begin\n\t\taction end_round\n\tend\nend\n",
    ],
    [
      "with a comment first",
      "trigger |\n\t; the end\n\taction end_round\nend\n",
    ],
    ["while replacing the type", "trigger gen|\n\taction end_round\nend\n"],
  ])("adds no second end to a trigger %s", async (_name, source) => {
    const entry = await find(source, "general");
    expect(entry.insertAsSnippet).toBeFalsy();
    expect(entry.enterBlockBodyAfterAccept).toBe(true);
  });

  it.each([
    ["at the end of the file", "trigger |"],
    ["above another trigger", "trigger |\n\ntrigger general\n\t\nend\n"],
    [
      "whose nested block took its end",
      "trigger |\n\taction begin\n\t\taction end_round\n\tend\n",
    ],
  ])("adds the end to an unclosed trigger %s", async (_name, source) => {
    expect((await find(source, "pregame")).insertText).toBe(
      "pregame\n\t$1\nend"
    );
  });

  it("tells a nested for_each's end from its trigger's", async () => {
    const open = "trigger general\n\taction for_each |\nend\n";
    expect((await find(open, "player")).insertAsSnippet).toBe(true);
    const closed =
      "trigger general\n\taction for_each |\n\t\taction end_round\n\tend\nend\n";
    expect((await find(closed, "player")).insertAsSnippet).toBeFalsy();
  });
});

describe("string_table completion", () => {
  it("leaves the language open instead of defaulting to english", async () => {
    const entry = await find("|", "string_table");
    expect(entry.insertText).toBe(
      `string_table${snippetTabstop(1)}\n\t$2\nend`
    );
  });

  it("offers every language and moves into the body", async () => {
    const items = await completeAt("string_table |\n\t\nend\n");
    expect(items).toHaveLength(12);
    expect(items[0]!.label).toBe("english");
    expect(items.every((item) => item.enterBlockBodyAfterAccept)).toBe(true);
  });

  it("offers the other languages on a complete one", async () => {
    const items = await completeAt('string_table english|\n\ta "A"\nend\n');
    expect(items).toHaveLength(12);
    expect(items.every((item) => item.filterText === "english")).toBe(true);
  });

  it("adds the end when the table has none", async () => {
    const entry = await find("string_table |", "french");
    expect(entry.insertText).toBe("french\n\t$1\nend");
  });

  it("offers strings this language is missing", async () => {
    const items = await completeAt(
      'string_table english\n\tone "One"\n\ttwo "Two"\nend\nstring_table japanese\n\tone "Ichi"\n\t|\nend\n'
    );
    expect(items.map((item) => item.label)).toEqual(["two"]);
    expect(items[0]!.detail).toBe('english: "Two"');
    expect(items[0]!.insertText).toBe(`two "${snippetTabstop(1).trim()}"`);
  });

  it("offers nothing in the text of a string", async () => {
    expect(await completeAt('string_table english\n\tone "O|"\nend\n')).toEqual(
      []
    );
    expect(await completeAt("string_table english\n\tone |\nend\n")).toEqual(
      []
    );
  });

  it("offers end only while the table is unclosed", async () => {
    const labels = async (source: string) =>
      (await completeAt(source)).map((item) => item.label);
    expect(await labels("string_table english\n\t|\nend\n")).toEqual([]);
    expect(await labels('string_table english\n\ta "A"\n|\n')).toEqual(["end"]);
  });
});
