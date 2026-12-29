import { describe, expect, it } from "vitest";
import { compileSource, DiagnosticSeverity, MEGALO_VERSIONS } from "../src";
import {
  analyzeDocument,
  completionsAtPosition,
} from "../src/language-service";

const version = MEGALO_VERSIONS["107-mcc"];

const PRELUDE = `variables global
\tnetworked object go none
\tnetworked player gp none
\tnetworked timer gtm 0
end
variables object
\tnetworked timer ot 0
\tnetworked timer ot2 0
end
variables player
\tnetworked timer pt 0
end
`;

const errors = async (operands: string) => {
  const result = await compileSource(
    `${PRELUDE}trigger general\n\taction set_progress_bar ${operands}\nend\n`,
    { version }
  );
  return result.diagnostics
    .filter((d) => d.severity === DiagnosticSeverity.Error)
    .map((d) => d.message);
};

const expected = (got: string) =>
  `Expected a timer member variable of object, got '${got}'`;

describe("set_progress_bar timer", () => {
  it("takes the bare name of an object timer", async () => {
    expect(await errors("go everyone ot")).toEqual([]);
    expect(await errors("go allies ot2")).toEqual([]);
    expect(await errors("go no_one")).toEqual([]);
  });

  it("refuses any other timer", async () => {
    expect(await errors("go everyone gtm")).toEqual([expected("gtm")]);
    expect(await errors("go everyone pt")).toEqual([expected("pt")]);
    expect(await errors("go everyone go.ot")).toEqual([expected("go")]);
  });

  it("needs a timer unless the filter is no_one", async () => {
    expect((await errors("go everyone")).length).toBeGreaterThan(0);
  });

  it("completes object timers in the timer slot", async () => {
    const line = "action set_progress_bar go everyone ";
    const snapshot = await analyzeDocument(
      `${PRELUDE}trigger general\n\t${line}\nend\n`,
      { version }
    );
    const labels = completionsAtPosition(snapshot, {
      line: PRELUDE.split("\n").length,
      character: 1 + line.length,
    }).map((item) => item.label);
    expect(labels).toEqual(["ot", "ot2"]);
  });
});

describe("set_progress_bar no_one", () => {
  it("takes no timer", async () => {
    expect(await errors("go no_one ot")).toEqual([
      "The 'no_one' filter takes no timer, got 'ot'",
    ]);
  });
});

describe("set_boundary operand counts", () => {
  const boundary = async (operands: string) => {
    const result = await compileSource(
      `${PRELUDE}trigger general\n\taction set_boundary ${operands}\nend\n`,
      { version }
    );
    return result.diagnostics.filter(
      (d) => d.severity === DiagnosticSeverity.Error
    ).length;
  };

  it("needs every positional dimension, and nothing after none", async () => {
    expect(await boundary("go box 1 2 3 4")).toBe(0);
    expect(await boundary("go box 1 2 3")).toBe(1);
    expect(await boundary("go cylinder 1 2")).toBe(1);
    expect(await boundary("go none")).toBe(0);
    expect(await boundary("go none width 5")).toBe(1);
  });
});
