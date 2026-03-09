import { describe, expect, it } from "vitest";
import {
  createDisplayMathNode,
  createDocument,
  createInlineMathNode,
  createParagraphNode,
  createTextNode
} from "@/lib/editor/types";
import { exportDocumentToLatex } from "@/lib/latex/export";

describe("exportDocumentToLatex", () => {
  it("exports paragraphs and math nodes into a compilable document", () => {
    const document = createDocument([
      createParagraphNode([
        createTextNode("Let "),
        createInlineMathNode({ latex: "x \\in \\mathbb{R}" }),
        createTextNode(" be fixed.")
      ]),
      createDisplayMathNode({ latex: "\\sum_{i=1}^{n} x_i^2" })
    ]);

    const latex = exportDocumentToLatex(document, {
      preamble: "\\usepackage{mathtools}\n\\newcommand{\\R}{\\mathbb{R}}"
    });

    expect(latex).toContain("\\documentclass{article}");
    expect(latex).toContain("\\usepackage{mathtools}");
    expect(latex).toContain("\\newcommand{\\R}{\\mathbb{R}}");
    expect(latex).toContain("Let \\(x \\in \\mathbb{R}\\) be fixed.");
    expect(latex).toContain("\\[\n\\sum_{i=1}^{n} x_i^2\n\\]");
    expect(latex).toContain("\\end{document}");
  });
});
