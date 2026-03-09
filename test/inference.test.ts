import { describe, expect, it } from "vitest";
import { HeuristicMathInferenceEngine } from "@/lib/inference/heuristic-engine";

describe("HeuristicMathInferenceEngine", () => {
  const engine = new HeuristicMathInferenceEngine();

  it("detects set membership language", () => {
    const spans = engine.infer("Let x be in R");

    expect(spans).toHaveLength(1);
    expect(spans[0]).toMatchObject({
      sourceText: "x be in R",
      latex: "x \\in \\mathbb{R}",
      mode: "inline"
    });
  });

  it("detects function mapping language", () => {
    const spans = engine.infer("f from X to R is continuous");

    expect(spans[0]).toMatchObject({
      sourceText: "f from X to R",
      latex: "f : X \\to \\mathbb{R}",
      mode: "inline"
    });
  });

  it("detects display-style summations", () => {
    const spans = engine.infer("sum from i = 1 to n of x_i squared");

    expect(spans[0]).toMatchObject({
      latex: "\\sum_{i=1}^{n} x_i^2",
      mode: "display"
    });
    expect(spans[0].confidence).toBeGreaterThan(0.9);
  });
});
