import { Node, mergeAttributes } from "@tiptap/core";
import { ReactNodeViewRenderer } from "@tiptap/react";
import { MathNodeView } from "@/components/math-node-view";

export const InlineMathNode = Node.create({
  name: "inlineMath",
  group: "inline",
  inline: true,
  atom: true,
  selectable: true,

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
        tag: 'span[data-type="inline-math"]'
      }
    ];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      "span",
      mergeAttributes(HTMLAttributes, {
        "data-type": "inline-math"
      })
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer((props) => <MathNodeView {...props} mode="inline" />);
  }
});
