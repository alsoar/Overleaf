import type { JSONContent } from "@tiptap/core";
import { buildLatexPreamble } from "@/lib/latex/preamble";

function escapeLatexText(text: string): string {
  const backslashPlaceholder = "__BACKSLASH__";
  return text
    .replace(/\\/g, backslashPlaceholder)
    .replace(/&/g, "\\&")
    .replace(/%/g, "\\%")
    .replace(/\$/g, "\\$")
    .replace(/#/g, "\\#")
    .replace(/_/g, "\\_")
    .replace(/{/g, "\\{")
    .replace(/}/g, "\\}")
    .replace(/\^/g, "\\textasciicircum{}")
    .replace(/~/g, "\\textasciitilde{}")
    .replace(new RegExp(backslashPlaceholder, "g"), "\\textbackslash{}");
}

function exportInlineNode(node: JSONContent): string {
  if (node.type === "text") {
    return escapeLatexText(node.text ?? "");
  }

  if (node.type === "inlineMath") {
    return `\\(${node.attrs?.latex ?? ""}\\)`;
  }

  return "";
}

function exportBlock(node: JSONContent): string {
  if (node.type === "paragraph") {
    return (node.content ?? []).map(exportInlineNode).join("");
  }

  if (node.type === "displayMath") {
    return `\\[\n${node.attrs?.latex ?? ""}\n\\]`;
  }

  return "";
}

export function exportDocumentToLatex(document: JSONContent, options?: { preamble?: string }): string {
  const blocks = (document.content ?? [])
    .map(exportBlock)
    .filter((block) => block.trim().length > 0)
    .join("\n\n");
  const preamble = buildLatexPreamble(options?.preamble ?? "");

  return [
    "\\documentclass{article}",
    preamble,
    "\\begin{document}",
    blocks,
    "\\end{document}"
  ]
    .filter(Boolean)
    .join("\n\n");
}
