import type { JSONContent } from "@tiptap/core";

export type MathMode = "inline" | "display";

export interface MathNodeAttributes {
  latex: string;
  sourceText?: string | null;
  inferred?: boolean;
  confidence?: number | null;
  reason?: string | null;
}

export interface InferenceDebugSpan {
  paragraphPos: number;
  paragraphText: string;
  start: number;
  end: number;
  sourceText: string;
  latex: string;
  mode: MathMode;
  confidence: number;
  reason: string;
}

export type BetterOverleafDocument = JSONContent;

export function createTextNode(text: string): JSONContent {
  return {
    type: "text",
    text
  };
}

export function createInlineMathNode(attrs: MathNodeAttributes): JSONContent {
  return {
    type: "inlineMath",
    attrs
  };
}

export function createDisplayMathNode(attrs: MathNodeAttributes): JSONContent {
  return {
    type: "displayMath",
    attrs
  };
}

export function createParagraphNode(content: JSONContent[]): JSONContent {
  return {
    type: "paragraph",
    content
  };
}

export function createDocument(content: JSONContent[]): BetterOverleafDocument {
  return {
    type: "doc",
    content
  };
}
