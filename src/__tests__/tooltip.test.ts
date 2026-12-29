// © 2020 Google LLC.  All rights reserved.
//
// This software is subject to the Google Cloud Terms of Service, as
// modified by the "General Software Terms" of the Google Cloud Service Specific Terms, available at: https://cloud.google.com/terms/service-terms.

import * as d3 from "d3";
import {
  clearHighlight,
  hideTooltip,
  highlightNeighbors,
  initTooltip,
  linkTooltip,
  nodeTooltip,
  updatePosition,
} from "../tooltip";

describe("tooltip helpers", () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="vis"></div>';
  });

  it("initTooltip creates #tooltip inside #vis and replaces duplicates", () => {
    initTooltip("12");
    initTooltip("14");
    const tooltips = document.querySelectorAll("#tooltip");
    expect(tooltips).toHaveLength(1);
    const tip = tooltips[0] as HTMLElement;
    expect(tip.style.opacity).toBe("0");
    expect(tip.style.fontSize).toBe("14px");
  });

  it("nodeTooltip renders node and distinct group rows as plain text nodes", () => {
    initTooltip("11");
    const event = { pageX: 100, pageY: 80 } as MouseEvent;
    nodeTooltip(
      {
        id: '<b>Alpha & "1"</b>',
        group: "Region A",
        nodeField: "Source",
        groupField: "Group",
      },
      event,
      false
    );

    const tip = document.getElementById("tooltip") as HTMLElement;
    expect(tip.style.opacity).toBe("1");
    expect(tip.style.left).toBe("85px");
    expect(tip.textContent).toBe('Source: <b>Alpha & "1"</b>Group: Region A');
    expect(
      Array.from(tip.querySelectorAll("*")).map((el) => el.tagName)
    ).toEqual(["B", "BR", "B"]);
    expect(tip.querySelectorAll("b")[0].textContent).toBe('<b>Alpha & "1"</b>');
  });

  it("nodeTooltip omits duplicate group row when id === group and ignores dragging", () => {
    initTooltip("11");
    const event = { pageX: 50, pageY: 50 } as MouseEvent;
    nodeTooltip(
      { id: "West", group: "West", nodeField: "Node", groupField: "Group" },
      event,
      false
    );
    const tip = document.getElementById("tooltip") as HTMLElement;
    expect(tip.querySelectorAll("b")).toHaveLength(1);
    expect(tip.textContent).toBe("Node: West");

    hideTooltip();
    expect(tip.style.opacity).toBe("0");

    nodeTooltip(
      { id: "East", group: "GroupE", nodeField: "Node", groupField: "Group" },
      event,
      true
    );
    expect(tip.style.opacity).toBe("0");
  });

  it("linkTooltip formats source, target, and measure via SSF, and omits target for self-loops", () => {
    initTooltip("11");
    const event = { pageX: 120, pageY: 90 } as MouseEvent;
    linkTooltip(
      { source: { id: "LAX" }, target: { id: "JFK" }, value: 1250 },
      event,
      false,
      { label_short: "Flights", label: "Flight Count", name: "flights.count" },
      "$#,##0"
    );

    const tip = document.getElementById("tooltip") as HTMLElement;
    expect(tip.style.opacity).toBe("1");
    expect(tip.textContent).toContain("Source: LAX");
    expect(tip.textContent).toContain("Target: JFK");
    expect(tip.textContent).toContain("Flights: $1,250");

    // Self-loop with no measure
    linkTooltip(
      { source: { id: "SFO" }, target: { id: "SFO" }, value: 1 },
      event,
      false,
      null,
      "#,###"
    );
    expect(tip.textContent).toBe("Source: SFO");

    // Dragging suppresses linkTooltip updates
    hideTooltip();
    linkTooltip(
      { source: { id: "LAX" }, target: { id: "JFK" }, value: 50 },
      event,
      true,
      { label: "Total Count", name: "flights.count" },
      "#,###"
    );
    expect(tip.style.opacity).toBe("0");
  });

  it("preserves numeric 0, handles null/undefined/whitespace labels, measure label fallbacks, and hideTooltip without #tooltip", () => {
    const event = { pageX: 60, pageY: 60 } as MouseEvent;
    // Before initTooltip (#tooltip absent): hideTooltip is a safe no-op
    expect(() => hideTooltip()).not.toThrow();

    initTooltip("11");
    nodeTooltip(
      { id: 0, group: null, nodeField: "   ", groupField: undefined },
      event,
      false
    );
    const tip = document.getElementById("tooltip") as HTMLElement;
    expect(tip.style.opacity).toBe("1");
    // Whitespace/nullish labels omit ": " while numeric 0 remains visible
    expect(tip.textContent).toBe("0");
    expect(tip.querySelectorAll("b")[0].textContent).toBe("0");
    expect(tip.querySelectorAll("b")[1].textContent).toBe("");

    // Measure label fallback: label_short missing -> label -> name
    linkTooltip(
      { source: { id: "A" }, target: { id: "B" }, value: 0 },
      event,
      false,
      { label: "Edge Weight", name: "edges.weight" },
      "#,##0"
    );
    expect(tip.textContent).toContain("Edge Weight: 0");

    linkTooltip(
      { source: { id: "A" }, target: { id: "B" }, value: 5 },
      event,
      false,
      { name: "edges.weight" },
      "#,##0"
    );
    expect(tip.textContent).toContain("edges.weight: 5");
  });

  it("updatePosition repositions tooltip only when not dragging", () => {
    initTooltip("11");
    updatePosition({}, { pageX: 200, pageY: 100 } as MouseEvent, false, "node");
    const tip = document.getElementById("tooltip") as HTMLElement;
    expect(tip.style.left).toBe("195px");
    expect(tip.style.top).toBe("85px");

    updatePosition({}, { pageX: 400, pageY: 300 } as MouseEvent, true, "node");
    expect(tip.style.left).toBe("195px");
  });

  it("highlightNeighbors dims unrelated nodes/links and clearHighlight restores opacity", () => {
    const svg = d3.select("#vis").append("svg");
    const nodesData = [{ id: "A" }, { id: "B" }, { id: "C" }];
    const linksData = [
      { source: { id: "A" }, target: { id: "B" } },
      { source: { id: "B" }, target: { id: "C" } },
    ];

    svg
      .selectAll("line")
      .data(linksData)
      .enter()
      .append("line")
      .attr("data-pair", (d) => `${d.source.id}-${d.target.id}`);
    svg
      .selectAll("circle")
      .data(nodesData)
      .enter()
      .append("circle")
      .attr("data-id", (d) => d.id);
    svg
      .selectAll("text")
      .data(nodesData)
      .enter()
      .append("text")
      .attr("data-id", (d) => d.id);

    highlightNeighbors(
      { id: "A" },
      {} as MouseEvent,
      false,
      false,
      true
    );

    const lines = document.querySelectorAll("line");
    expect(lines[0].getAttribute("opacity")).toBe("1");
    expect(lines[1].getAttribute("opacity")).toBe("0.1");

    const circles = document.querySelectorAll("circle");
    expect(circles[0].getAttribute("opacity")).toBe("1"); // A
    expect(circles[1].getAttribute("opacity")).toBe("1"); // B (neighbor)
    expect(circles[2].getAttribute("opacity")).toBe("0.2"); // C (unrelated)

    clearHighlight(true);
    expect(circles[2].getAttribute("opacity")).toBe("1");
    expect(document.querySelectorAll("text")[0].getAttribute("opacity")).toBe(
      "0"
    );

    clearHighlight(false);
    expect(document.querySelectorAll("text")[0].getAttribute("opacity")).toBe(
      "1"
    );
  });

  it("highlightNeighbors handles reverse edges, special-character IDs, onHoverLabels without focus, and dragging", () => {
    const specialId = 'Node "A" [1]';
    const svg = d3.select("#vis").append("svg");
    const nodesData = [{ id: specialId }, { id: "B" }, { id: "C" }];
    const linksData = [
      { source: { id: specialId }, target: { id: "B" } },
      { source: { id: "B" }, target: { id: "C" } },
    ];

    svg.selectAll("line").data(linksData).enter().append("line");
    svg.selectAll("circle").data(nodesData).enter().append("circle");
    svg.selectAll("text").data(nodesData).enter().append("text");

    // Hover target node "C" -> hits l.target.id === targetId branch
    highlightNeighbors({ id: "C" }, {} as MouseEvent, false, true, true);
    const lines = document.querySelectorAll("line");
    const circles = document.querySelectorAll("circle");
    const texts = document.querySelectorAll("text");
    expect(lines[0].getAttribute("opacity")).toBe("0.1");
    expect(lines[1].getAttribute("opacity")).toBe("1");
    expect(circles[0].getAttribute("opacity")).toBe("0.2"); // specialId unrelated
    expect(circles[1].getAttribute("opacity")).toBe("1"); // B neighbor
    expect(circles[2].getAttribute("opacity")).toBe("1"); // C target
    expect(texts[0].getAttribute("opacity")).toBe("0"); // onHoverLabels hides unrelated
    expect(texts[1].getAttribute("opacity")).toBe("1");
    expect(texts[2].getAttribute("opacity")).toBe("1");

    // Special-character ID works without selector escaping issues, and focus=false skips dimming
    clearHighlight(true);
    highlightNeighbors({ id: specialId }, {} as MouseEvent, false, true, false);
    expect(circles[2].getAttribute("opacity")).toBe("1"); // not dimmed when focus=false
    expect(texts[0].getAttribute("opacity")).toBe("1"); // specialId label revealed
    expect(texts[1].getAttribute("opacity")).toBe("1"); // B neighbor label revealed
    expect(texts[2].getAttribute("opacity")).toBe("0"); // C stays hidden

    // dragging=true is a no-op
    clearHighlight(false);
    highlightNeighbors({ id: "C" }, {} as MouseEvent, true, false, true);
    expect(circles[0].getAttribute("opacity")).toBe("1");
  });
});
