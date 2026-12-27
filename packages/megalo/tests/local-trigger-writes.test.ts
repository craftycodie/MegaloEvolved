import { describe, expect, it } from "vitest";
import {
  compileSource,
  DiagnosticSeverity,
  MEGALO_VERSIONS,
  type MegacrowExtensions,
  type SupportedMegaloVersion,
} from "../src";

const NETWORKED =
  "networked variable can't be written to in local or pregame trigger";
const TEAM = "Team variables are always networked";
const NO_EFFECT = "has no effect on team variables";

const GLOBALS = `variables global
\tnetworked number n 0
\tnetworked_high number nh 0
\tlocal number ln 0
\tnetworked object o none
\tlocal object lo none
\tnetworked player p none
\tlocal player lp none
\tnetworked team t none
\tlocal team lt none
\tnetworked timer tm 0
end
variables player
\tnetworked number pn 0
\tlocal number pl 0
end
variables object
\tnetworked number on 0
\tlocal number ol 0
end
`;

const errors = async (
  source: string,
  options: {
    extensions?: Partial<MegacrowExtensions>;
    version?: SupportedMegaloVersion;
  } = {}
) => {
  const result = await compileSource(source, {
    version: options.version ?? MEGALO_VERSIONS["107-mcc"],
    megacrowExtensions: options.extensions,
  });
  return result.diagnostics
    .filter((d) => d.severity === DiagnosticSeverity.Error)
    .map((d) => d.message);
};

const local = (body: string) => `${GLOBALS}trigger local\n${body}\nend\n`;

describe("networked writes in local triggers", () => {
  it("rejects writing networked variables with set", async () => {
    for (const line of [
      "action set n = 1",
      "action set nh = 1",
      "action set o = lo",
      "action set p = lp",
      "action set tm = 5",
    ]) {
      expect(await errors(local(`\t${line}`)), line).toEqual([NETWORKED]);
    }
  });

  it("allows local and temporary variables, and reading networked ones", async () => {
    expect(
      await errors(
        local(`\ttemporary number a 0
\taction set a = n
\taction set ln += n
\taction set lo = o
\taction set lp = p`)
      )
    ).toEqual([]);
  });

  it("checks the written member, not its parent", async () => {
    expect(await errors(local("\taction set o.ol = 1"))).toEqual([]);
    expect(await errors(local("\taction set lo.on = 1"))).toEqual([NETWORKED]);
  });

  it("treats built-in scores as networked", async () => {
    expect(
      await errors(
        local(`\taction for_each player
\t\taction set current_player.score = 1
\tend`)
      )
    ).toEqual([NETWORKED]);
  });

  it("rejects actions that write a result into a networked variable", async () => {
    expect(await errors(local("\taction object_get_health lo n"))).toEqual([
      NETWORKED,
    ]);
    expect(await errors(local("\taction object_get_health lo ln"))).toEqual([]);
    expect(
      await errors(local("\taction get_player_holding_object lo p"))
    ).toEqual([NETWORKED]);
    expect(
      await errors(
        local(`\taction for_each player
\t\taction player_get_vehicle current_player o
\t\taction object_get_health lo current_player.pn
\t\taction object_get_health lo current_player.pl
\tend`)
      )
    ).toEqual([NETWORKED, NETWORKED]);
  });

  it("does not check local_initialization or general triggers", async () => {
    expect(
      await errors(`${GLOBALS}trigger local_initialization
\taction set n = 1
end
trigger general
\taction set n = 1
end
`)
    ).toEqual([]);
  });

  it("rejects variables declared after the trigger", async () => {
    expect(
      await errors(`trigger local
\taction set late = 1
end
variables global
\tnetworked number late 0
end
`)
    ).toEqual(["Unresolved identifier 'late'."]);
  });

  it("applies to other builds", async () => {
    expect(
      await errors(local("\taction set n = 1"), {
        version: MEGALO_VERSIONS["106"],
      })
    ).toEqual([NETWORKED]);
  });

  describe("team variables (Megalo Headache #4)", () => {
    it("only allows writing temporary team variables", async () => {
      for (const extensions of [{}, { strictTeamVariableNetworking: true }]) {
        const result = (
          await errors(local("\taction set lt = t"), { extensions })
        ).filter((m) => m.includes(TEAM));
        expect(result).toHaveLength(1);
        expect(
          (
            await errors(local("\ttemporary team a none\n\taction set a = t"), {
              extensions,
            })
          ).filter((m) => m.includes(TEAM))
        ).toEqual([]);
      }
    });
  });
});

describe("team variable network state (Megalo Headache #4)", () => {
  const declare = (lines: string) =>
    compileSource(
      `variables global\n${lines}\nend\nvariables player\n\tnetworked_high team pt none\nend\n`,
      {
        version: MEGALO_VERSIONS["107-mcc"],
      }
    );

  it("warns on local and networked_high team variables by default", async () => {
    const result = await declare(
      "\tlocal team a none\n\tnetworked team b none"
    );
    const flagged = result.diagnostics.filter((d) =>
      d.message.includes(NO_EFFECT)
    );
    expect(flagged.map((d) => d.severity)).toEqual([
      DiagnosticSeverity.Warning,
      DiagnosticSeverity.Warning,
    ]);
    expect(result.bytes).toBeDefined();
  });

  it("errors with strictTeamVariableNetworking", async () => {
    const result = await compileSource(
      "variables global\n\tlocal team a none\nend\n",
      {
        version: MEGALO_VERSIONS["107-mcc"],
        megacrowExtensions: { strictTeamVariableNetworking: true },
      }
    );
    expect(
      result.diagnostics
        .filter((d) => d.message.includes(NO_EFFECT))
        .map((d) => d.severity)
    ).toEqual([DiagnosticSeverity.Error]);
  });

  it("does not flag networked or omitted network state", async () => {
    const result = await compileSource(
      "variables global\n\tnetworked team a none\n\tteam b none\nend\n",
      {
        version: MEGALO_VERSIONS["107-mcc"],
        megacrowExtensions: { strictTeamVariableNetworking: true },
      }
    );
    expect(
      result.diagnostics.filter((d) => d.message.includes(NO_EFFECT))
    ).toEqual([]);
  });
});
