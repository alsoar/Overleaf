"use client";

import type { InferenceDebugSpan } from "@/lib/editor/types";

interface DebugPanelProps {
  documentJson: string;
  inferredSpans: InferenceDebugSpan[];
  latexPreview: string;
  preamble: string;
  importValue: string;
  onPreambleChange: (value: string) => void;
  onImportValueChange: (value: string) => void;
  onImport: () => void;
  onCopyLatex: () => void;
}

export function DebugPanel({
  documentJson,
  inferredSpans,
  latexPreview,
  preamble,
  importValue,
  onPreambleChange,
  onImportValueChange,
  onImport,
  onCopyLatex
}: DebugPanelProps) {
  return (
    <aside className="flex h-full flex-col gap-4 rounded-[1.25rem] border border-slate-300 bg-white p-4 shadow-sm">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-xs uppercase tracking-[0.24em] text-slate-500">Developer Tools</p>
          <h2 className="text-lg font-semibold text-slate-900">Semantic state</h2>
        </div>
        <button
          type="button"
          onClick={onCopyLatex}
          className="rounded-full border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:border-slate-400"
        >
          Copy LaTeX
        </button>
      </div>

      <section className="rounded-xl border border-slate-200 bg-slate-50 p-3">
        <p className="mb-2 text-xs uppercase tracking-[0.24em] text-slate-500">Document JSON</p>
        <pre className="debug-pre font-mono text-xs text-slate-700">{documentJson}</pre>
      </section>

      <section className="rounded-xl border border-slate-200 bg-slate-50 p-3">
        <p className="mb-2 text-xs uppercase tracking-[0.24em] text-slate-500">Math Spans</p>
        <pre className="debug-pre font-mono text-xs text-slate-700">
          {JSON.stringify(inferredSpans, null, 2)}
        </pre>
      </section>

      <section className="rounded-xl border border-slate-200 bg-slate-50 p-3">
        <div className="mb-2 flex items-center justify-between">
          <p className="text-xs uppercase tracking-[0.24em] text-slate-500">Preamble</p>
          <span className="text-[11px] text-slate-500">
            Preview uses macros from <span className="font-mono">\newcommand</span>, <span className="font-mono">\def</span>, and <span className="font-mono">\DeclareMathOperator</span>.
          </span>
        </div>
        <textarea
          value={preamble}
          onChange={(event) => onPreambleChange(event.target.value)}
          className="min-h-28 w-full rounded-xl border border-slate-300 bg-white p-3 font-mono text-xs text-slate-800 outline-none ring-0 transition focus:border-slate-400"
          placeholder={"\\usepackage{mathtools}\n\\newcommand{\\R}{\\mathbb{R}}"}
        />
      </section>

      <section className="rounded-xl border border-slate-200 bg-slate-50 p-3">
        <p className="mb-2 text-xs uppercase tracking-[0.24em] text-slate-500">LaTeX Preview</p>
        <pre className="debug-pre font-mono text-xs text-slate-700">{latexPreview}</pre>
      </section>

      <section className="flex flex-1 flex-col rounded-xl border border-slate-200 bg-slate-50 p-3">
        <div className="mb-2 flex items-center justify-between">
          <p className="text-xs uppercase tracking-[0.24em] text-slate-500">Import LaTeX</p>
          <button
            type="button"
            onClick={onImport}
            className="rounded-full bg-slate-900 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-slate-700"
          >
            Import
          </button>
        </div>
        <textarea
          value={importValue}
          onChange={(event) => onImportValueChange(event.target.value)}
          className="min-h-40 flex-1 rounded-xl border border-slate-300 bg-white p-3 font-mono text-xs text-slate-800 outline-none ring-0 transition focus:border-slate-400"
          placeholder={"Paste plain text, a full LaTeX document, $...$, \\(...\\), or \\[...\\]"}
        />
      </section>
    </aside>
  );
}
