import { describe, expect, it } from "vitest";
import { extractJsonObject } from "./ai-json";

describe("extractJsonObject", () => {
  it("parses plain JSON", () => {
    expect(extractJsonObject('{"a":1,"b":[2]}')).toEqual({ a: 1, b: [2] });
  });

  it("parses a ```json fenced block", () => {
    expect(extractJsonObject('Here you go:\n```json\n{"tips":["x"]}\n```\nThanks')).toEqual({ tips: ["x"] });
  });

  it("finds a trailing object after prose, skipping braces inside strings", () => {
    expect(extractJsonObject('Sure! The result is {"text":"a } b","n":2} as asked.')).toEqual({ text: "a } b", n: 2 });
  });

  it("returns null when there is no object", () => {
    expect(extractJsonObject("not json")).toBeNull();
    expect(extractJsonObject("[1,2,3]")).toBeNull();
    expect(extractJsonObject("{ broken")).toBeNull();
  });
});
