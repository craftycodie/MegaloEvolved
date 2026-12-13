import { describe, expect, it } from "vitest";
import {
  compileSource,
  DiagnosticSeverity,
  MEGALO_VERSIONS,
  type SupportedMegaloVersion,
} from "../src";

const MESSAGE = "can't be used inside a local trigger";

const withGlobals = (body: string): string => `variables global
\tlocal number n 0
\tlocal object o none
end
${body}
`;

const localTriggerErrors = async (
  body: string,
  version: SupportedMegaloVersion = MEGALO_VERSIONS["107-mcc"]
) => {
  const result = await compileSource(withGlobals(body), { version });
  return result.diagnostics.filter(
    (d) =>
      d.severity === DiagnosticSeverity.Error && d.message.includes(MESSAGE)
  );
};

describe("local trigger action allowlist", () => {
  it("allows client-executable actions inside trigger local", async () => {
    const errors = await localTriggerErrors(`trigger local
\taction hide_object o true
\taction set n = 1
end
`);
    expect(errors).toHaveLength(0);
  });

  it("rejects other actions inside trigger local", async () => {
    const errors = await localTriggerErrors(`trigger local
\taction object_set_scale o 50
end
`);
    expect(errors).toHaveLength(1);
  });

  it("rejects actions nested under for_each and begin in trigger local", async () => {
    const errors = await localTriggerErrors(`trigger local
\taction for_each player
\t\taction delete_object o
\tend
\tbegin
\t\taction object_set_scale o 50
\tend
end
`);
    expect(errors).toHaveLength(2);
  });

  it("does not check local_initialization or general triggers", async () => {
    const errors = await localTriggerErrors(`trigger local_initialization
\taction object_set_scale o 50
end
trigger general
\taction object_set_scale o 50
end
`);
    expect(errors).toHaveLength(0);
  });

  it("applies the 107-mcc list to other builds", async () => {
    const source = `trigger local
\taction set n = 1
\taction object_set_scale o 50
end
`;
    for (const version of [MEGALO_VERSIONS["107"], MEGALO_VERSIONS["106"]]) {
      expect(await localTriggerErrors(source, version)).toHaveLength(1);
    }
  });
});
