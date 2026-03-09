import { createDocument, createParagraphNode, createTextNode } from "@/lib/editor/types";

export const STORAGE_KEY = "better-overleaf:mvp-document";

export function createStarterDocument() {
  return createDocument([
    createParagraphNode([
      createTextNode("Let $f(x)=x^2$ be continuous on $[0,1]$ and suppose $0<|x-a|<\\delta$.")
    ]),
    createParagraphNode([
      createTextNode("Close a dollar pair and the visual editor collapses it into rendered math.")
    ]),
    createParagraphNode([
      createTextNode("It will also infer math-looking spans such as x + y = z or \\epsilon > 0.")
    ])
  ]);
}
