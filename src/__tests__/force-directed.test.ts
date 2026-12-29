// © 2020 Google LLC.  All rights reserved.
//
// This software is subject to the Google Cloud Terms of Service, as
// modified by the "General Software Terms" of the Google Cloud Service Specific Terms, available at: https://cloud.google.com/terms/service-terms.

const mockAdd = jest.fn();
(global as any).looker = {
  plugins: {
    visualizations: {
      add: mockAdd,
    },
  },
};

require("../force-directed");

function buildQueryResponse(
  withMeasure = true,
  valueFormat?: string,
  useTableCalcOnly = false
) {
  const dims = [
    { name: "src_node", label: "Source Node", label_short: "Source" },
    { name: "src_group", label: "Source Group", label_short: "Src Group" },
    { name: "dst_node", label: "Target Node", label_short: "Target" },
    { name: "dst_group", label: "Target Group", label_short: "Dst Group" },
  ];
  const measures = withMeasure
    ? [
        {
          name: "edge_count",
          label: "Edge Count",
          label_short: "Count",
          value_format: valueFormat,
        },
      ]
    : [];
  return {
    data: [],
    pivots: [],
    fields: {
      pivots: [],
      dimensions: dims,
      dimension_like: dims,
      measures: useTableCalcOnly ? [] : measures,
      measure_like: measures,
    },
  };
}

function buildRows() {
  return [
    {
      src_node: { value: "LAX" },
      src_group: { value: "West" },
      dst_node: { value: "JFK" },
      dst_group: { value: "East" },
      edge_count: { value: 16 },
    },
    {
      src_node: { value: "SFO" },
      src_group: { value: "West" },
      dst_node: { value: "ORD" },
      dst_group: { value: "Midwest" },
      edge_count: { value: 64 },
    },
  ];
}

function baseConfig(overrides: Record<string, any> = {}) {
  return {
    Node_1: "src_node",
    Group_1: "src_group",
    Node_2: "dst_node",
    Group_2: "dst_group",
    ...overrides,
  };
}

describe("Force Directed Graph visualization", () => {
  let vis: any;
  let element: HTMLDivElement;
  let done: jest.Mock;

  beforeEach(() => {
    jest.useFakeTimers();
    expect(mockAdd).toHaveBeenCalledTimes(1);
    vis = Object.assign({}, mockAdd.mock.calls[0][0]);
    vis.addError = jest.fn();
    vis.clearErrors = jest.fn();
    vis.trigger = jest.fn();

    document.body.innerHTML = '<div id="vis"></div>';
    element = document.getElementById("vis") as HTMLDivElement;
    Object.defineProperty(element, "clientWidth", {
      value: 600,
      configurable: true,
    });
    Object.defineProperty(element, "clientHeight", {
      value: 400,
      configurable: true,
    });

    done = jest.fn();
    vis.create(element, {});
  });

  afterEach(() => {
    jest.clearAllTimers();
    jest.useRealTimers();
    document.body.innerHTML = "";
  });

  it("registers id, label, and expected Graph/Labels options", () => {
    expect(vis.id).toBe("force-directed");
    expect(vis.label).toBe("Force Directed Graph");
    expect(vis.options.color_range).toBeDefined();
    expect(vis.options.circle_radius.default).toBe(5);
    expect(vis.options.link_color.default).toBe("#000000");
    expect(vis.options.linkDistance.default).toBe(30);
    expect(vis.options.edge_weight.default).toBe("sqrt");
    expect(vis.options.labels.default).toBe("all");
    expect(vis.options.highlight_selection.default).toBe(true);
    expect(vis.options.tooltip.default).toBe(true);
  });

  it("renders nodes, links, dynamic dimension options, and calls done() with 4 dims + 1 measure", () => {
    vis.updateAsync(
      buildRows(),
      element,
      baseConfig({
        circle_radius: 10,
        link_color: "#123456",
        color_range: ["#E91E63, #00BCD4, #4CAF50"],
      }),
      buildQueryResponse(true),
      undefined,
      done
    );

    expect(done).toHaveBeenCalledTimes(1);
    expect(vis.addError).not.toHaveBeenCalled();
    expect(vis.trigger).toHaveBeenCalledWith(
      "registerOptions",
      expect.objectContaining({
        Node_1: expect.objectContaining({ default: "src_node" }),
        Group_1: expect.objectContaining({ default: "src_group" }),
        Node_2: expect.objectContaining({ default: "dst_node" }),
        Group_2: expect.objectContaining({ default: "dst_group" }),
      })
    );

    const circles = element.querySelectorAll("circle");
    const lines = element.querySelectorAll("line");
    expect(circles).toHaveLength(4);
    expect(lines).toHaveLength(2);
    expect(circles[0].getAttribute("r")).toBe("10");
    expect(lines[0].parentElement?.getAttribute("stroke")).toBe("#123456");

    const fills = new Set(Array.from(circles).map((c) => c.getAttribute("fill")));
    expect(fills.has("#E91E63")).toBe(true);
    expect(fills.has("#00BCD4")).toBe(true);
    expect(fills.has("#4CAF50")).toBe(true);
  });

  it("renders cleanly with 0 measures using stroke-width 1 and falls back to default palette when color_range is empty", () => {
    vis.updateAsync(
      buildRows(),
      element,
      baseConfig({ color_range: [""] }),
      buildQueryResponse(false),
      undefined,
      done
    );

    expect(done).toHaveBeenCalledTimes(1);
    const lines = element.querySelectorAll("line");
    expect(lines).toHaveLength(2);
    expect(lines[0].getAttribute("stroke-width")).toBe("1");
    expect(element.querySelectorAll("circle")[0].getAttribute("fill")).toBe(
      "#1f77b4"
    );
  });

  it("applies edge_weight functions (sqrt, cbrt, log2, log10) accurately", () => {
    const cases: Array<[string, number]> = [
      ["sqrt", Math.sqrt(16)],
      ["cbrt", Math.cbrt(16)],
      ["log2", Math.log2(16)],
      ["log10", Math.log10(16)],
    ];

    cases.forEach(([fnName, expected]) => {
      vis.updateAsync(
        buildRows(),
        element,
        baseConfig({ edge_weight: fnName }),
        buildQueryResponse(true),
        undefined,
        done
      );
      const firstWidth = Number(
        element.querySelector("line")?.getAttribute("stroke-width")
      );
      expect(firstWidth).toBeCloseTo(expected, 6);
    });
  });

  it("skips partial null rows and reports 'No nodes to plot.' when all rows are null or empty", () => {
    const partialNullRows = [
      {
        src_node: { value: null },
        src_group: { value: "West" },
        dst_node: { value: "JFK" },
        dst_group: { value: "East" },
        edge_count: { value: 5 },
      },
      buildRows()[0],
    ];

    vis.updateAsync(
      partialNullRows,
      element,
      baseConfig(),
      buildQueryResponse(true),
      undefined,
      done
    );
    expect(vis.addError).not.toHaveBeenCalled();
    expect(element.querySelectorAll("circle")).toHaveLength(2);

    vis.updateAsync(
      [],
      element,
      baseConfig(),
      buildQueryResponse(true),
      undefined,
      done
    );
    expect(vis.addError).toHaveBeenCalledWith({
      title: "No nodes to plot.",
      message: "Check for null values in either the start or end nodes.",
    });
    expect(done).toHaveBeenCalledTimes(2);
  });

  it("validates dimension, measure, and pivot constraints via handleErrors and renders table-calculation measures", () => {
    const badDims = buildQueryResponse(true);
    badDims.fields.dimensions = badDims.fields.dimensions.slice(0, 3);
    vis.updateAsync(buildRows(), element, baseConfig(), badDims, undefined, done);
    expect(vis.addError).toHaveBeenCalledWith(
      expect.objectContaining({ title: "Not Enough Dimensions" })
    );
    expect(element.querySelectorAll("circle")).toHaveLength(0);

    const tooManyMeasures = buildQueryResponse(true);
    tooManyMeasures.fields.measure_like.push({
      name: "edge_weight_2",
      label: "Extra Measure",
      label_short: "Extra",
      value_format: undefined,
    });
    vis.updateAsync(
      buildRows(),
      element,
      baseConfig(),
      tooManyMeasures,
      undefined,
      done
    );
    expect(vis.addError).toHaveBeenCalledWith(
      expect.objectContaining({ title: "Too Many Measures" })
    );
    expect(element.querySelectorAll("circle")).toHaveLength(0);

    const withPivot = buildQueryResponse(true);
    withPivot.fields.pivots = [{ name: "pivot_col" }];
    vis.updateAsync(
      buildRows(),
      element,
      baseConfig(),
      withPivot,
      undefined,
      done
    );
    expect(vis.addError).toHaveBeenCalledWith(
      expect.objectContaining({ title: "Too Many Pivots" })
    );
    expect(element.querySelectorAll("circle")).toHaveLength(0);

    // Table-calculation measure shape: measures: [], measure_like: [1] renders cleanly
    vis.addError.mockClear();
    vis.updateAsync(
      buildRows(),
      element,
      baseConfig(),
      buildQueryResponse(true, undefined, true),
      undefined,
      done
    );
    expect(vis.addError).not.toHaveBeenCalled();
    expect(done).toHaveBeenCalledTimes(1);
    expect(element.querySelectorAll("circle")).toHaveLength(4);
  });

  it("supports all label modes (none, all, source_group, target_group, on_hover) and labelTypes filter", () => {
    // none
    vis.updateAsync(
      buildRows(),
      element,
      baseConfig({ labels: "none" }),
      buildQueryResponse(true),
      undefined,
      done
    );
    expect(element.querySelectorAll("text")).toHaveLength(0);

    // source_group
    vis.updateAsync(
      buildRows(),
      element,
      baseConfig({
        labels: "source_group",
        font_color: "#ff0000",
        font_weight: "bold",
        font_size: "14px",
      }),
      buildQueryResponse(true),
      undefined,
      done
    );
    const srcTexts = Array.from(element.querySelectorAll("text"))
      .map((t) => t.textContent)
      .filter(Boolean);
    expect(srcTexts).toEqual(["LAX", "SFO"]);
    const firstText = element.querySelector("text") as SVGTextElement;
    expect(firstText.style.fontWeight).toBe("bold");

    // target_group
    vis.updateAsync(
      buildRows(),
      element,
      baseConfig({ labels: "target_group" }),
      buildQueryResponse(true),
      undefined,
      done
    );
    const dstTexts = Array.from(element.querySelectorAll("text"))
      .map((t) => t.textContent)
      .filter(Boolean);
    expect(dstTexts).toEqual(["JFK", "ORD"]);

    // on_hover hides labels initially
    vis.updateAsync(
      buildRows(),
      element,
      baseConfig({ labels: "on_hover" }),
      buildQueryResponse(true),
      undefined,
      done
    );
    Array.from(element.querySelectorAll("text")).forEach((t) => {
      expect(t.getAttribute("opacity")).toBe("0");
    });

    // labelTypes filters to specific groups
    vis.updateAsync(
      buildRows(),
      element,
      baseConfig({ labels: "all", labelTypes: "East, Midwest" }),
      buildQueryResponse(true),
      undefined,
      done
    );
    const filteredTexts = Array.from(element.querySelectorAll("text"))
      .map((t) => t.textContent)
      .filter(Boolean);
    expect(filteredTexts).toEqual(["JFK", "ORD"]);
  });

  it("handles node and link hover tooltips and neighbor highlighting", () => {
    vis.updateAsync(
      buildRows(),
      element,
      baseConfig({
        tooltip: true,
        tooltipFont: "13",
        tooltipValFormat: "$#,##0",
        highlight_selection: true,
      }),
      buildQueryResponse(true),
      undefined,
      done
    );

    const circles = element.querySelectorAll("circle");
    const lines = element.querySelectorAll("line");
    const firstCircle = circles[0] as SVGCircleElement;
    const firstLine = lines[0] as SVGLineElement;

    // Hover LAX (connected to JFK via lines[0]; SFO/ORD and lines[1] are unrelated)
    firstCircle.dispatchEvent(new MouseEvent("mouseover", { bubbles: true }));
    expect(firstCircle.getAttribute("stroke")).toBe("#FFA500");
    const tip = document.getElementById("tooltip") as HTMLElement;
    expect(tip.style.opacity).toBe("1");
    expect(tip.textContent).toContain("LAX");
    expect(circles[0].getAttribute("opacity")).toBe("1");
    expect(circles[1].getAttribute("opacity")).toBe("1");
    expect(circles[2].getAttribute("opacity")).toBe("0.2");
    expect(circles[3].getAttribute("opacity")).toBe("0.2");
    expect(lines[0].getAttribute("opacity")).toBe("1");
    expect(lines[1].getAttribute("opacity")).toBe("0.1");

    firstCircle.dispatchEvent(new MouseEvent("mouseleave", { bubbles: true }));
    expect(firstCircle.getAttribute("stroke")).toBe("#fff");
    expect(tip.style.opacity).toBe("0");
    expect(circles[2].getAttribute("opacity")).toBe("1");
    expect(lines[1].getAttribute("opacity")).toBe("1");

    firstLine.dispatchEvent(new MouseEvent("mouseover", { bubbles: true }));
    expect(firstLine.getAttribute("stroke")).toBe("#FFA500");
    expect(tip.style.opacity).toBe("1");
    expect(tip.textContent).toContain("Source: LAX");
    expect(tip.textContent).toContain("Target: JFK");
    expect(tip.textContent).toContain("$16");

    firstLine.dispatchEvent(new MouseEvent("mouseleave", { bubbles: true }));
    expect(firstLine.getAttribute("stroke")).toBe("#000000");
    expect(tip.style.opacity).toBe("0");
  });

  it("does not create #tooltip or throw on hover when tooltip is disabled", () => {
    vis.updateAsync(
      buildRows(),
      element,
      baseConfig({ tooltip: false }),
      buildQueryResponse(true),
      undefined,
      done
    );

    expect(document.getElementById("tooltip")).toBeNull();
    const circle = element.querySelector("circle") as SVGCircleElement;
    const line = element.querySelector("line") as SVGLineElement;

    expect(() => {
      circle.dispatchEvent(new MouseEvent("mouseover", { bubbles: true }));
      circle.dispatchEvent(new MouseEvent("mousemove", { bubbles: true }));
      circle.dispatchEvent(new MouseEvent("mouseleave", { bubbles: true }));
      line.dispatchEvent(new MouseEvent("mouseover", { bubbles: true }));
      line.dispatchEvent(new MouseEvent("mousemove", { bubbles: true }));
      line.dispatchEvent(new MouseEvent("mouseleave", { bubbles: true }));
    }).not.toThrow();
    expect(document.getElementById("tooltip")).toBeNull();
  });
});
