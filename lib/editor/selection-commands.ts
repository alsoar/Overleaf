import type { Editor } from "@tiptap/react";
import { NodeSelection, TextSelection } from "@tiptap/pm/state";
import { normalizeMathExpression } from "@/lib/inference/heuristic-engine";
import type { MathInferenceEngine } from "@/lib/inference/types";
import type { MathNodeAttributes } from "@/lib/editor/types";

function isMathNodeName(name: string) {
  return name === "inlineMath" || name === "displayMath";
}

function getSelectedMathNode(editor: Editor) {
  const { selection } = editor.state;
  if (selection instanceof NodeSelection && isMathNodeName(selection.node.type.name)) {
    return {
      from: selection.from,
      to: selection.to,
      node: selection.node
    };
  }
  return null;
}

function inferLatexFromSelection(text: string, mode: "inline" | "display", engine: MathInferenceEngine) {
  const trimmed = text.trim();
  const exactMatch = engine
    .infer(trimmed)
    .find(
      (span) =>
        span.mode === mode &&
        span.start === 0 &&
        span.end === trimmed.length
    );

  if (exactMatch) {
    return exactMatch.latex;
  }

  return normalizeMathExpression(trimmed);
}

function createMathAttrs(
  text: string,
  mode: "inline" | "display",
  engine: MathInferenceEngine
): MathNodeAttributes {
  return {
    latex: inferLatexFromSelection(text, mode, engine),
    sourceText: text,
    inferred: false,
    confidence: null,
    reason: "Manually toggled"
  };
}

function replaceSelectedNodeWithPlainText(editor: Editor): boolean {
  const selectedMathNode = getSelectedMathNode(editor);
  if (!selectedMathNode) {
    return false;
  }

  const { schema, tr } = editor.state;
  const replacementText = selectedMathNode.node.attrs.sourceText ?? selectedMathNode.node.attrs.latex ?? "";
  const noInferMark = schema.marks.noInfer.create();
  const textNode = schema.text(replacementText, [noInferMark]);

  if (selectedMathNode.node.type.name === "displayMath") {
    const paragraph = schema.nodes.paragraph.create(null, [textNode]);
    editor.view.dispatch(
      tr
        .replaceWith(selectedMathNode.from, selectedMathNode.to, paragraph)
        .setSelection(TextSelection.create(tr.doc, selectedMathNode.from + 1))
        .scrollIntoView()
    );
    return true;
  }

  editor.view.dispatch(
    tr
      .replaceWith(selectedMathNode.from, selectedMathNode.to, textNode)
      .setSelection(TextSelection.create(tr.doc, selectedMathNode.from + replacementText.length))
      .scrollIntoView()
  );
  return true;
}

function replaceSelectedMathNode(editor: Editor, type: "inlineMath" | "displayMath"): boolean {
  const selectedMathNode = getSelectedMathNode(editor);
  if (!selectedMathNode) {
    return false;
  }

  const attrs = {
    ...selectedMathNode.node.attrs,
    inferred: false,
    confidence: null,
    reason: "Manually toggled"
  };

  if (selectedMathNode.node.type.name === "displayMath" && type === "inlineMath") {
    const paragraph = editor.state.schema.nodes.paragraph.create(null, [
      editor.state.schema.nodes.inlineMath.create(attrs)
    ]);
    const tr = editor.state.tr.replaceWith(selectedMathNode.from, selectedMathNode.to, paragraph);
    editor.view.dispatch(
      tr.setSelection(NodeSelection.create(tr.doc, selectedMathNode.from + 1)).scrollIntoView()
    );
    return true;
  }

  if (selectedMathNode.node.type.name === "inlineMath" && type === "displayMath") {
    const { selection, schema } = editor.state;
    const paragraph = selection.$from.parent;
    if (paragraph.type.name !== "paragraph") {
      return false;
    }

    const paragraphPos = selection.$from.start() - 1;
    const beforeContent = paragraph.content.cut(0, selection.$from.parentOffset);
    const afterContent = paragraph.content.cut(selection.$to.parentOffset, paragraph.content.size);
    const blocks = [];

    if (beforeContent.size > 0) {
      blocks.push(schema.nodes.paragraph.create(null, beforeContent));
    }
    blocks.push(schema.nodes.displayMath.create(attrs));
    if (afterContent.size > 0) {
      blocks.push(schema.nodes.paragraph.create(null, afterContent));
    }

    const tr = editor.state.tr.replaceWith(paragraphPos, paragraphPos + paragraph.nodeSize, blocks);
    const displayPos = paragraphPos + (beforeContent.size > 0 ? blocks[0].nodeSize : 0);
    editor.view.dispatch(
      tr.setSelection(NodeSelection.create(tr.doc, displayPos)).scrollIntoView()
    );
    return true;
  }

  return false;
}

export function toggleInlineMath(editor: Editor, engine: MathInferenceEngine): boolean {
  const selectedMathNode = getSelectedMathNode(editor);
  if (selectedMathNode?.node.type.name === "inlineMath") {
    return replaceSelectedNodeWithPlainText(editor);
  }
  if (selectedMathNode?.node.type.name === "displayMath") {
    return replaceSelectedMathNode(editor, "inlineMath");
  }

  const { selection } = editor.state;
  if (selection.empty) {
    return false;
  }

  const sourceText = editor.state.doc.textBetween(selection.from, selection.to, " ");
  return editor
    .chain()
    .focus()
    .insertContentAt(
      { from: selection.from, to: selection.to },
      {
        type: "inlineMath",
        attrs: createMathAttrs(sourceText, "inline", engine)
      }
    )
    .run();
}

export function toggleDisplayMath(editor: Editor, engine: MathInferenceEngine): boolean {
  const selectedMathNode = getSelectedMathNode(editor);
  if (selectedMathNode?.node.type.name === "displayMath") {
    return replaceSelectedNodeWithPlainText(editor);
  }
  if (selectedMathNode?.node.type.name === "inlineMath") {
    return replaceSelectedMathNode(editor, "displayMath");
  }

  const { selection, schema } = editor.state;
  if (selection.empty || !selection.$from.sameParent(selection.$to)) {
    return false;
  }
  if (selection.$from.parent.type.name !== "paragraph") {
    return false;
  }

  const paragraph = selection.$from.parent;
  const paragraphPos = selection.$from.start() - 1;
  const beforeContent = paragraph.content.cut(0, selection.$from.parentOffset);
  const afterContent = paragraph.content.cut(selection.$to.parentOffset, paragraph.content.size);
  const selectedText = editor.state.doc.textBetween(selection.from, selection.to, " ");
  const displayMath = schema.nodes.displayMath.create(createMathAttrs(selectedText, "display", engine));
  const blocks = [];

  if (beforeContent.size > 0) {
    blocks.push(schema.nodes.paragraph.create(null, beforeContent));
  }
  blocks.push(displayMath);
  if (afterContent.size > 0) {
    blocks.push(schema.nodes.paragraph.create(null, afterContent));
  }

  const tr = editor.state.tr.replaceWith(paragraphPos, paragraphPos + paragraph.nodeSize, blocks);
  const displayPos = paragraphPos + (blocks.length > 1 && beforeContent.size > 0 ? blocks[0].nodeSize : 0);
  editor.view.dispatch(
    tr.setSelection(NodeSelection.create(tr.doc, displayPos)).scrollIntoView()
  );
  return true;
}

export function setSelectionToParagraph(editor: Editor): boolean {
  if (replaceSelectedNodeWithPlainText(editor)) {
    return true;
  }

  const { selection, schema } = editor.state;
  if (selection.empty) {
    return false;
  }

  const noInferMark = schema.marks.noInfer.create();
  editor.view.dispatch(
    editor.state.tr
      .addMark(selection.from, selection.to, noInferMark)
      .removeStoredMark(noInferMark)
      .scrollIntoView()
  );
  return true;
}

export function selectCurrentParagraphContent(editor: Editor): boolean {
  const { selection, doc } = editor.state;
  const parent = selection.$from.parent;
  if (parent.type.name !== "paragraph") {
    return false;
  }

  const from = selection.$from.start();
  const to = selection.$from.end();
  if (from === to) {
    return false;
  }

  editor.view.dispatch(
    editor.state.tr.setSelection(TextSelection.create(doc, from, to)).scrollIntoView()
  );
  return true;
}
