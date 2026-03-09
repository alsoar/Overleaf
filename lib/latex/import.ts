import type { JSONContent } from "@tiptap/core";
import {
  createDisplayMathNode,
  createDocument,
  createInlineMathNode,
  createParagraphNode,
  createTextNode
} from "@/lib/editor/types";
import { splitLatexDocument } from "@/lib/latex/preamble";

function splitDisplayMathBlocks(input: string): Array<{ type: "text" | "display"; value: string }> {
  const result: Array<{ type: "text" | "display"; value: string }> = [];
  let cursor = 0;

  while (cursor < input.length) {
    const openIndex = input.indexOf("\\[", cursor);
    if (openIndex === -1) {
      result.push({ type: "text", value: input.slice(cursor) });
      break;
    }

    if (openIndex > cursor) {
      result.push({ type: "text", value: input.slice(cursor, openIndex) });
    }

    const closeIndex = input.indexOf("\\]", openIndex + 2);
    if (closeIndex === -1) {
      result.push({ type: "text", value: input.slice(openIndex) });
      break;
    }

    result.push({
      type: "display",
      value: input.slice(openIndex + 2, closeIndex).trim()
    });
    cursor = closeIndex + 2;
  }

  return result;
}

function parseInlineContent(input: string): JSONContent[] {
  const nodes: JSONContent[] = [];
  let buffer = "";
  let cursor = 0;

  function flushBuffer() {
    if (buffer.length > 0) {
      nodes.push(createTextNode(buffer));
      buffer = "";
    }
  }

  while (cursor < input.length) {
    const char = input[cursor];
    const nextTwo = input.slice(cursor, cursor + 2);

    if (char === "$") {
      let end = cursor + 1;
      while (end < input.length) {
        if (input[end] === "$" && input[end - 1] !== "\\") {
          break;
        }
        end += 1;
      }
      if (end < input.length && input[end] === "$") {
        flushBuffer();
        nodes.push(
          createInlineMathNode({
            latex: input.slice(cursor + 1, end).trim(),
            inferred: false,
            confidence: null,
            sourceText: null,
            reason: "Imported from LaTeX"
          })
        );
        cursor = end + 1;
        continue;
      }
    }

    if (nextTwo === "\\(") {
      const end = input.indexOf("\\)", cursor + 2);
      if (end !== -1) {
        flushBuffer();
        nodes.push(
          createInlineMathNode({
            latex: input.slice(cursor + 2, end).trim(),
            inferred: false,
            confidence: null,
            sourceText: null,
            reason: "Imported from LaTeX"
          })
        );
        cursor = end + 2;
        continue;
      }
    }

    buffer += char;
    cursor += 1;
  }

  flushBuffer();
  return nodes;
}

function pushParagraphs(blocks: JSONContent[], text: string) {
  const paragraphs = text
    .split(/\n\s*\n/g)
    .map((segment) => segment.replace(/\s*\n\s*/g, " ").trim())
    .filter(Boolean);

  for (const paragraph of paragraphs) {
    blocks.push(createParagraphNode(parseInlineContent(paragraph)));
  }
}

export function importLatex(input: string): { document: JSONContent; preamble: string } {
  const { body, preamble } = splitLatexDocument(input);
  const blocks: JSONContent[] = [];

  for (const segment of splitDisplayMathBlocks(body.trim())) {
    if (segment.type === "display") {
      if (segment.value.length > 0) {
        blocks.push(
          createDisplayMathNode({
            latex: segment.value,
            inferred: false,
            confidence: null,
            sourceText: null,
            reason: "Imported from LaTeX"
          })
        );
      }
      continue;
    }

    pushParagraphs(blocks, segment.value);
  }

  return {
    document: createDocument(blocks.length > 0 ? blocks : [createParagraphNode([createTextNode("")])]),
    preamble
  };
}

export function importLatexToDocument(input: string): JSONContent {
  return importLatex(input).document;
}
