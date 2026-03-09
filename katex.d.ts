declare module "katex" {
  export interface KatexRenderOptions {
    displayMode?: boolean;
    macros?: Record<string, string>;
    throwOnError?: boolean;
    strict?: boolean | "ignore" | "warn" | "error";
  }

  const katex: {
    renderToString(input: string, options?: KatexRenderOptions): string;
  };

  export default katex;
}
