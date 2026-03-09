import { describe, expect, it } from "vitest";
import { findClosedInlineDollarMath, findLikelyInlineMath } from "@/lib/editor/dollar-math";

describe("findClosedInlineDollarMath", () => {
  it("finds balanced inline dollar spans", () => {
    const spans = findClosedInlineDollarMath("Let $f(x)$ be continuous on $[0,1]$.");

    expect(spans).toHaveLength(2);
    expect(spans[0]).toMatchObject({
      start: 4,
      end: 10,
      latex: "f(x)",
      sourceText: "$f(x)$",
      inferred: false
    });
    expect(spans[1]).toMatchObject({
      start: 28,
      end: 35,
      latex: "[0,1]",
      sourceText: "$[0,1]$",
      inferred: false
    });
  });

  it("ignores unmatched dollar delimiters", () => {
    const spans = findClosedInlineDollarMath("This has $one opener only.");

    expect(spans).toEqual([]);
  });

  it("ignores escaped dollar signs", () => {
    const spans = findClosedInlineDollarMath("Price is \\$5 and math is $x+y$.");

    expect(spans).toHaveLength(1);
    expect(spans[0]).toMatchObject({
      start: 25,
      end: 30,
      latex: "x+y",
      sourceText: "$x+y$",
      inferred: false
    });
  });
});

describe("findLikelyInlineMath", () => {
  it("detects operator-heavy inline expressions without dollar delimiters", () => {
    const spans = findLikelyInlineMath("We need x + y = z before continuing.", {
      allowTrailingBoundary: true
    });

    expect(spans).toHaveLength(1);
    expect(spans[0]).toMatchObject({
      latex: "x + y = z",
      sourceText: "x + y = z",
      inferred: true
    });
  });

  it("detects latex commands once they hit a boundary", () => {
    const spans = findLikelyInlineMath("Choose \\epsilon small enough.", {
      allowTrailingBoundary: true
    });

    expect(spans).toHaveLength(1);
    expect(spans[0]).toMatchObject({
      latex: "\\epsilon",
      sourceText: "\\epsilon",
      inferred: true
    });
  });

  it("captures full relation spans around latex relations", () => {
    const spans = findLikelyInlineMath("Suppose x \\notin X for contradiction.", {
      allowTrailingBoundary: true
    });

    expect(spans).toHaveLength(1);
    expect(spans[0]).toMatchObject({
      latex: "x \\notin X",
      sourceText: "x \\notin X",
      inferred: true
    });
  });

  it("captures full tight relation spans without spaces around the command", () => {
    const spans = findLikelyInlineMath("Suppose x\\in X for contradiction.", {
      allowTrailingBoundary: true
    });

    expect(spans).toHaveLength(1);
    expect(spans[0]).toMatchObject({
      latex: "x\\in X",
      sourceText: "x\\in X",
      inferred: true
    });
  });

  it("does not promote a standalone relation command before the right-hand side exists", () => {
    const spans = findLikelyInlineMath("Suppose x \\in ", {
      allowTrailingBoundary: true
    });

    expect(spans).toEqual([]);
  });

  it("does not auto-promote partial content inside an unfinished dollar span", () => {
    const spans = findLikelyInlineMath("Suppose $x \\notin X", {
      allowTrailingBoundary: true
    });

    expect(spans).toEqual([]);
  });

  it("keeps explicit dollar spans whole instead of mixing them with auto inference", () => {
    const spans = findLikelyInlineMath("Suppose $x \\notin X$ for contradiction.", {
      allowTrailingBoundary: true
    });

    expect(spans).toHaveLength(1);
    expect(spans[0]).toMatchObject({
      latex: "x \\notin X",
      sourceText: "$x \\notin X$",
      inferred: false
    });
  });

  it("pauses later auto inference once an explicit dollar span starts", () => {
    const spans = findLikelyInlineMath("Suppose $x \\notin X$ and y + z = 0.", {
      allowTrailingBoundary: true
    });

    expect(spans).toHaveLength(1);
    expect(spans[0]).toMatchObject({
      latex: "x \\notin X",
      sourceText: "$x \\notin X$",
      inferred: false
    });
  });

  it("does not infer plain language runs as math", () => {
    const spans = findLikelyInlineMath("this is just a string of letters", {
      allowTrailingBoundary: true
    });

    expect(spans).toEqual([]);
  });
});
