import { Node, mergeAttributes } from "@tiptap/core";
import { ReactNodeViewRenderer } from "@tiptap/react";
import { MathNodeView } from "@/components/math-node-view";

export const DisplayMathNode = Node.create({
  name: "displayMath",
  group: "block",
  atom: true,
  selectable: true,
  isolating: true,

  addAttributes() {
    return {
      latex: {
        default: ""
      },
      sourceText: {
        default: null
      },
      inferred: {
        default: false
      },
      confidence: {
        default: null
      },
      reason: {
        default: null
      }
    };
  },

  parseHTML() {
    return [
      {
        tag: 'div[data-type="display-math"]'
      }
    ];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      "div",
      mergeAttributes(HTMLAttributes, {
        "data-type": "display-math"
      })
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer((props) => <MathNodeView {...props} mode="display" />);
  }
});
