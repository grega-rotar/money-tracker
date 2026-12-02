import { contrast, luminance } from "./contrast";

describe("contrast", () => {
  it("matches the WCAG 2.x ratios from the PRD", () => {
    expect(contrast("#111418", "#FFFDF7")).toBeCloseTo(18.16, 2);
    expect(contrast("#FFFFFF", "#5B3DF5")).toBeCloseTo(6.12, 2);
  });

  it("is symmetric and spans 1 to 21", () => {
    expect(contrast("#000000", "#FFFFFF")).toBeCloseTo(21, 5);
    expect(contrast("#FFFFFF", "#000000")).toBeCloseTo(21, 5);
    expect(contrast("#5B3DF5", "#5B3DF5")).toBe(1);
  });

  it("accepts short hex and rejects non-hex values", () => {
    expect(luminance("#FFF")).toBeCloseTo(1, 5);
    expect(() => luminance("rgba(0,0,0,.5)")).toThrow("Not a hex colour");
  });
});
