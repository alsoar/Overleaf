import type { Editor } from "@tiptap/react";
import { TextSelection } from "@tiptap/pm/state";
import type { InferenceDebugSpan, MathNodeAttributes } from "@/lib/editor/types";

interface InlineMathCandidate {
  start: number;
  end: number;
  latex: string;
  sourceText: string;
  confidence: number;
  reason: string;
  inferred: boolean;
}

interface DetectionOptions {
  allowTrailingBoundary?: boolean;
}

const commandPattern = String.raw`\\[A-Za-z]+(?:_\{?[A-Za-z0-9]+\}?|\^\{?[A-Za-z0-9]+\}?)*(?:\{[^{}\n]*\})*`;
const functionLikePattern = String.raw`[A-Za-z](?:_[A-Za-z0-9]+|\^\{?[A-Za-z0-9]+\}?)?(?:\([^()\n]*\))?`;
const indexedVariablePattern = String.raw`[A-Za-z](?:_[A-Za-z0-9]+|\^\{?[A-Za-z0-9]+\}?)`;
const numberPattern = String.raw`\d+(?:\.\d+)?`;
const absoluteValuePattern = String.raw`\|[^|\n]+\|`;
const groupingPattern = String.raw`\([^()\n]*\)|\[[^[\]\n]*\]|\{[^{}\n]*\}`;
const atomPattern = `(?:${commandPattern}|${absoluteValuePattern}|${functionLikePattern}|${numberPattern}|${groupingPattern}|[()\\[\\]{}|])`;
const relationCommandPattern = String.raw`\\[A-Za-z]+\b`;
const relationOperatorPattern = String.raw`(?:=|\+|<|>|\||-|/|\*|\^|_|${relationCommandPattern})`;
const operatorExpressionPattern = new RegExp(
  `${atomPattern}(?:\\s*${relationOperatorPattern}\\s*${atomPattern})+`,
  "g"
);
const commandOnlyPattern = new RegExp(commandPattern, "g");
const indexedOnlyPattern = new RegExp(indexedVariablePattern, "g");
const relationCommandOnlyPattern = /^(?:\\(?:approx|cap|cdot|cong|cup|equiv|geq|iff|implies|in|leftarrow|leftrightarrow|leq|mapsto|mid|ne|neq|notin|parallel|perp|propto|rightarrow|sim|subset|subseteq|supset|supseteq|times|to))$/;
const relationExpressionPattern = new RegExp(
  `${functionLikePattern}\\s*${relationCommandPattern}\\s*(?:${functionLikePattern}|${numberPattern}|${groupingPattern}|${commandPattern})`,
  "g"
);

interface DollarScanResult {
  explicitCandidates: InlineMathCandidate[];
  protectedRanges: Array<readonly [number, number]>;
  autoInferenceBoundary: number | null;
}

function isEscaped(text: string, index: number): boolean {
  let slashCount = 0;
  for (let cursor = index - 1; cursor >= 0 && text[cursor] === "\\"; cursor -= 1) {
    slashCount += 1;
  }
  return slashCount % 2 === 1;
}

function isValidLeadingBoundary(char: string | undefined) {
  return char === undefined || /\s|[(\[{,;:]/.test(char);
}

function isValidTrailingBoundary(char: string | undefined, allowTrailingBoundary: boolean) {
  if (char === undefined) {
    return allowTrailingBoundary;
  }
  return /\s|[).,\]}!?;:]/.test(char);
}

function countMatches(text: string, pattern: RegExp) {
  const matches = text.match(pattern);
  return matches ? matches.length : 0;
}

function scoreAutoCandidate(sourceText: string) {
  let score = 0.56;
  if (/\\[A-Za-z]+/.test(sourceText)) {
    score += 0.2;
  }
  if (/[=+<>|]/.test(sourceText)) {
    score += 0.16;
  }
  if (/[_^]/.test(sourceText)) {
    score += 0.1;
  }
  if (/[A-Za-z]\(/.test(sourceText)) {
    score += 0.05;
  }
  score += Math.min(0.08, countMatches(sourceText, /[=+<>|]/g) * 0.03);
  return Math.min(0.97, score);
}

function normalizeCandidateLatex(sourceText: string) {
  return sourceText.trim().replace(/\s+/g, " ");
}

function createAutoCandidate(text: string, start: number, end: number, reason: string): InlineMathCandidate | null {
  const sourceText = text.slice(start, end).trim();
  if (sourceText.length === 0) {
    return null;
  }
  if (!/[\\=+<>|_^]/.test(sourceText)) {
    return null;
  }
  if (/^[A-Za-z]+(?:\s+[A-Za-z]+)+$/.test(sourceText)) {
    return null;
  }

  return {
    start,
    end,
    latex: normalizeCandidateLatex(sourceText),
    sourceText,
    confidence: scoreAutoCandidate(sourceText),
    reason,
    inferred: true
  };
}

function isStandaloneRelationCommand(sourceText: string) {
  return relationCommandOnlyPattern.test(sourceText.trim());
}

function resolveCandidates(candidates: InlineMathCandidate[]): InlineMathCandidate[] {
  const accepted: InlineMathCandidate[] = [];
  for (const candidate of [...candidates].sort((left, right) => {
    if (left.start !== right.start) {
      return left.start - right.start;
    }
    if (left.confidence !== right.confidence) {
      return right.confidence - left.confidence;
    }
    return (right.end - right.start) - (left.end - left.start);
  })) {
    const overlaps = accepted.some(
      (existing) => candidate.start < existing.end && candidate.end > existing.start
    );
    if (!overlaps) {
      accepted.push(candidate);
    }
  }
  return accepted.sort((left, right) => left.start - right.start);
}

function matchPatternCandidates(
  text: string,
  pattern: RegExp,
  reason: string,
  options: DetectionOptions
) {
  const candidates: InlineMathCandidate[] = [];
  for (const match of text.matchAll(pattern)) {
    if (match.index === undefined) {
      continue;
    }

    const start = match.index;
    const end = start + match[0].length;
    if (
      !isValidLeadingBoundary(text[start - 1]) ||
      !isValidTrailingBoundary(text[end], options.allowTrailingBoundary ?? false)
    ) {
      continue;
    }

    const candidate = createAutoCandidate(text, start, end, reason);
    if (candidate) {
      candidates.push(candidate);
    }
  }
  return candidates;
}

function scanDollarRegions(text: string): DollarScanResult {
  const explicitCandidates: InlineMathCandidate[] = [];
  const protectedRanges: Array<readonly [number, number]> = [];
  let autoInferenceBoundary: number | null = null;
  let openingIndex: number | null = null;

  for (let index = 0; index < text.length; index += 1) {
    if (text[index] !== "$" || isEscaped(text, index)) {
      continue;
    }

    const previous = text[index - 1] ?? "";
    const next = text[index + 1] ?? "";
    if (previous === "$" || next === "$") {
      continue;
    }

    if (openingIndex === null) {
      if (autoInferenceBoundary === null) {
        autoInferenceBoundary = index;
      }
      openingIndex = index;
      continue;
    }

    const rawLatex = text.slice(openingIndex + 1, index);
    if (rawLatex.trim().length > 0 && !rawLatex.includes("\n")) {
      explicitCandidates.push({
        start: openingIndex,
        end: index + 1,
        latex: rawLatex.trim(),
        sourceText: text.slice(openingIndex, index + 1),
        confidence: 1,
        reason: "Closed dollar pair",
        inferred: false
      });
    }
    protectedRanges.push([openingIndex, index + 1] as const);
    openingIndex = null;
  }

  if (openingIndex !== null) {
    protectedRanges.push([openingIndex, text.length] as const);
  }

  return {
    explicitCandidates,
    protectedRanges,
    autoInferenceBoundary
  };
}

export function findClosedInlineDollarMath(text: string): InlineMathCandidate[] {
  return scanDollarRegions(text).explicitCandidates;
}

export function findLikelyInlineMath(text: string, options: DetectionOptions = {}): InlineMathCandidate[] {
  const { explicitCandidates, protectedRanges, autoInferenceBoundary } = scanDollarRegions(text);
  const overlapsProtectedRange = (candidate: InlineMathCandidate) =>
    protectedRanges.some(([start, end]) => candidate.start < end && candidate.end > start);
  const isAfterExplicitDollar = (candidate: InlineMathCandidate) =>
    autoInferenceBoundary !== null && candidate.start >= autoInferenceBoundary;

  const autoCandidates = [
    ...matchPatternCandidates(text, relationExpressionPattern, "Math relation", options),
    ...matchPatternCandidates(text, operatorExpressionPattern, "Math-like symbols", options),
    ...matchPatternCandidates(text, commandOnlyPattern, "Backslash command", options),
    ...matchPatternCandidates(text, indexedOnlyPattern, "Subscript or superscript", options)
  ].filter(
    (candidate) =>
      !overlapsProtectedRange(candidate) &&
      !isAfterExplicitDollar(candidate) &&
      !isStandaloneRelationCommand(candidate.sourceText)
  );

  return resolveCandidates([...explicitCandidates, ...autoCandidates]);
}

function createMathAttrs(span: InlineMathCandidate): MathNodeAttributes {
  return {
    latex: span.latex,
    sourceText: span.sourceText,
    inferred: span.inferred,
    confidence: span.inferred ? span.confidence : null,
    reason: span.reason
  };
}

function extendMathToTrailingBrace(editor: Editor, paragraphPos: number): InferenceDebugSpan[] {
  const debugSpans: InferenceDebugSpan[] = [];

  while (true) {
    const paragraph = editor.state.doc.nodeAt(paragraphPos);
    if (!paragraph || paragraph.type.name !== "paragraph") {
      return debugSpans;
    }

    const children: Array<{ index: number; offset: number; textOffset: number; node: typeof paragraph.firstChild }> = [];
    let textOffset = 0;
    paragraph.forEach((node, offset, index) => {
      children.push({
        index,
        offset,
        textOffset,
        node
      });
      if (node.isText) {
        textOffset += node.text?.length ?? 0;
      } else {
        textOffset += node.textContent.length;
      }
    });

    let continuation:
      | {
          from: number;
          to: number;
          attrs: MathNodeAttributes;
          selectionPos: number;
          debugSpan: InferenceDebugSpan;
        }
      | null = null;

    for (let childIndex = children.length - 1; childIndex >= 0; childIndex -= 1) {
      const child = children[childIndex];
      if (!child.node?.isText) {
        continue;
      }

      const text = child.node.text ?? "";
      const braceIndex = text.lastIndexOf("}");
      if (braceIndex === -1) {
        continue;
      }

      let mathIndex = childIndex - 1;
      while (mathIndex >= 0 && children[mathIndex].node?.type.name !== "inlineMath") {
        if (!children[mathIndex].node?.isText) {
          mathIndex = -1;
          break;
        }
        mathIndex -= 1;
      }

      if (mathIndex < 0) {
        continue;
      }

      const mathNode = children[mathIndex].node;
      const mathLatex = mathNode?.attrs?.latex ?? "";
      if (mathLatex.trim().length === 0) {
        continue;
      }

      let suffixText = "";
      let valid = true;
      for (let index = mathIndex + 1; index <= childIndex; index += 1) {
        const current = children[index].node;
        if (!current?.isText) {
          valid = false;
          break;
        }
        const currentText = current.text ?? "";
        suffixText += index === childIndex ? currentText.slice(0, braceIndex) : currentText;
      }

      if (!valid || suffixText.trim().length === 0) {
        continue;
      }

      const mergedLatex = normalizeCandidateLatex(`${mathLatex}${suffixText}`);
      const from = paragraphPos + 1 + children[mathIndex].offset;
      const to = paragraphPos + 1 + child.offset + braceIndex + 1;
      const attrs: MathNodeAttributes = {
        latex: mergedLatex,
        sourceText: `$${mergedLatex}$`,
        inferred: false,
        confidence: null,
        reason: "Extended with trailing brace"
      };
      const inlineMath = editor.state.schema.nodes.inlineMath.create(attrs);

      continuation = {
        from,
        to,
        attrs,
        selectionPos: from + inlineMath.nodeSize,
        debugSpan: {
          paragraphPos,
          paragraphText: paragraph.textContent.replace("}", ""),
          start: children[mathIndex].textOffset,
          end: child.textOffset + braceIndex,
          sourceText: `${mathNode?.attrs?.sourceText ?? mathLatex}${suffixText}`,
          latex: mergedLatex,
          mode: "inline",
          confidence: 1,
          reason: "Extended from previous math mode"
        }
      };
      break;
    }

    if (!continuation) {
      return debugSpans;
    }

    const inlineMath = editor.state.schema.nodes.inlineMath.create(continuation.attrs);
    const tr = editor.state.tr.replaceWith(continuation.from, continuation.to, inlineMath);
    editor.view.dispatch(
      tr
        .setSelection(TextSelection.create(tr.doc, continuation.selectionPos))
        .scrollIntoView()
    );
    debugSpans.push(continuation.debugSpan);
  }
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

export function applyDollarMathToParagraph(
  editor: Editor,
  paragraphPos: number,
  options: DetectionOptions = {}
): InferenceDebugSpan[] {
  const manualDebugSpans = extendMathToTrailingBrace(editor, paragraphPos);
  const paragraph = editor.state.doc.nodeAt(paragraphPos);
  if (!paragraph || paragraph.type.name !== "paragraph") {
    return manualDebugSpans;
  }

  const replacements: Array<{
    from: number;
    to: number;
    attrs: MathNodeAttributes;
  }> = [];
  const debugSpans: InferenceDebugSpan[] = [];

  paragraph.forEach((child, offset) => {
    if (!child.isText || child.marks.some((mark) => mark.type.name === "noInfer")) {
      return;
    }

    const text = child.text ?? "";
    const spans = findLikelyInlineMath(text, options);
    for (const span of spans) {
      replacements.push({
        from: paragraphPos + 1 + offset + span.start,
        to: paragraphPos + 1 + offset + span.end,
        attrs: createMathAttrs(span)
      });
      debugSpans.push({
        paragraphPos,
        paragraphText: paragraph.textContent,
        start: span.start,
        end: span.end,
        sourceText: span.sourceText,
        latex: span.latex,
        mode: "inline",
        confidence: span.confidence,
        reason: span.reason
      });
    }
  });

  if (replacements.length === 0) {
    return manualDebugSpans;
  }

  const tr = editor.state.tr;
  replacements
    .sort((left, right) => right.from - left.from)
    .forEach((replacement) => {
      tr.replaceWith(
        replacement.from,
        replacement.to,
        editor.state.schema.nodes.inlineMath.create(replacement.attrs)
      );
    });

  if (tr.docChanged) {
    editor.view.dispatch(tr.scrollIntoView());
  }

  return [...manualDebugSpans, ...debugSpans];
}

export function applyDollarMathAcrossDocument(editor: Editor): InferenceDebugSpan[] {
  const paragraphPositions: number[] = [];

  editor.state.doc.descendants((node, pos) => {
    if (node.type.name === "paragraph") {
      paragraphPositions.push(pos);
    }
  });

  const debugSpans: InferenceDebugSpan[] = [];
  for (const paragraphPos of paragraphPositions.sort((left, right) => right - left)) {
    debugSpans.push(...applyDollarMathToParagraph(editor, paragraphPos, { allowTrailingBoundary: true }));
  }

  return debugSpans.sort((left, right) => left.paragraphPos - right.paragraphPos || left.start - right.start);
}
