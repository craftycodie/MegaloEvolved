import { describe, expect, it } from "vitest";
import {
  analyzeDocument,
  completionsAtPosition,
} from "../src/language-service";
import { ALL_MEGACROW_EXTENSIONS } from "../src/megacrow-extensions";
import { MEGALO_VERSIONS } from "../src/version";

const PRELUDE = `constants
	number k_start 1
end
variables global
	networked team home none
`;

/** Labels at the end of `line`, with `rest` on the lines below it. */
const labelsAfter = async (line: string, rest: string): Promise<string[]> => {
  const snapshot = await analyzeDocument(`${PRELUDE}\t${line}\n${rest}`, {
    version: MEGALO_VERSIONS["107-mcc"],
    megacrowExtensions: ALL_MEGACROW_EXTENSIONS,
  });
  return completionsAtPosition(snapshot, {
    line: PRELUDE.split("\n").length - 1,
    character: line.length + 1,
  }).map((item) => item.label);
};

const NETWORK = ["local", "networked", "networked_high"];

describe.each([
  ["last in the block", "end\n"],
  ["before another declaration", "\tlocal number other 0\nend\n"],
])("variables completion, %s", (_, rest) => {
  it("offers network keywords only at the start", async () => {
    expect(await labelsAfter("", rest)).toEqual(NETWORK);
    expect(await labelsAfter("lo", rest)).toEqual(["local"]);
  });

  it("offers types after the network keyword", async () => {
    const types = await labelsAfter("networked ", rest);
    expect([...types].sort()).toEqual([
      "number",
      "object",
      "player",
      "team",
      "timer",
    ]);
    expect(await labelsAfter("local nu", rest)).toEqual(["number"]);
  });

  it("offers timers only when networked", async () => {
    expect(await labelsAfter("local ", rest)).not.toContain("timer");
    expect(await labelsAfter("networked_high ", rest)).not.toContain("timer");
  });

  it("offers nothing for the name", async () => {
    expect(await labelsAfter("local number ", rest)).toEqual([]);
    expect(await labelsAfter("local number lo", rest)).toEqual([]);
  });

  it("offers initial values of the declared type", async () => {
    const numbers = await labelsAfter("local number count ", rest);
    expect(numbers).toContain("k_start");
    expect(numbers).not.toContain("count");
    expect(numbers).not.toContain("local");
    expect(await labelsAfter("networked timer t k_sta", rest)).toContain(
      "k_start"
    );
    expect(await labelsAfter("local object o ", rest)).toEqual(["none"]);
    expect(await labelsAfter("local player p ", rest)).toEqual(["none"]);
    const teams = await labelsAfter("networked team t ", rest);
    expect(teams).toEqual(expect.arrayContaining(["none", "attackers"]));
    expect(teams).not.toContain("home");
    expect(teams).not.toContain("local_team");
  });

  it("offers nothing after a finished declaration", async () => {
    expect(await labelsAfter("local number count 0 ", rest)).toEqual([]);
  });
});
