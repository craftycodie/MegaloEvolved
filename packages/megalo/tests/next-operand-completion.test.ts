import { describe, expect, it } from "vitest";
import {
  analyzeDocument,
  type CompletionItem,
  completionsAtPosition,
} from "../src/language-service";
import {
  actionSignatures,
  conditionSignatures,
} from "../src/language-service/completion/signatures";
import { ALL_MEGACROW_EXTENSIONS } from "../src/megacrow-extensions";
import { MEGALO_VERSIONS } from "../src/version";

const PRELUDE = `string_table english
	s_plain "hi"
	s_two "%n and %n"
end
variables global
	networked number n 0
	networked timer t 5
	networked object o none
	networked player p none
	networked team tm none
end
hud_widgets
	w top_left
end
map_object flt
	team each
end
`;

/** Completions at the `|` (or the end) of one statement. */
const complete = async (statement: string) => {
  const column = statement.includes("|")
    ? statement.indexOf("|")
    : statement.length;
  const source = `${PRELUDE}trigger general\n\t${statement.replace("|", "")}\nend\n`;
  const snapshot = await analyzeDocument(source, {
    version: MEGALO_VERSIONS["107-mcc"],
    megacrowExtensions: ALL_MEGACROW_EXTENSIONS,
  });
  const items = completionsAtPosition(snapshot, {
    line: PRELUDE.split("\n").length,
    character: column + 1,
  });
  return { items, snapshot };
};

/** Whether accepting `label` asks for the next operand. */
const continues = async (statement: string, label: string) => {
  const { items } = await complete(statement);
  const item = items.find((entry) => entry.label === label);
  expect(item, `${label} in ${statement}`).toBeDefined();
  const prompts = item!.triggerSuggestAfterAccept === true;
  expect((item!.insertText ?? item!.label).endsWith(" ")).toBe(prompts);
  return prompts;
};

describe("prompting for the next operand", () => {
  it("walks adjust_grenades to its last operand", async () => {
    expect(await continues("action adjust_grenades ", "local_player")).toBe(
      true
    );
    expect(await continues("action adjust_grenades p ", "frag")).toBe(true);
    expect(await continues("action adjust_grenades p frag ", "add")).toBe(true);
    expect(await continues("action adjust_grenades p frag add ", "n")).toBe(
      false
    );
  });

  it.each([
    ["action", actionSignatures],
    ["condition", conditionSignatures],
  ] as const)("prompts after the first operand of every %s with a required second", async (keyword, signaturesOf) => {
    const { items: names, snapshot } = await complete(`${keyword} `);
    let checked = 0;
    for (const { label: name } of names) {
      const signatures = signaturesOf(snapshot, name);
      if (signatures === undefined || signatures.length === 0) {
        continue;
      }
      const needsSecond = signatures.every(
        (signature) =>
          signature.length > 1 &&
          !signature
            .slice(0, 2)
            .some((slot) => (slot as { kind?: string }).kind === "optional")
      );
      if (!needsSecond) {
        continue;
      }
      const { items } = await complete(`${keyword} ${name} `);
      const stuck = items.filter(
        (item: CompletionItem) => item.triggerSuggestAfterAccept !== true
      );
      expect(
        stuck.map((item) => item.label),
        name
      ).toEqual([]);
      checked += items.length > 0 ? 1 : 0;
    }
    expect(checked).toBeGreaterThan(keyword === "action" ? 60 : 4);
  });

  it("decides by the form each choice leads to", async () => {
    const boundary = "action boundary_set_visible o ";
    expect(await continues(boundary, "player")).toBe(true);
    expect(await continues("action set_boundary o ", "none")).toBe(false);
    expect(await continues("action set_boundary o ", "sphere")).toBe(true);
    expect(await continues("action navpoint_set_icon o ", "num")).toBe(true);
    expect(await continues("action navpoint_set_icon o ", "bomb")).toBe(false);
  });

  it("counts the % values of a string", async () => {
    const text = "action navpoint_set_text o ";
    expect(await continues(text, "s_plain")).toBe(false);
    expect(await continues(text, "s_two")).toBe(true);
    expect(await continues(`${text}s_two `, "n")).toBe(true);
    expect(await continues(`${text}s_two n `, "n")).toBe(false);
  });

  it("follows create_object to its place", async () => {
    const create = "action create_object ";
    expect(await continues(create, "warthog")).toBe(true);
    expect(await continues(`${create}"warthog" `, "at")).toBe(true);
    expect(await continues(`${create}"warthog" at `, "o")).toBe(false);
    expect(await continues(`${create}"warthog" at o `, "offset")).toBe(true);
    expect(await continues(`${create}"warthog" at o offset 1 `, "n")).toBe(
      true
    );
    expect(await continues(`${create}"warthog" at o offset 1 2 `, "n")).toBe(
      false
    );
  });

  it("walks an if condition", async () => {
    expect(await continues("condition if ", "n")).toBe(true);
    expect(await continues("condition if n ", "equal_to")).toBe(true);
    expect(await continues("condition if n equal_to ", "n")).toBe(false);
  });

  it("does not prompt when replacing an operand that others follow", async () => {
    expect(await continues("action adjust_grenades p| frag add 1", "p")).toBe(
      false
    );
    expect(await continues("action adjust_grenades p| ; later", "p")).toBe(
      true
    );
  });
});
