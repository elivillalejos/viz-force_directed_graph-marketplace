// © 2020 Google LLC.  All rights reserved.
//
// This software is subject to the Google Cloud Terms of Service, as
// modified by the "General Software Terms" of the Google Cloud Service Specific Terms, available at: https://cloud.google.com/terms/service-terms.

import { formatType, handleErrors, parseColorRange } from "../utils";
import { VisQueryResponse, VisualizationDefinition } from "../types";

function makeVisStub() {
  return {
    options: {},
    create: jest.fn(),
    addError: jest.fn(),
    clearErrors: jest.fn(),
  } as unknown as VisualizationDefinition & {
    addError: jest.Mock;
    clearErrors: jest.Mock;
  };
}

function makeQueryResponse(
  dimCount: number,
  measCount: number,
  pivotCount = 0
): VisQueryResponse {
  return {
    data: [],
    pivots: [],
    fields: {
      pivots: Array.from({ length: pivotCount }, (_, i) => ({ name: `p${i}` })),
      dimensions: Array.from({ length: dimCount }, (_, i) => ({ name: `d${i}` })),
      dimension_like: Array.from({ length: dimCount }, (_, i) => ({
        name: `d${i}`,
      })),
      measures: [],
      measure_like: Array.from({ length: measCount }, (_, i) => ({
        name: `m${i}`,
      })),
    },
  };
}

describe("formatType", () => {
  it("returns undefined for empty format strings", () => {
    expect(formatType("")).toBeUndefined();
  });

  it("formats currency, comma grouping, decimals, and percentages", () => {
    expect(formatType("$#,##0.00")!(1234.5)).toBe("$1,234.50");
    expect(formatType("#,##0")!(9000)).toBe("9,000");
    expect(formatType("0.00")!(12.345)).toBe("12.35");
    expect(formatType("0.0%")!(0.425)).toBe("42.50%");
  });
});

describe("handleErrors", () => {
  const limits = {
    min_pivots: 0,
    max_pivots: 0,
    min_dimensions: 4,
    max_dimensions: 4,
    min_measures: 0,
    max_measures: 1,
  };

  it("accepts 4 dimensions, 0 or 1 measure_like (including table calculations), and 0 pivots", () => {
    const vis0 = makeVisStub();
    expect(handleErrors(vis0, makeQueryResponse(4, 0, 0), limits)).toBe(true);
    expect(vis0.addError).not.toHaveBeenCalled();
    expect(vis0.clearErrors).toHaveBeenCalledWith("pivot-req");
    expect(vis0.clearErrors).toHaveBeenCalledWith("dim-req");
    expect(vis0.clearErrors).toHaveBeenCalledWith("mes-req");

    const vis1 = makeVisStub();
    expect(handleErrors(vis1, makeQueryResponse(4, 1, 0), limits)).toBe(true);
    expect(vis1.addError).not.toHaveBeenCalled();
  });

  it("rejects pivots when max_pivots is 0", () => {
    const vis = makeVisStub();
    expect(handleErrors(vis, makeQueryResponse(4, 1, 1), limits)).toBe(false);
    expect(vis.addError).toHaveBeenCalledWith(
      expect.objectContaining({
        group: "pivot-req",
        title: "Too Many Pivots",
      })
    );
  });

  it("rejects fewer or more than 4 dimensions", () => {
    const visLow = makeVisStub();
    expect(handleErrors(visLow, makeQueryResponse(3, 1, 0), limits)).toBe(false);
    expect(visLow.addError).toHaveBeenCalledWith({
      group: "dim-req",
      title: "Not Enough Dimensions",
      message: "This visualization requires exactly 4 dimensions.",
    });

    const visHigh = makeVisStub();
    expect(handleErrors(visHigh, makeQueryResponse(5, 1, 0), limits)).toBe(
      false
    );
    expect(visHigh.addError).toHaveBeenCalledWith({
      group: "dim-req",
      title: "Too Many Dimensions",
      message: "This visualization requires exactly 4 dimensions.",
    });
  });

  it("rejects more than 1 measure", () => {
    const vis = makeVisStub();
    expect(handleErrors(vis, makeQueryResponse(4, 2, 0), limits)).toBe(false);
    expect(vis.addError).toHaveBeenCalledWith(
      expect.objectContaining({
        group: "mes-req",
        title: "Too Many Measures",
      })
    );
  });

  it("returns false cleanly when addError/clearErrors are missing", () => {
    const vis = { options: {}, create: jest.fn() } as VisualizationDefinition;
    expect(handleErrors(vis, makeQueryResponse(4, 1, 0), limits)).toBe(false);
  });
});

describe("parseColorRange", () => {
  it("handles null, undefined, empty strings, and non-string values", () => {
    expect(parseColorRange(null)).toEqual([]);
    expect(parseColorRange(undefined)).toEqual([]);
    expect(parseColorRange("")).toEqual([]);
    expect(parseColorRange("   ,  ")).toEqual([]);
    expect(parseColorRange(123)).toEqual([]);
    expect(parseColorRange([null, 42, "  "])).toEqual([]);
  });

  it("splits comma-separated hex strings and strips surrounding quotes", () => {
    expect(parseColorRange("#E91E63, '#00BCD4', \"#4CAF50\"")).toEqual([
      "#E91E63",
      "#00BCD4",
      "#4CAF50",
    ]);
    expect(parseColorRange(["#111111, #222222", "#333333"])).toEqual([
      "#111111",
      "#222222",
      "#333333",
    ]);
  });

  it("preserves internal commas inside CSS functional notations", () => {
    expect(
      parseColorRange(
        "rgb(233, 30, 99), rgba(0, 188, 212, 0.8), hsl(120, 100%, 40%)"
      )
    ).toEqual([
      "rgb(233, 30, 99)",
      "rgba(0, 188, 212, 0.8)",
      "hsl(120, 100%, 40%)",
    ]);
  });

  it("handles nested functional notations, unbalanced parentheses, and quoted empty tokens", () => {
    expect(
      parseColorRange("color-mix(in srgb, rgb(255, 0, 0), blue), #123456")
    ).toEqual(["color-mix(in srgb, rgb(255, 0, 0), blue)", "#123456"]);
    expect(parseColorRange(") , #ffffff")).toEqual([")", "#ffffff"]);
    expect(parseColorRange("rgb(1, 2")).toEqual(["rgb(1, 2"]);
    expect(parseColorRange('"", \'\', "  ", #abcdef')).toEqual(["#abcdef"]);
  });
});
