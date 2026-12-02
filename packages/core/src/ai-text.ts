/**
 * Text cleaning for anything a model or a bank statement produced. Pure; no deps.
 */

// Control characters (\p{Cc}) and bidi overrides/isolates (U+202A–U+202E, U+2066–U+2069).
const CONTROL_OR_BIDI = /[\p{Cc}‪-‮⁦-⁩]/gu;

/** Cuts to `max` code points (never splits a surrogate pair). */
export function cutText(s: string, max: number): string {
  const chars = Array.from(s);
  return chars.length > max ? chars.slice(0, max).join("").trimEnd() : s;
}

/** Length in code points. */
export function textLength(s: string): number {
  return Array.from(s).length;
}

/**
 * Strips control characters and bidi overrides, collapses whitespace, trims and cuts to
 * `max`. Line breaks and tabs become spaces. Non-strings give "".
 */
export function cleanText(value: unknown, max: number): string {
  if (typeof value !== "string") return "";
  const s = value
    .replace(/[\t\n\r\f\v]/g, " ")
    .replace(CONTROL_OR_BIDI, "")
    .replace(/\s+/g, " ")
    .trim();
  return cutText(s, max);
}

/** cleanText, but URLs and markdown marks (*, #, backticks) are removed first. */
export function cleanProse(value: unknown, max: number): string {
  if (typeof value !== "string") return "";
  const s = value
    .replace(/https?:\/\/\S+/gi, "")
    .replace(/www\.\S+/gi, "")
    .replace(/[*#`]/g, "");
  return cleanText(s, max);
}
