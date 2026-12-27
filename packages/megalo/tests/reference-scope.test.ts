import { describe, expect, it } from "vitest";
import { compileSource, DiagnosticSeverity, MEGALO_VERSIONS } from "../src";

const version = MEGALO_VERSIONS["107-mcc"];

const GLOBALS = `variables global
\tnetworked player p none
\tnetworked object o none
\tnetworked team t none
\tnetworked number n 0
end
variables player
\tnetworked number pn 0
\tnetworked team ptl none
end
`;

const errors = async (source: string) => {
  const result = await compileSource(source, { version });
  return result.diagnostics
    .filter((d) => d.severity === DiagnosticSeverity.Error)
    .map((d) => d.message);
};

const inTrigger = (kind: string, body: string) =>
  `${GLOBALS}trigger ${kind}\n${body}\nend\n`;

describe("context variables outside their trigger", () => {
  it("rejects each context variable outside its trigger kind", async () => {
    const cases: [string, string, string][] = [
      ["general", "\taction set p = current_player", "player"],
      ["team", "\taction set p = current_player", "player"],
      ["general", "\taction set n = current_player.score", "player"],
      ["general", "\taction set t = current_team", "team"],
      ["player", "\taction set t = current_team", "team"],
      ["general", "\taction set o = current_object", "object"],
      ["object_death", "\taction set o = current_object", "object"],
      ["general", "\taction set o = object_death_dead_object", "object_death"],
      [
        "general",
        "\taction set p = object_death_killing_player",
        "object_death",
      ],
      [
        "general",
        "\taction set o = object_death_killing_object",
        "object_death",
      ],
      ["general", "\taction set n = object_death_damage_type", "object_death"],
      ["player", "\taction set o = object_death_dead_object", "object_death"],
    ];
    for (const [kind, body, trigger] of cases) {
      const name = /= (\w+)/.exec(body)![1]!;
      expect(await errors(inTrigger(kind, body)), `${kind}: ${body}`).toEqual([
        `Can't use '${name}' outside ${trigger} triggers`,
      ]);
    }
  });

  it("allows them inside their trigger, including nested loops", async () => {
    for (const [kind, body] of [
      ["player", "\taction set p = current_player"],
      ["random_player", "\taction set p = current_player"],
      ["team", "\taction set t = current_team"],
      ["object", "\taction set o = current_object"],
      ["object_death", "\taction set o = object_death_dead_object"],
      [
        "general",
        "\taction for_each player\n\t\taction set p = current_player\n\tend",
      ],
      [
        "player",
        "\taction for_each team\n\t\taction set p = current_player\n\tend",
      ],
      [
        "object_death",
        "\taction for_each player\n\t\taction set o = object_death_dead_object\n\tend",
      ],
    ]) {
      expect(await errors(inTrigger(kind!, body!)), `${kind}: ${body}`).toEqual(
        []
      );
    }
  });
});

describe("unbound names", () => {
  it("rejects a temporary declared in another trigger", async () => {
    const declaring = inTrigger(
      "general",
      "\ttemporary object tmp none\n\taction set tmp = o"
    );
    expect(
      await errors(`${declaring}trigger general\n\taction set o = tmp\nend\n`)
    ).toEqual(["Unresolved identifier 'tmp'."]);
  });

  it("rejects a variable used before its declaration", async () => {
    expect(
      await errors(`trigger general
\taction set late = 1
end
variables global
\tnetworked number late 0
end
`)
    ).toEqual(["Unresolved identifier 'late'."]);
  });

  it("rejects generated slot names", async () => {
    for (const name of [
      "global_number_0",
      "global_object_0",
      "global_timer_0",
      "temporary_0",
      "temporary_object_0",
      "option_0",
    ]) {
      const result = await errors(
        inTrigger("general", `\tcondition if ${name} == 1\n\taction set n = 1`)
      );
      expect(result, name).toHaveLength(1);
      expect(result[0], name).toContain(name);
    }
  });

  it("rejects unknown members instead of using slot 0", async () => {
    expect(
      await errors(inTrigger("object", "\taction set n = current_object.nope"))
    ).toHaveLength(1);
    expect(
      await errors(inTrigger("player", "\taction set n = current_player.nope"))
    ).toHaveLength(1);
  });
});

describe("member references", () => {
  it("resolves team variables declared in player scope", async () => {
    expect(
      await errors(inTrigger("player", "\taction set current_player.ptl = t"))
    ).toEqual([]);
  });

  it("still resolves declared members", async () => {
    expect(
      await errors(inTrigger("player", "\taction set current_player.pn = 1"))
    ).toEqual([]);
  });
});
