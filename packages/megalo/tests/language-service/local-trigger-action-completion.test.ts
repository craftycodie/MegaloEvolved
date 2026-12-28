import { describe, expect, it } from "vitest";
import {
  analyzeDocument,
  completionsAtPosition,
} from "../../src/language-service";
import { MEGALO_VERSIONS } from "../../src/version";

const version = MEGALO_VERSIONS["107-mcc"];

const actionNames = async (trigger: string): Promise<string[]> => {
  const source = `trigger ${trigger}\n\taction \nend\n`;
  const snapshot = await analyzeDocument(source, { version });
  return completionsAtPosition(snapshot, {
    line: 1,
    character: "\taction ".length,
  }).map((item) => item.label);
};

describe("action name completions in local triggers", () => {
  it("only offers actions allowed in a local trigger", async () => {
    const labels = await actionNames("local");
    expect(labels).toContain("set");
    expect(labels).toContain("hud_post_message");
    expect(labels).toContain("begin");
    expect(labels).not.toContain("create_object");
    expect(labels).not.toContain("end_round");
  });

  it("offers every action in a general trigger", async () => {
    const labels = await actionNames("general");
    expect(labels).toContain("create_object");
    expect(labels).toContain("end_round");
  });
});
