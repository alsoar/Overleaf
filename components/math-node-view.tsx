"use client";

import katex from "katex";
import { useEffect, useMemo, useRef, useState } from "react";
import { NodeViewWrapper, type NodeViewProps } from "@tiptap/react";
import { useMathPreamble } from "@/lib/latex/preamble-store";

interface MathNodeViewComponentProps extends NodeViewProps {
  mode: "inline" | "display";
}

function renderLatex(latex: string, displayMode: boolean, macros: Record<string, string>) {
  return katex.renderToString(latex || "\\,", {
    displayMode,
    macros,
    throwOnError: false,
    strict: "ignore"
  });
}

export function MathNodeView({ mode, node, selected, updateAttributes }: MathNodeViewComponentProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<string>(node.attrs.latex ?? "");
  const inputRef = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null);
  const isDisplay = mode === "display";
  const isInferred = Boolean(node.attrs.inferred);
  const isUncertain = isInferred && (node.attrs.confidence ?? 1) < 0.82;
  const { macros } = useMathPreamble();

  useEffect(() => {
    setDraft(node.attrs.latex ?? "");
  }, [node.attrs.latex]);

  useEffect(() => {
    if (editing) {
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  }, [editing]);

  const html = useMemo(
    () => renderLatex(node.attrs.latex ?? "", isDisplay, macros),
    [isDisplay, macros, node.attrs.latex]
  );

  const commit = () => {
    const trimmed = draft.trim();
    updateAttributes({
      latex: trimmed,
      sourceText: isDisplay ? `$$${trimmed}$$` : `$${trimmed}$`,
      inferred: false,
      confidence: null,
      reason: "Edited manually"
    });
    setEditing(false);
  };

  const cancel = () => {
    setDraft(node.attrs.latex ?? "");
    setEditing(false);
  };

  const wrapperClass = [
    isDisplay ? "math-node-display" : "math-node-inline",
    isInferred ? "math-node-inferred" : "",
    isUncertain ? "math-node-uncertain" : "",
    selected ? "math-node-selected" : ""
  ]
    .filter(Boolean)
    .join(" ");

  if (editing) {
    return (
      <NodeViewWrapper as={isDisplay ? "div" : "span"} className={wrapperClass}>
        {isDisplay ? (
          <div className="math-node-source math-node-source-display">
            <span className="math-node-delimiter">$$</span>
            <textarea
              ref={(element) => {
                inputRef.current = element;
              }}
              className="math-node-editor"
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              onBlur={commit}
              onKeyDown={(event) => {
                if (event.key === "Escape") {
                  event.preventDefault();
                  cancel();
                }
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  commit();
                }
              }}
            />
            <span className="math-node-delimiter">$$</span>
          </div>
        ) : (
          <span className="math-node-source">
            <span className="math-node-delimiter">$</span>
            <input
              ref={(element) => {
                inputRef.current = element;
              }}
              className="math-node-editor"
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              onBlur={commit}
              onKeyDown={(event) => {
                if (event.key === "Escape") {
                  event.preventDefault();
                  cancel();
                }
                if (event.key === "Enter") {
                  event.preventDefault();
                  commit();
                }
              }}
            />
            <span className="math-node-delimiter">$</span>
          </span>
        )}
      </NodeViewWrapper>
    );
  }

  return (
    <NodeViewWrapper
      as={isDisplay ? "div" : "span"}
      className={wrapperClass}
      title={isInferred ? `${node.attrs.reason ?? "Auto-detected math"} (${Math.round((node.attrs.confidence ?? 0) * 100)}%)` : node.attrs.reason ?? "Rendered math"}
      onClick={() => setEditing(true)}
    >
      <span dangerouslySetInnerHTML={{ __html: html }} />
    </NodeViewWrapper>
  );
}
