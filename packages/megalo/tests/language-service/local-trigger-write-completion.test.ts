import { describe, expect, it } from "vitest";
import {
  analyzeDocument,
  completionsAtPosition,
} from "../../src/language-service";
import { MEGALO_VERSIONS } from "../../src/version";

const version = MEGALO_VERSIONS["107-mcc"];

const PRELUDE = `variables global
\tnetworked number n 0
\tlocal number ln 0
\tnetworked team t none
\tlocal team lt none
end
variables player
\tnetworked number pn 0
\tlocal number pl 0
end
`;

const labelsAtEndOfLine = async (
  trigger: string,
  statement: string
): Promise<string[]> => {
  // Nested statements continue on further lines; complete at the last one.
  const lines = statement.split("\n");
  const source = `${PRELUDE}trigger ${trigger}
\t${statement}
end
`;
  const snapshot = await analyzeDocument(source, { version });
  return completionsAtPosition(snapshot, {
    // PRELUDE's lines, then the trigger line, then the statement.
    line: PRELUDE.split("\n").length + lines.length - 1,
    character: (lines.length === 1 ? `\t${statement}` : lines.at(-1)!).length,
  }).map((item) => item.label);
};

describe("writable completions in local triggers", () => {
  it("omits networked variables from set's left-hand side", async () => {
    const labels = await labelsAtEndOfLine("local", "action set ");
    expect(labels).toContain("ln");
    expect(labels).not.toContain("n");
    expect(labels).not.toContain("t");
  });

  it("omits team variables, even local ones", async () => {
    const labels = await labelsAtEndOfLine(
      "local",
      "temporary team tt none\n\taction set "
    );
    expect(labels).not.toContain("lt");
    expect(labels).toContain("tt");
  });

  it("omits networked members and built-in members", async () => {
    const labels = await labelsAtEndOfLine(
      "local",
      "action for_each player\n\t\taction object_get_health lo current_player."
    );
    expect(labels).toContain("pl");
    expect(labels).not.toContain("pn");
    expect(labels).not.toContain("score");
  });

  it("still offers networked variables outside local triggers", async () => {
    const labels = await labelsAtEndOfLine("general", "action set ");
    expect(labels).toContain("n");
    expect(labels).toContain("t");
  });
});
