"use client";

import {
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
  startTransition
} from "react";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import type { JSONContent } from "@tiptap/core";
import { DebugPanel } from "@/components/debug-panel";
import { DisplayMathNode } from "@/lib/editor/extensions/display-math";
import { InlineMathNode } from "@/lib/editor/extensions/inline-math";
import { NoInferMark } from "@/lib/editor/extensions/no-infer";
import {
  applyDollarMathAcrossDocument,
  applyDollarMathToParagraph,
  getActiveParagraphPos
} from "@/lib/editor/dollar-math";
import { createStarterDocument, STORAGE_KEY } from "@/lib/editor/sample-document";
import type { InferenceDebugSpan } from "@/lib/editor/types";
import {
  selectCurrentParagraphContent,
  setSelectionToParagraph,
  toggleDisplayMath,
  toggleInlineMath
} from "@/lib/editor/selection-commands";
import { HeuristicMathInferenceEngine } from "@/lib/inference/heuristic-engine";
import { PREAMBLE_STORAGE_KEY } from "@/lib/latex/preamble";
import { setMathPreamble } from "@/lib/latex/preamble-store";
import { exportDocumentToLatex } from "@/lib/latex/export";
import { importLatex } from "@/lib/latex/import";

const inferenceEngine = new HeuristicMathInferenceEngine();
const slashCommands = [
  {
    id: "math-inline",
    label: "/math-inline",
    description: "Convert the current selection to inline math."
  },
  {
    id: "math-display",
    label: "/math-display",
    description: "Lift the current selection into a display equation."
  },
  {
    id: "paragraph",
    label: "/paragraph",
    description: "Force the selection back to plain text."
  }
] as const;

interface SlashState {
  query: string;
  range: {
    from: number;
    to: number;
  };
  left: number;
  top: number;
}

function formatJson(value: JSONContent) {
  return JSON.stringify(value, null, 2);
}

export function EditorShell() {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const applyingDollarMathRef = useRef(false);
  const pastePendingRef = useRef(false);
  const documentJsonRef = useRef<JSONContent>(createStarterDocument());
  const preambleRef = useRef("");
  const [documentJson, setDocumentJson] = useState<JSONContent>(createStarterDocument());
  const [preamble, setPreamble] = useState("");
  const [latexPreview, setLatexPreview] = useState<string>(
    exportDocumentToLatex(createStarterDocument(), { preamble: "" })
  );
  const [renderedSpans, setRenderedSpans] = useState<InferenceDebugSpan[]>([]);
  const [importValue, setImportValue] = useState<string>(
    "Let \\(x \\in \\mathbb{R}\\) be fixed.\n\n\\[\n\\sum_{i=1}^{n} x_i^2\n\\]"
  );
  const [slashState, setSlashState] = useState<SlashState | null>(null);
  const [slashIndex, setSlashIndex] = useState(0);
  const [showDeveloperTools, setShowDeveloperTools] = useState(false);

  const deferredJson = useDeferredValue(formatJson(documentJson));
  const deferredLatex = useDeferredValue(latexPreview);

  const syncDocumentState = useCallback((nextDocument: JSONContent, nextPreamble = preambleRef.current) => {
    documentJsonRef.current = nextDocument;
    startTransition(() => {
      setDocumentJson(nextDocument);
      setLatexPreview(exportDocumentToLatex(nextDocument, { preamble: nextPreamble }));
    });
  }, []);

  const editor = useEditor(
    {
      extensions: [
        StarterKit.configure({
          blockquote: false,
          codeBlock: false,
          hardBreak: false,
          horizontalRule: false,
          orderedList: false,
          bulletList: false,
          heading: false
        }),
        NoInferMark,
        InlineMathNode,
        DisplayMathNode
      ],
      editorProps: {
        attributes: {
          class:
            "editor-surface overleaf-page rounded-none border-none text-[1.03rem] focus:outline-none"
        },
        handlePaste: () => {
          pastePendingRef.current = true;
          return false;
        }
      },
      content: createStarterDocument(),
      onCreate: ({ editor: createdEditor }) => {
        const storedPreamble = window.localStorage.getItem(PREAMBLE_STORAGE_KEY) ?? "";
        preambleRef.current = storedPreamble;
        setPreamble(storedPreamble);
        setMathPreamble(storedPreamble);

        const raw = window.localStorage.getItem(STORAGE_KEY);
        if (raw) {
          try {
            const parsed = JSON.parse(raw) as JSONContent;
            createdEditor.commands.setContent(parsed, false);
          } catch {
            createdEditor.commands.setContent(createStarterDocument(), false);
          }
        }

        const currentDoc = createdEditor.getJSON();
        syncDocumentState(currentDoc, storedPreamble);

        applyingDollarMathRef.current = true;
        const debug = applyDollarMathAcrossDocument(createdEditor);
        applyingDollarMathRef.current = false;
        setRenderedSpans(debug);

        const parsedDoc = createdEditor.getJSON();
        syncDocumentState(parsedDoc, storedPreamble);
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(parsedDoc));
      },
      onSelectionUpdate: ({ editor: updatedEditor }) => {
        const state = updatedEditor.state.selection;
        if (!state.empty) {
          setSlashState(null);
          return;
        }

        const parent = state.$from.parent;
        if (parent.type.name !== "paragraph") {
          setSlashState(null);
          return;
        }

        const textBefore = parent.textBetween(0, state.$from.parentOffset, "", "");
        const match = textBefore.match(/(?:^|\s)(\/[a-z-]*)$/i);
        if (!match) {
          setSlashState(null);
          return;
        }

        const slashToken = match[1];
        const coords = updatedEditor.view.coordsAtPos(state.from);
        const container = wrapperRef.current?.getBoundingClientRect();
        setSlashState({
          query: slashToken.slice(1),
          range: {
            from: state.from - slashToken.length,
            to: state.from
          },
          left: (coords.left - (container?.left ?? 0)) + 12,
          top: (coords.bottom - (container?.top ?? 0)) + 10
        });
        setSlashIndex(0);
      },
      onUpdate: ({ editor: updatedEditor, transaction }) => {
        const currentDoc = updatedEditor.getJSON();
        syncDocumentState(currentDoc);
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(currentDoc));

        if (applyingDollarMathRef.current || !transaction.docChanged) {
          return;
        }

        const isPasteUpdate =
          pastePendingRef.current ||
          transaction.getMeta("uiEvent") === "paste" ||
          transaction.getMeta("paste") === true;

        if (isPasteUpdate) {
          pastePendingRef.current = false;
          applyingDollarMathRef.current = true;
          const debug = applyDollarMathAcrossDocument(updatedEditor);
          applyingDollarMathRef.current = false;
          if (debug.length > 0) {
            setRenderedSpans(debug);
            const parsedDoc = updatedEditor.getJSON();
            syncDocumentState(parsedDoc);
            window.localStorage.setItem(STORAGE_KEY, JSON.stringify(parsedDoc));
          }
          return;
        }

        const paragraphPos = getActiveParagraphPos(updatedEditor);
        if (paragraphPos === null) {
          return;
        }

        applyingDollarMathRef.current = true;
        const debug = applyDollarMathToParagraph(updatedEditor, paragraphPos);
        applyingDollarMathRef.current = false;
        if (debug.length > 0) {
          setRenderedSpans(debug);
          const parsedDoc = updatedEditor.getJSON();
          syncDocumentState(parsedDoc);
          window.localStorage.setItem(STORAGE_KEY, JSON.stringify(parsedDoc));
        }
      }
    },
    [syncDocumentState]
  );

  useEffect(() => {
    preambleRef.current = preamble;
    setMathPreamble(preamble);
    startTransition(() => {
      setLatexPreview(exportDocumentToLatex(documentJsonRef.current, { preamble }));
    });
    window.localStorage.setItem(PREAMBLE_STORAGE_KEY, preamble);
  }, [preamble]);

  const filteredSlashCommands = useMemo(() => {
    const query = slashState?.query.toLowerCase() ?? "";
    return slashCommands.filter((command) => command.label.slice(1).includes(query));
  }, [slashState?.query]);

  const runSlashCommand = useCallback((commandId: (typeof slashCommands)[number]["id"]) => {
    if (!editor) {
      return;
    }

    const currentSlashState = slashState;
    if (!currentSlashState) {
      return;
    }

    editor.chain().focus().deleteRange(currentSlashState.range).run();
    setSlashState(null);

    if (editor.state.selection.empty) {
      selectCurrentParagraphContent(editor);
    }

    if (commandId === "math-inline") {
      toggleInlineMath(editor, inferenceEngine);
      return;
    }

    if (commandId === "math-display") {
      toggleDisplayMath(editor, inferenceEngine);
      return;
    }

    setSelectionToParagraph(editor);
  }, [editor, slashState]);

  useEffect(() => {
    if (!editor) {
      return;
    }

    const dom = editor.view.dom;
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && !event.shiftKey && event.key.toLowerCase() === "m") {
        event.preventDefault();
        toggleInlineMath(editor, inferenceEngine);
        return;
      }

      if ((event.metaKey || event.ctrlKey) && event.shiftKey && event.key.toLowerCase() === "m") {
        event.preventDefault();
        toggleDisplayMath(editor, inferenceEngine);
        return;
      }

      if (!slashState || filteredSlashCommands.length === 0) {
        return;
      }

      if (event.key === "ArrowDown") {
        event.preventDefault();
        setSlashIndex((current) => (current + 1) % filteredSlashCommands.length);
      } else if (event.key === "ArrowUp") {
        event.preventDefault();
        setSlashIndex((current) => (current - 1 + filteredSlashCommands.length) % filteredSlashCommands.length);
      } else if (event.key === "Escape") {
        event.preventDefault();
        setSlashState(null);
      } else if (event.key === "Enter") {
        event.preventDefault();
        const activeCommand = filteredSlashCommands[slashIndex] ?? filteredSlashCommands[0];
        runSlashCommand(activeCommand.id);
      }
    };

    dom.addEventListener("keydown", handleKeyDown);
    return () => {
      dom.removeEventListener("keydown", handleKeyDown);
    };
  }, [editor, filteredSlashCommands, runSlashCommand, slashIndex, slashState]);

  if (!editor) {
    return null;
  }

  const handleImport = () => {
    const imported = importLatex(importValue);
    preambleRef.current = imported.preamble;
    setPreamble(imported.preamble);
    setMathPreamble(imported.preamble);
    editor.commands.setContent(imported.document, false);
    applyingDollarMathRef.current = true;
    const debug = applyDollarMathAcrossDocument(editor);
    applyingDollarMathRef.current = false;
    setRenderedSpans(debug);
    const currentDoc = editor.getJSON();
    syncDocumentState(currentDoc, imported.preamble);
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(currentDoc));
    window.localStorage.setItem(PREAMBLE_STORAGE_KEY, imported.preamble);
  };

  const copyLatexPreview = async () => {
    try {
      await navigator.clipboard.writeText(latexPreview);
    } catch {
      // Clipboard access can be blocked by the browser; the preview stays visible in the panel.
    }
  };

  const topLevelBlocks = documentJson.content ?? [];
  const renderedMathCount = topLevelBlocks.reduce((count, block) => {
    if (block.type === "displayMath") {
      return count + 1;
    }
    if (block.type === "paragraph") {
      return count + (block.content ?? []).filter((node) => node.type === "inlineMath").length;
    }
    return count;
  }, 0);

  return (
    <main className="min-h-screen px-3 py-4 md:px-4 md:py-5">
      <div className="mx-auto flex max-w-[1700px] flex-col gap-4">
        <header className="overleaf-shell rounded-[1.2rem] border border-slate-300 px-5 py-4 shadow-sm">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <p className="text-xs uppercase tracking-[0.22em] text-slate-500">Visual Editor</p>
              <h1 className="text-[1.75rem] font-semibold tracking-tight text-slate-900">
                Overleaf-style rich text math editing
              </h1>
              <p className="mt-1 text-sm text-slate-600">
                Type prose directly into the page. When you close a balanced <span className="font-mono">$...$</span> pair,
                it resolves into rendered math in place. Pasted math-like text is also converted, and a trailing
                <span className="font-mono">{" }"}</span>
                can extend the previous formula through that brace. Plain text that clearly looks mathematical, such as
                <span className="font-mono"> x + y = z </span>
                or
                <span className="font-mono"> \epsilon &gt; 0 </span>
                is also auto-promoted once it reaches a boundary.
              </p>
            </div>
            <div className="flex items-center gap-3">
              <div className="rounded-full border border-slate-300 bg-white px-4 py-2 text-sm text-slate-700 shadow-sm">
                {renderedMathCount} rendered formula{renderedMathCount === 1 ? "" : "e"}
              </div>
              <div className="rounded-full border border-slate-300 bg-white px-4 py-2 text-sm text-slate-700 shadow-sm">
                Editing
              </div>
            </div>
          </div>
        </header>

        <section
          ref={wrapperRef}
          className="overleaf-workbench relative overflow-hidden rounded-[1.35rem] border border-slate-300 shadow-sm"
        >
          <div className="overleaf-toolbar flex flex-wrap items-center justify-between gap-3 px-4 py-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => toggleInlineMath(editor, inferenceEngine)}
                className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-700 transition hover:bg-slate-50"
              >
                Inline Math
              </button>
              <button
                type="button"
                onClick={() => toggleDisplayMath(editor, inferenceEngine)}
                className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-700 transition hover:bg-slate-50"
              >
                Display Math
              </button>
              <button
                type="button"
                onClick={() => setSelectionToParagraph(editor)}
                className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-700 transition hover:bg-slate-50"
              >
                Plain Text
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-sm text-slate-500">
              <span className="font-mono">type $...$</span>
              <span>Cmd/Ctrl+M inline</span>
              <span>Shift+Cmd/Ctrl+M display</span>
            </div>
          </div>

          <div className="px-4 py-6 md:px-8 md:py-8">
            <div className="rounded-sm border border-slate-300 bg-white">
              <EditorContent editor={editor} />
            </div>
          </div>

          {slashState && filteredSlashCommands.length > 0 ? (
            <div
              className="absolute z-20 w-72 rounded-xl border border-slate-300 bg-white p-2 shadow-lg"
              style={{
                left: `${slashState.left}px`,
                top: `${slashState.top}px`
              }}
            >
              {filteredSlashCommands.map((command, index) => (
                <button
                  key={command.id}
                  type="button"
                  onMouseDown={(event) => {
                    event.preventDefault();
                    runSlashCommand(command.id);
                  }}
                  className={[
                    "flex w-full flex-col rounded-lg px-3 py-2 text-left transition",
                    index === slashIndex ? "bg-slate-900 text-white" : "hover:bg-slate-100"
                  ].join(" ")}
                >
                  <span className="font-mono text-sm">{command.label}</span>
                  <span className="text-xs opacity-75">{command.description}</span>
                </button>
              ))}
            </div>
          ) : null}
        </section>

        <details className="rounded-[1.1rem] border border-slate-300 bg-white shadow-sm" open={showDeveloperTools}>
          <summary
            className="cursor-pointer list-none px-4 py-3 text-sm font-medium text-slate-700"
            onClick={(event) => {
              event.preventDefault();
              setShowDeveloperTools((current) => !current);
            }}
          >
            {showDeveloperTools ? "Hide" : "Show"} developer tools
          </summary>
          {showDeveloperTools ? (
            <div className="border-t border-slate-200 p-4">
              <DebugPanel
                documentJson={deferredJson}
                inferredSpans={renderedSpans}
                latexPreview={deferredLatex}
                preamble={preamble}
                importValue={importValue}
                onPreambleChange={setPreamble}
                onImportValueChange={setImportValue}
                onImport={handleImport}
                onCopyLatex={copyLatexPreview}
              />
            </div>
          ) : null}
        </details>
      </div>
    </main>
  );
}
