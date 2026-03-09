import { describe, expect, it } from "vitest";
import { buildLatexPreamble, extractKatexMacros, splitLatexDocument } from "@/lib/latex/preamble";

describe("extractKatexMacros", () => {
  it("parses common macro definitions from the user preamble", () => {
    const macros = extractKatexMacros(
      "\\newcommand{\\R}{\\mathbb{R}}\n\\def\\eps{\\varepsilon}\n\\DeclareMathOperator{\\sgn}{sgn}"
    );

    expect(macros).toMatchObject({
      "\\R": "\\mathbb{R}",
      "\\eps": "\\varepsilon",
      "\\sgn": "\\operatorname{sgn}"
    });
  });
});

describe("buildLatexPreamble", () => {
  it("keeps the default math packages while appending the user preamble", () => {
    const preamble = buildLatexPreamble("\\usepackage{mathtools}");

    expect(preamble).toContain("\\usepackage{amsmath}");
    expect(preamble).toContain("\\usepackage{amssymb}");
    expect(preamble).toContain("\\usepackage{mathtools}");
  });
});

describe("splitLatexDocument", () => {
  it("separates the preamble from the document body", () => {
    const result = splitLatexDocument(
      "\\documentclass{article}\n\\newcommand{\\R}{\\mathbb{R}}\n\\begin{document}\nLet $x \\in \\R$.\n\\end{document}"
    );

    expect(result.preamble).toBe("\\newcommand{\\R}{\\mathbb{R}}");
    expect(result.body).toBe("Let $x \\in \\R$.");
  });
});
