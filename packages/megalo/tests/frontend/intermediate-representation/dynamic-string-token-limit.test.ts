import { describe, expect, it } from "vitest";
import { MegaloCompilerContext } from "../../../src/context";
import { Diagnostics } from "../../../src/diagnostics";
import { Parser } from "../../../src/frontend/abstract-syntax-tree";
import { Lowerer } from "../../../src/frontend/intermediate-representation";
import { Lexer } from "../../../src/frontend/tokens";
import objectLists from "../../../src/object-lists/haloreach_mcc/default";
import { MEGALO_VERSIONS } from "../../../src/version";

const lower = (source: string) => {
  const version = MEGALO_VERSIONS["107-mcc"];
  const frontend = new MegaloCompilerContext(version);
  const diagnostics = new Diagnostics();
  const tokens = new Lexer(frontend).lex(source, diagnostics);
  const ast = new Parser(frontend).parse(tokens, diagnostics, objectLists);
  const ir = new Lowerer(frontend).lower(ast, diagnostics, { objectLists });
  return { ir, diagnostics };
};

const tooManyTokens = (got: number) =>
  `Too many replacement tokens: ${got} given, at most 2 allowed per string`;

const printWithTokens = (count: number) => {
  const format = Array.from({ length: count }, () => "%n").join(" ");
  const args = Array.from({ length: count }, () => "x").join(" ");
  return `variables global
\tnetworked number x 0
end
trigger general
\taction print_variable "${format}" ${args}
end
`;
};

describe("dynamic string token limit", () => {
  it("allows two replacement tokens", () => {
    const { diagnostics } = lower(printWithTokens(2));
    expect(diagnostics.getErrors()).toEqual([]);
  });

  it("rejects three replacement tokens like MegaloEdit", () => {
    const { diagnostics } = lower(printWithTokens(3));
    expect(diagnostics.getErrors().map((e) => e.message)).toContain(
      tooManyTokens(3)
    );
  });

  it("rejects four replacement tokens, which the 2-bit count cannot hold", () => {
    const { diagnostics } = lower(printWithTokens(4));
    expect(diagnostics.getErrors().map((e) => e.message)).toContain(
      tooManyTokens(4)
    );
  });

  it("counts tokens in string table entries too", () => {
    const source = `string_table english
\tlabel "%n %n %n"
end
variables global
\tnetworked number x 0
end
hud_widgets
\twatermark bottom_center
end
trigger general
\taction hud_widget_set_text watermark label x x x
end
`;
    const { diagnostics } = lower(source);
    expect(diagnostics.getErrors().map((e) => e.message)).toContain(
      tooManyTokens(3)
    );
  });
});
