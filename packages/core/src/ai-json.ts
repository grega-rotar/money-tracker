/** True for a plain JSON object (not null, not an array). */
function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function tryParse(text: string): Record<string, unknown> | null {
  try {
    const v: unknown = JSON.parse(text);
    return isObject(v) ? v : null;
  } catch {
    return null;
  }
}

/** The end index (exclusive) of the balanced {...} starting at `start`, or -1. Strings are skipped. */
function balancedEnd(text: string, start: number): number {
  let depth = 0;
  let inString = false;
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      if (ch === "\\") i++;
      else if (ch === '"') inString = false;
    } else if (ch === '"') inString = true;
    else if (ch === "{") depth++;
    else if (ch === "}") {
      depth--;
      if (depth === 0) return i + 1;
    }
  }
  return -1;
}

/**
 * Finds the JSON object in model text: the whole string, a ```json fenced block, or the
 * first balanced {...} that parses. Null if there is none.
 */
export function extractJsonObject(text: string): unknown | null {
  if (typeof text !== "string") return null;
  const whole = tryParse(text.trim());
  if (whole) return whole;

  for (const m of text.matchAll(/```(?:json)?\s*\n?([\s\S]*?)```/gi)) {
    const fenced = tryParse(m[1]!.trim());
    if (fenced) return fenced;
  }

  for (let i = text.indexOf("{"); i !== -1; i = text.indexOf("{", i + 1)) {
    const end = balancedEnd(text, i);
    if (end === -1) continue;
    const obj = tryParse(text.slice(i, end));
    if (obj) return obj;
  }
  return null;
}
