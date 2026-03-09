import { Mark, mergeAttributes } from "@tiptap/core";

export const NoInferMark = Mark.create({
  name: "noInfer",
  inclusive: false,

  parseHTML() {
    return [
      {
        tag: "span[data-no-infer]"
      }
    ];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      "span",
      mergeAttributes(HTMLAttributes, {
        "data-no-infer": "true",
        class: "no-infer"
      }),
      0
    ];
  }
});
