import { describe, expect, it } from "vitest";
import { importLatex, importLatexToDocument } from "@/lib/latex/import";

describe("importLatexToDocument", () => {
  it("imports plain text, inline math, and display math", () => {
    const document = importLatexToDocument(
      "\\documentclass{article}\n\\begin{document}\nLet \\(x \\in \\mathbb{R}\\) be fixed.\n\n\\[\n\\sum_{i=1}^{n} x_i^2\n\\]\n\\end{document}"
    );

    expect(document.content).toHaveLength(2);
    expect(document.content?.[0]).toMatchObject({
      type: "paragraph",
      content: [
        { type: "text", text: "Let " },
        { type: "inlineMath", attrs: { latex: "x \\in \\mathbb{R}" } },
        { type: "text", text: " be fixed." }
      ]
    });
    expect(document.content?.[1]).toMatchObject({
      type: "displayMath",
      attrs: { latex: "\\sum_{i=1}^{n} x_i^2" }
    });
  });

  it("extracts the document preamble alongside imported content", () => {
    const imported = importLatex(
      "\\documentclass{article}\n\\usepackage{mathtools}\n\\newcommand{\\R}{\\mathbb{R}}\n\\begin{document}\nLet $x \\in \\R$.\n\\end{document}"
    );

    expect(imported.preamble).toContain("\\usepackage{mathtools}");
    expect(imported.preamble).toContain("\\newcommand{\\R}{\\mathbb{R}}");
    expect(imported.document.content?.[0]).toMatchObject({
      type: "paragraph",
      content: [
        { type: "text", text: "Let " },
        { type: "inlineMath", attrs: { latex: "x \\in \\R" } },
        { type: "text", text: "." }
      ]
    });
  });
});
