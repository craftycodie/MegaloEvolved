import { describe, expect, it } from "vitest";
import { compileSource, DiagnosticSeverity, MEGALO_VERSIONS } from "../src";

const compile = async (body: string) => {
  const result = await compileSource(
    `variables global\n\tnetworked number n 0\nend\ntrigger general\n${body}\nend\n`,
    { version: MEGALO_VERSIONS["107-mcc"] }
  );
  return result.diagnostics.filter(
    (d) => d.severity === DiagnosticSeverity.Error
  );
};

const errors = async (body: string) =>
  (await compile(body)).map((d) => d.message);

const ONLY_CONDITION = "Only a condition can follow 'or' keyword";
const AFTER_CONDITION = "'or' keyword must come immediately after condition";

describe("or placement", () => {
  it("allows or between conditions", async () => {
    expect(
      await errors(
        "\tcondition if n == 1 or\n\tcondition if n == 2\n\taction set n = 3"
      )
    ).toEqual([]);
    expect(
      await errors(
        "\tcondition if n == 1\n\tor\n\tcondition if n == 2\n\taction set n = 3"
      )
    ).toEqual([]);
  });

  it("rejects or followed by something other than a condition", async () => {
    for (const body of [
      "\tcondition if n == 1 or\n\taction set n = 3",
      "\tcondition if n == 1 or\n\tbegin\n\t\taction set n = 3\n\tend",
      "\tcondition if n == 1 or",
      "\taction set n = 1\n\tbegin\n\t\tcondition if n == 1 or\n\tend\n\tcondition if n == 2",
    ]) {
      expect(await errors(body), body).toEqual([ONLY_CONDITION]);
    }
  });

  it("reports on the or token", async () => {
    const [error] = await compile(
      "\tcondition if n == 1 or\n\taction set n = 3"
    );
    // Line 5 is the condition; `or` follows `n == 1`.
    expect(error?.location).toMatchObject({
      start: { line: 5, column: 22 },
    });
  });

  it("rejects or that doesn't follow a condition", async () => {
    for (const body of [
      "\tor\n\tcondition if n == 1\n\taction set n = 3",
      "\taction set n = 3\n\tor\n\tcondition if n == 1",
      "\tcondition if n == 1 or or\n\tcondition if n == 2",
    ]) {
      expect(await errors(body), body).toEqual([AFTER_CONDITION]);
    }
  });
});
