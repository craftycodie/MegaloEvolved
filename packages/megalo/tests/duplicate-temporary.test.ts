import { describe, expect, it } from "vitest";
import { compileSource, DiagnosticSeverity, MEGALO_VERSIONS } from "../src";

const DUPLICATE =
  "There is already a temporary variable with this name and type in this scope: a.";

const errors = async (body: string, extra = "") => {
  const result = await compileSource(
    `variables global
\tnetworked number n 0
end
trigger general
\taction set n = 1
${body}
end
${extra}`,
    { version: MEGALO_VERSIONS["107-mcc"] }
  );
  return result.diagnostics
    .filter((d) => d.severity === DiagnosticSeverity.Error)
    .map((d) => d.message);
};

describe("duplicate temporaries", () => {
  it("rejects the same name and type in the same or an enclosing scope", async () => {
    for (const body of [
      "\ttemporary number a 0\n\ttemporary number a 0",
      "\ttemporary number a 0\n\tbegin\n\t\ttemporary number a 0\n\t\taction set n = a\n\tend",
      "\ttemporary number a 0\n\taction for_each player\n\t\ttemporary number a 0\n\t\taction set n = a\n\tend",
    ]) {
      expect(await errors(body), body).toContain(DUPLICATE);
    }
  });

  it("allows a different type, sibling blocks and other triggers", async () => {
    for (const [body, extra] of [
      ["\ttemporary number a 0\n\ttemporary object a none", ""],
      [
        "\tbegin\n\t\ttemporary number a 0\n\t\taction set n = a\n\tend\n\tbegin\n\t\ttemporary number a 0\n\t\taction set n = a\n\tend",
        "",
      ],
      [
        "\tbegin\n\t\ttemporary number a 0\n\t\taction set n = a\n\tend\n\ttemporary number a 0\n\taction set n = a",
        "",
      ],
      [
        "\ttemporary number a 0\n\taction set n = a",
        "trigger general\n\ttemporary number a 0\n\taction set n = a\nend\n",
      ],
    ]) {
      expect(await errors(body!, extra), body).toEqual([]);
    }
  });
});
