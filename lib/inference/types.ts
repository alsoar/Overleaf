import type { MathMode } from "@/lib/editor/types";

export interface InferenceContext {
  paragraphText?: string;
}

export interface InferredMathSpan {
  start: number;
  end: number;
  sourceText: string;
  latex: string;
  mode: MathMode;
  confidence: number;
  reason: string;
}

export interface MathInferenceEngine {
  infer(text: string, context?: InferenceContext): InferredMathSpan[];
}
