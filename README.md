# Better Overleaf MVP

Local-first Next.js demo of an Overleaf-style visual LaTeX editor with in-place math rendering and a deterministic math inference layer kept behind an interface for later expansion.

## Stack

- Next.js 14
- TypeScript
- TipTap
- KaTeX
- Tailwind CSS
- Vitest

## Features

- Rich text editor with semantic `paragraph`, `text`, `inlineMath`, and `displayMath` nodes
- Type `$...$` directly in the visual editor and collapse it into rendered inline math when the closing `$` is typed
- Rendered math nodes with click-to-edit raw LaTeX
- Manual override via buttons, slash commands, and keyboard shortcuts
- Local persistence in `localStorage`
- Editable LaTeX preamble with export support and live macro expansion for common definitions
- LaTeX export to a complete compilable document
- Limited LaTeX import for plain text, `$...$`, `\(...\)`, and `\[...\]`
- Collapsible developer tools panel for document JSON, rendered span boundaries, and export preview
- Lightweight tests for inference, export, and import

## Setup

Required: Node.js 20+ and npm.

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

Run tests with:

```bash
npm run test
```

## Editor controls

- Type inline math directly as `$x^2 + y^2$`
- `Cmd/Ctrl+M`: toggle inline math
- `Shift+Cmd/Ctrl+M`: toggle display math
- Slash commands:
  - `/math-inline`
  - `/math-display`
  - `/paragraph`
- Click any rendered math node to edit its raw LaTeX source
- Add packages and custom commands in the preamble editor inside Developer Tools

## Simplifications

- The primary workflow is explicit dollar-delimited math entry. The heuristic inference engine is still in the codebase behind `MathInferenceEngine`, but it is no longer the main editor path.
- Dollar parsing is paragraph-local for live typing, with a full pass on initial load/import.
- LaTeX import is intentionally limited to paragraphs, inline math, and display math. It does not try to parse arbitrary environments, macros, or nested structures.
- Preamble preview is KaTeX-based, so package loading is exported verbatim for real LaTeX compilation, while live preview only honors KaTeX-supported commands plus parsed `\newcommand`, `\renewcommand`, `\providecommand`, `\def`, and `\DeclareMathOperator` definitions.
- Manual “plain text” overrides are preserved with an internal no-infer mark so reverted spans do not immediately get re-inferred.
