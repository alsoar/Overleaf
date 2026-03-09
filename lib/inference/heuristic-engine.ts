import type { InferredMathSpan, MathInferenceEngine } from "@/lib/inference/types";

interface Candidate {
  start: number;
  end: number;
  latex: string;
  mode: "inline" | "display";
  confidence: number;
  reason: string;
}

function wrapMathbb(token: string): string {
  return /^[RNZQC]$/.test(token) ? `\\mathbb{${token}}` : token;
}

function translateOperator(token: string): string {
  switch (token) {
    case "<=":
      return "\\leq";
    case ">=":
      return "\\geq";
    case "!=":
      return "\\neq";
    case "->":
      return "\\to";
    case "in":
      return "\\in";
    case "subset":
      return "\\subset";
    case "union":
      return "\\cup";
    case "intersection":
      return "\\cap";
    default:
      return token;
  }
}

export function normalizeMathExpression(input: string): string {
  return input
    .trim()
    .replace(/\s+/g, " ")
    .replace(/\b([A-Za-z][A-Za-z0-9_]*(?:\^[A-Za-z0-9]+)?)\s+squared\b/gi, "$1^2")
    .replace(/\b([A-Za-z][A-Za-z0-9_]*(?:\^[A-Za-z0-9]+)?)\s+cubed\b/gi, "$1^3")
    .replace(/<=/g, " \\leq ")
    .replace(/>=/g, " \\geq ")
    .replace(/!=/g, " \\neq ")
    .replace(/->/g, " \\to ")
    .replace(/\bin\b/g, " \\in ")
    .replace(/\bsubset\b/g, " \\subset ")
    .replace(/\bunion\b/g, " \\cup ")
    .replace(/\bintersection\b/g, " \\cap ")
    .replace(/\b(R|N|Z|Q|C)\b/g, (_, token: string) => wrapMathbb(token))
    .replace(/\s+/g, " ")
    .trim();
}

function createCandidate(
  text: string,
  start: number,
  end: number,
  latex: string,
  mode: "inline" | "display",
  confidence: number,
  reason: string
): Candidate | null {
  const safeStart = Math.max(0, start);
  const safeEnd = Math.min(text.length, end);
  if (safeEnd <= safeStart) {
    return null;
  }

  return {
    start: safeStart,
    end: safeEnd,
    latex: latex.trim(),
    mode,
    confidence,
    reason
  };
}

function captureStart(match: RegExpExecArray, capture: string): number {
  const offset = match[0].indexOf(capture);
  return match.index + Math.max(offset, 0);
}

function trimCandidate(text: string, candidate: Candidate): Candidate {
  let { start, end } = candidate;
  while (start < end && /\s/.test(text[start] ?? "")) {
    start += 1;
  }
  while (end > start && /\s/.test(text[end - 1] ?? "")) {
    end -= 1;
  }
  return {
    ...candidate,
    start,
    end
  };
}

function resolveCandidates(text: string, candidates: Candidate[]): InferredMathSpan[] {
  const sorted = [...candidates]
    .map((candidate) => trimCandidate(text, candidate))
    .filter((candidate) => candidate.end > candidate.start && candidate.latex.length > 0)
    .sort((left, right) => {
      if (left.start !== right.start) {
        return left.start - right.start;
      }
      if (left.confidence !== right.confidence) {
        return right.confidence - left.confidence;
      }
      return (right.end - right.start) - (left.end - left.start);
    });

  const accepted: Candidate[] = [];
  for (const candidate of sorted) {
    const overlaps = accepted.some(
      (existing) => candidate.start < existing.end && candidate.end > existing.start
    );
    if (!overlaps) {
      accepted.push(candidate);
    }
  }

  return accepted
    .sort((left, right) => left.start - right.start)
    .map((candidate) => ({
      start: candidate.start,
      end: candidate.end,
      sourceText: text.slice(candidate.start, candidate.end),
      latex: candidate.latex,
      mode: candidate.mode,
      confidence: candidate.confidence,
      reason: candidate.reason
    }));
}

export class HeuristicMathInferenceEngine implements MathInferenceEngine {
  infer(text: string): InferredMathSpan[] {
    const candidates: Candidate[] = [];

    const sumPattern =
      /\bsum from ([A-Za-z])\s*=\s*([A-Za-z0-9_]+)\s+to\s+([A-Za-z0-9_]+)\s+of\s+(.+)$/gi;
    for (const match of text.matchAll(sumPattern)) {
      if (match.index === undefined) {
        continue;
      }
      const [, variable, lower, upper, body] = match;
      const latex = `\\sum_{${variable}=${normalizeMathExpression(lower)}}^{${normalizeMathExpression(upper)}} ${normalizeMathExpression(body)}`;
      const candidate = createCandidate(
        text,
        match.index,
        match.index + match[0].length,
        latex,
        "display",
        0.96,
        "Summation phrase"
      );
      if (candidate) {
        candidates.push(candidate);
      }
    }

    const integralPattern =
      /\bintegral from ([A-Za-z0-9_()+\-./]+)\s+to\s+([A-Za-z0-9_()+\-./]+)(?:\s+of\s+(.+?))?(?:\s+d([A-Za-z]))?$/gi;
    for (const match of text.matchAll(integralPattern)) {
      if (match.index === undefined) {
        continue;
      }
      const [, lower, upper, body, variable] = match;
      const integrand = body ? ` ${normalizeMathExpression(body)}` : "";
      const differential = variable ? `\\, d${variable}` : "";
      const latex = `\\int_{${normalizeMathExpression(lower)}}^{${normalizeMathExpression(upper)}}${integrand}${differential}`;
      const candidate = createCandidate(
        text,
        match.index,
        match.index + match[0].length,
        latex,
        "display",
        0.94,
        "Integral phrase"
      );
      if (candidate) {
        candidates.push(candidate);
      }
    }

    const declarationPattern = /\b([A-Za-z])\s+be\s+in\s+(R|N|Z|Q|C)\b/gi;
    for (const match of text.matchAll(declarationPattern)) {
      if (match.index === undefined) {
        continue;
      }
      const [, symbol, setName] = match;
      const start = captureStart(match, symbol);
      const candidate = createCandidate(
        text,
        start,
        match.index + match[0].length,
        `${symbol} \\in ${wrapMathbb(setName)}`,
        "inline",
        0.88,
        "Set membership declaration"
      );
      if (candidate) {
        candidates.push(candidate);
      }
    }

    const membershipPattern = /\b([A-Za-z][A-Za-z0-9_]*)\s+in\s+(R|N|Z|Q|C)\b/gi;
    for (const match of text.matchAll(membershipPattern)) {
      if (match.index === undefined) {
        continue;
      }
      const [, symbol, setName] = match;
      const candidate = createCandidate(
        text,
        match.index,
        match.index + match[0].length,
        `${symbol} \\in ${wrapMathbb(setName)}`,
        "inline",
        0.82,
        "Set membership"
      );
      if (candidate) {
        candidates.push(candidate);
      }
    }

    const fromToPattern = /\b([A-Za-z][A-Za-z0-9()]*)\s+from\s+([A-Za-z])\s+to\s+(R|N|Z|Q|C|[A-Za-z])\b/gi;
    for (const match of text.matchAll(fromToPattern)) {
      if (match.index === undefined) {
        continue;
      }
      const [, name, domain, codomain] = match;
      const candidate = createCandidate(
        text,
        match.index,
        match.index + match[0].length,
        `${name} : ${domain} \\to ${wrapMathbb(codomain)}`,
        "inline",
        0.9,
        "Function mapping phrase"
      );
      if (candidate) {
        candidates.push(candidate);
      }
    }

    const typedArrowPattern =
      /\b([A-Za-z][A-Za-z0-9()]*)\s*:\s*([A-Za-z])\s*->\s*(R|N|Z|Q|C|[A-Za-z])\b/gi;
    for (const match of text.matchAll(typedArrowPattern)) {
      if (match.index === undefined) {
        continue;
      }
      const [, name, domain, codomain] = match;
      const candidate = createCandidate(
        text,
        match.index,
        match.index + match[0].length,
        `${name} : ${domain} \\to ${wrapMathbb(codomain)}`,
        "inline",
        0.92,
        "Typed arrow expression"
      );
      if (candidate) {
        candidates.push(candidate);
      }
    }

    const tendsPattern = /\b([A-Za-z](?:\([A-Za-z]\))?)\s+tends\s+to\s+([A-Za-z0-9_]+)\b/gi;
    for (const match of text.matchAll(tendsPattern)) {
      if (match.index === undefined) {
        continue;
      }
      const [, lhs, rhs] = match;
      const candidate = createCandidate(
        text,
        match.index,
        match.index + match[0].length,
        `${normalizeMathExpression(lhs)} \\to ${normalizeMathExpression(rhs)}`,
        "inline",
        0.84,
        "Limit language"
      );
      if (candidate) {
        candidates.push(candidate);
      }
    }

    const binaryPattern =
      /\b([A-Za-z0-9_()]+)\s*(<=|>=|!=|->|in|subset|union|intersection)\s*([A-Za-z0-9_()]+)\b/gi;
    for (const match of text.matchAll(binaryPattern)) {
      if (match.index === undefined) {
        continue;
      }
      const [, lhs, operator, rhs] = match;
      const candidate = createCandidate(
        text,
        match.index,
        match.index + match[0].length,
        `${normalizeMathExpression(lhs)} ${translateOperator(operator)} ${normalizeMathExpression(rhs)}`,
        "inline",
        operator === "->" ? 0.72 : 0.64,
        "Symbolic operator"
      );
      if (candidate) {
        candidates.push(candidate);
      }
    }

    const indexedPattern = /\b([A-Za-z]+_[A-Za-z0-9]+(?:\^[A-Za-z0-9]+)?)\b/g;
    for (const match of text.matchAll(indexedPattern)) {
      if (match.index === undefined) {
        continue;
      }
      const candidate = createCandidate(
        text,
        match.index,
        match.index + match[0].length,
        normalizeMathExpression(match[0]),
        "inline",
        0.58,
        "Indexed identifier"
      );
      if (candidate) {
        candidates.push(candidate);
      }
    }

    return resolveCandidates(text, candidates);
  }
}
