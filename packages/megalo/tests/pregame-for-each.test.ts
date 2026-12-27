import { describe, expect, it } from "vitest";
import {
  compileSource,
  DiagnosticSeverity,
  MEGALO_VERSIONS,
  type SupportedMegaloVersion,
} from "../src";
import {
  analyzeDocument,
  completionsAtPosition,
} from "../src/language-service";

const version = MEGALO_VERSIONS["107-mcc"];

const PRELUDE = `map_object flt
\tlabel "x"
end
`;

const errors = async (
  trigger: string,
  loop: string,
  megaloVersion: SupportedMegaloVersion = version
) => {
  const result = await compileSource(
    `${PRELUDE}trigger ${trigger}
\taction set symmetric_gametype = true
${loop}
end
`,
    { version: megaloVersion }
  );
  return result.diagnostics
    .filter((d) => d.severity === DiagnosticSeverity.Error)
    .map((d) => d.message);
};

const forEach = (
  kind: string,
  body = "\t\taction set symmetric_gametype = false"
) => `\taction for_each ${kind}\n${body}\n\tend`;

describe("for_each in pregame triggers", () => {
  it("allows for_each general", async () => {
    expect(await errors("pregame", forEach("general"))).toEqual([]);
  });

  it("rejects iterating players, teams and objects", async () => {
    for (const kind of ["player", "random_player", "team", "object"]) {
      expect(await errors("pregame", forEach(kind)), kind).toEqual([
        `Cannot iterate over ${kind}s inside a pre-game trigger`,
      ]);
    }
  });

  it("rejects object filters", async () => {
    expect(await errors("pregame", forEach("flt"))).toEqual([
      "Cannot iterate over objects matching 'flt' inside a pre-game trigger",
    ]);
  });

  it("checks loops nested in for_each general", async () => {
    expect(
      await errors(
        "pregame",
        forEach(
          "general",
          "\t\taction for_each player\n\t\t\taction set symmetric_gametype = false\n\t\tend"
        )
      )
    ).toEqual(["Cannot iterate over players inside a pre-game trigger"]);
  });

  it("applies to other builds", async () => {
    expect(
      await errors("pregame", forEach("player"), MEGALO_VERSIONS["106"])
    ).toEqual(["Cannot iterate over players inside a pre-game trigger"]);
  });
});

describe("for_each target completions in pregame triggers", () => {
  const labels = async (trigger: string): Promise<string[]> => {
    // The trailing space puts the cursor on the for_each target.
    const header = "\taction for_each ";
    const source = `${PRELUDE}trigger ${trigger}\n${header}\n\t\taction set symmetric_gametype = false\n\tend\nend\n`;
    const snapshot = await analyzeDocument(source, { version });
    return completionsAtPosition(snapshot, {
      line: PRELUDE.split("\n").length,
      character: header.length,
    }).map((item) => item.label);
  };

  it("offers only general", async () => {
    const result = await labels("pregame");
    expect(result).toContain("general");
    expect(result).not.toContain("player");
    expect(result).not.toContain("flt");
  });

  it("offers every kind elsewhere", async () => {
    const result = await labels("general");
    expect(result).toContain("player");
    expect(result).toContain("flt");
  });
});
