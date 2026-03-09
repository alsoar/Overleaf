export const PREAMBLE_STORAGE_KEY = "better-overleaf:mvp-preamble";

function normalizeLineEndings(input: string) {
  return input.replace(/\r\n?/g, "\n");
}

function skipWhitespace(input: string, index: number) {
  let cursor = index;
  while (cursor < input.length && /\s/.test(input[cursor])) {
    cursor += 1;
  }
  return cursor;
}

function readGrouped(input: string, index: number) {
  if (input[index] !== "{") {
    return null;
  }

  let depth = 0;
  for (let cursor = index; cursor < input.length; cursor += 1) {
    const char = input[cursor];
    if (char === "{" && input[cursor - 1] !== "\\") {
      depth += 1;
    } else if (char === "}" && input[cursor - 1] !== "\\") {
      depth -= 1;
      if (depth === 0) {
        return {
          value: input.slice(index + 1, cursor),
          nextIndex: cursor + 1
        };
      }
    }
  }

  return null;
}

function readOptionalBracket(input: string, index: number) {
  const start = skipWhitespace(input, index);
  if (input[start] !== "[") {
    return null;
  }

  const end = input.indexOf("]", start + 1);
  if (end === -1) {
    return null;
  }

  return {
    value: input.slice(start + 1, end),
    nextIndex: end + 1
  };
}

function readCommandToken(input: string, index: number) {
  if (input[index] !== "\\") {
    return null;
  }

  let cursor = index + 1;
  while (cursor < input.length && /[A-Za-z@]/.test(input[cursor])) {
    cursor += 1;
  }

  if (cursor === index + 1 && cursor < input.length) {
    cursor += 1;
  }

  return {
    value: input.slice(index, cursor),
    nextIndex: cursor
  };
}

function stripComments(input: string) {
  return normalizeLineEndings(input)
    .split("\n")
    .map((line) => line.replace(/(^|[^\\])%.*/, "$1"))
    .join("\n");
}

function extractCommandName(input: string, index: number) {
  const grouped = readGrouped(input, skipWhitespace(input, index));
  if (grouped && grouped.value.trim().startsWith("\\")) {
    return {
      name: grouped.value.trim(),
      nextIndex: grouped.nextIndex
    };
  }

  const token = readCommandToken(input, skipWhitespace(input, index));
  if (!token) {
    return null;
  }

  return {
    name: token.value,
    nextIndex: token.nextIndex
  };
}

function parseCommandDefinition(
  input: string,
  index: number,
  macroCommand: "\\newcommand" | "\\renewcommand" | "\\providecommand"
) {
  let cursor = index + macroCommand.length;
  if (input[cursor] === "*") {
    cursor += 1;
  }

  const command = extractCommandName(input, cursor);
  if (!command) {
    return null;
  }
  cursor = command.nextIndex;

  const argCount = readOptionalBracket(input, cursor);
  if (argCount) {
    cursor = argCount.nextIndex;
  }

  const optionalDefault = readOptionalBracket(input, cursor);
  if (optionalDefault && argCount) {
    cursor = optionalDefault.nextIndex;
  }

  const replacement = readGrouped(input, skipWhitespace(input, cursor));
  if (!replacement) {
    return null;
  }

  return {
    name: command.name,
    body: replacement.value.trim(),
    nextIndex: replacement.nextIndex
  };
}

function parseDefDefinition(input: string, index: number) {
  let cursor = skipWhitespace(input, index + 4);
  const command = readCommandToken(input, cursor);
  if (!command) {
    return null;
  }

  cursor = command.nextIndex;
  while (cursor < input.length && /\s|#|\d/.test(input[cursor])) {
    cursor += 1;
  }

  const replacement = readGrouped(input, skipWhitespace(input, cursor));
  if (!replacement) {
    return null;
  }

  return {
    name: command.value,
    body: replacement.value.trim(),
    nextIndex: replacement.nextIndex
  };
}

function parseDeclareMathOperator(input: string, index: number) {
  const starred = input.startsWith("\\DeclareMathOperator*", index);
  let cursor = index + (starred ? "\\DeclareMathOperator*".length : "\\DeclareMathOperator".length);
  const command = readGrouped(input, skipWhitespace(input, cursor));
  if (!command || !command.value.trim().startsWith("\\")) {
    return null;
  }

  cursor = command.nextIndex;
  const label = readGrouped(input, skipWhitespace(input, cursor));
  if (!label) {
    return null;
  }

  return {
    name: command.value.trim(),
    body: `\\operatorname{${label.value.trim()}}`,
    nextIndex: label.nextIndex
  };
}

export function normalizePreamble(input: string) {
  return normalizeLineEndings(input).trim();
}

export function buildLatexPreamble(userPreamble: string) {
  const normalized = normalizePreamble(userPreamble);
  const lines: string[] = [];

  if (!/\\usepackage(?:\[[^\]]*\])?\{[^}]*\bamsmath\b/.test(normalized)) {
    lines.push("\\usepackage{amsmath}");
  }
  if (!/\\usepackage(?:\[[^\]]*\])?\{[^}]*\bamssymb\b/.test(normalized)) {
    lines.push("\\usepackage{amssymb}");
  }
  if (normalized.length > 0) {
    lines.push(normalized);
  }

  return lines.join("\n");
}

export function splitLatexDocument(input: string) {
  const normalized = normalizeLineEndings(input).trim();
  const beginIndex = normalized.indexOf("\\begin{document}");
  if (beginIndex === -1) {
    return {
      preamble: "",
      body: normalized
    };
  }

  const endIndex = normalized.indexOf("\\end{document}", beginIndex + "\\begin{document}".length);
  const rawPreamble = normalized.slice(0, beginIndex).trim();
  const preamble = rawPreamble
    .split("\n")
    .map((line) => line.trimEnd())
    .filter((line) => line.length > 0 && !/^\\documentclass(?:\[[^\]]*\])?\{[^}]+\}$/.test(line.trim()))
    .join("\n")
    .trim();
  const bodyStart = beginIndex + "\\begin{document}".length;
  const body = (endIndex === -1 ? normalized.slice(bodyStart) : normalized.slice(bodyStart, endIndex)).trim();

  return {
    preamble,
    body
  };
}

export function extractKatexMacros(preamble: string) {
  const input = stripComments(preamble);
  const macros: Record<string, string> = {};
  let cursor = 0;

  while (cursor < input.length) {
    if (input.startsWith("\\newcommand", cursor)) {
      const parsed = parseCommandDefinition(input, cursor, "\\newcommand");
      if (parsed) {
        macros[parsed.name] = parsed.body;
        cursor = parsed.nextIndex;
        continue;
      }
    }

    if (input.startsWith("\\renewcommand", cursor)) {
      const parsed = parseCommandDefinition(input, cursor, "\\renewcommand");
      if (parsed) {
        macros[parsed.name] = parsed.body;
        cursor = parsed.nextIndex;
        continue;
      }
    }

    if (input.startsWith("\\providecommand", cursor)) {
      const parsed = parseCommandDefinition(input, cursor, "\\providecommand");
      if (parsed) {
        macros[parsed.name] = parsed.body;
        cursor = parsed.nextIndex;
        continue;
      }
    }

    if (input.startsWith("\\def", cursor)) {
      const parsed = parseDefDefinition(input, cursor);
      if (parsed) {
        macros[parsed.name] = parsed.body;
        cursor = parsed.nextIndex;
        continue;
      }
    }

    if (input.startsWith("\\DeclareMathOperator", cursor)) {
      const parsed = parseDeclareMathOperator(input, cursor);
      if (parsed) {
        macros[parsed.name] = parsed.body;
        cursor = parsed.nextIndex;
        continue;
      }
    }

    cursor += 1;
  }

  return macros;
}
