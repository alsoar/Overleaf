import type { Editor } from "@tiptap/react";
import type { InferenceDebugSpan, MathNodeAttributes } from "@/lib/editor/types";
import type { MathInferenceEngine } from "@/lib/inference/types";

function isWholeTextMatch(text: string, start: number, end: number) {
  return text.slice(0, start).trim().length === 0 && text.slice(end).trim().length === 0;
}

function createInferredAttrs(span: {
  sourceText: string;
  latex: string;
  confidence: number;
  reason: string;
}): MathNodeAttributes {
  return {
    latex: span.latex,
    sourceText: span.sourceText,
    inferred: true,
    confidence: span.confidence,
    reason: span.reason
  };
}

export function getActiveParagraphPos(editor: Editor): number | null {
  const { $from } = editor.state.selection;
  for (let depth = $from.depth; depth >= 0; depth -= 1) {
    if ($from.node(depth).type.name === "paragraph") {
      return $from.before(depth);
    }
  }
  return null;
}

export function applyInferenceToParagraph(
  editor: Editor,
  paragraphPos: number,
  engine: MathInferenceEngine
): InferenceDebugSpan[] {
  const paragraph = editor.state.doc.nodeAt(paragraphPos);
  if (!paragraph || paragraph.type.name !== "paragraph") {
    return [];
  }

  const debugSpans: InferenceDebugSpan[] = [];
  const { schema } = editor.state;

  if (
    paragraph.childCount === 1 &&
    paragraph.firstChild?.isText &&
    !paragraph.firstChild.marks.some((mark) => mark.type.name === "noInfer")
  ) {
    const text = paragraph.firstChild.text ?? "";
    const displaySpan = engine
      .infer(text)
      .find((span) => span.mode === "display" && isWholeTextMatch(text, span.start, span.end));

    if (displaySpan) {
      const replacement = schema.nodes.displayMath.create(createInferredAttrs(displaySpan));
      editor.view.dispatch(
        editor.state.tr.replaceWith(paragraphPos, paragraphPos + paragraph.nodeSize, replacement)
      );
      return [
        {
          paragraphPos,
          paragraphText: text,
          ...displaySpan
        }
      ];
    }
  }

  const replacements: Array<{
    from: number;
    to: number;
    attrs: MathNodeAttributes;
  }> = [];

  paragraph.forEach((child, offset) => {
    if (!child.isText || child.marks.some((mark) => mark.type.name === "noInfer")) {
      return;
    }

    const text = child.text ?? "";
    if (text.trim().length === 0) {
      return;
    }

    const spans = engine.infer(text).filter((span) => span.mode === "inline");
    for (const span of spans) {
      replacements.push({
        from: paragraphPos + 1 + offset + span.start,
        to: paragraphPos + 1 + offset + span.end,
        attrs: createInferredAttrs(span)
      });
      debugSpans.push({
        paragraphPos,
        paragraphText: paragraph.textContent,
        ...span
      });
    }
  });

  if (replacements.length === 0) {
    return debugSpans;
  }

  const tr = editor.state.tr;
  replacements
    .sort((left, right) => right.from - left.from)
    .forEach((replacement) => {
      tr.replaceWith(
        replacement.from,
        replacement.to,
        schema.nodes.inlineMath.create(replacement.attrs)
      );
    });

  if (tr.docChanged) {
    editor.view.dispatch(tr.scrollIntoView());
  }

  return debugSpans;
}

export function applyInferenceAcrossDocument(
  editor: Editor,
  engine: MathInferenceEngine
): InferenceDebugSpan[] {
  const paragraphPositions: number[] = [];

  editor.state.doc.descendants((node, pos) => {
    if (node.type.name === "paragraph") {
      paragraphPositions.push(pos);
    }
  });

  const debug: InferenceDebugSpan[] = [];
  for (const paragraphPos of paragraphPositions.sort((left, right) => right - left)) {
    debug.push(...applyInferenceToParagraph(editor, paragraphPos, engine));
  }

  return debug.sort((left, right) => left.paragraphPos - right.paragraphPos || left.start - right.start);
}
