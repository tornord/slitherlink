import {
  BACKGROUND_COLOR,
  CLUE_COLOR,
  createBoardFromMazeGenerator,
  CROSS_COLOR,
  DOT_COLOR,
  INSIDE_COLOR,
  LINE_COLOR,
  OUTSIDE_COLOR,
  SlitherlinkBoard,
  UNCONNECTED_DOT_COLOR,
} from "../common";
import {
  DOT_SIZE,
  LINE_CLICK_WIDTH,
  LINE_WIDTH,
  SlitherlinkBoardSvg,
  VIEWBOX_SIZE,
} from "./SlitherlinkBoardSvg";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

describe("SlitherlinkBoardSvg", () => {
  const board = createBoardFromMazeGenerator(3, 3, "maze42");
  const markup = renderToStaticMarkup(createElement(SlitherlinkBoardSvg, { board }));
  const count = (value: string): number => markup.split(value).length - 1;
  const attribute = (name: string, value: string | number): string => name.concat("=\"", String(value), "\"");

  it("renders a fixed-size, scalable 512x512 svg", () => {
    expect(markup).toContain(attribute("viewBox", "0 0 512 512"));
    expect(markup).toContain(attribute("width", 512));
    expect(markup).toContain(attribute("height", 512));
    expect(markup).toContain("width:100%");
    expect(markup).toContain("max-width:512px");
    expect(markup).toContain("height:auto");
  });

  it("renders one colored square per board square", () => {
    expect(count("data-square=")).toBe(9);
    expect(count(attribute("fill", OUTSIDE_COLOR))).toBe(3);
    expect(count(attribute("fill", INSIDE_COLOR))).toBe(7);
  });

  it("fills the svg background with OUTSIDE_COLOR and unknown squares with BACKGROUND_COLOR", () => {
    expect(count(attribute("class", "svg-background"))).toBe(1);

    const emptyBoard = new SlitherlinkBoard(2, 2);
    const emptyMarkup = renderToStaticMarkup(createElement(SlitherlinkBoardSvg, { board: emptyBoard }));
    const emptyCount = (value: string): number => emptyMarkup.split(value).length - 1;

    expect(emptyMarkup).toContain(attribute("class", "svg-background"));
    expect(emptyCount(attribute("fill", OUTSIDE_COLOR))).toBe(1);
    expect(emptyCount(attribute("fill", BACKGROUND_COLOR))).toBe(4);
  });

  it("overrides colors through options and keeps defaults for missing options", () => {
    const customBoard = board.clone();
    customBoard.horEdges[0][1] = -1;
    const colors = {
      outsideColor: "#010203",
      insideColor: "#040506",
      connectedDotColor: "#070809",
      unconnectedDotColor: "#101112",
      lineColor: "#0a0b0c",
      crossColor: "#0d0e0f",
    };
    const customMarkup = renderToStaticMarkup(
      createElement(SlitherlinkBoardSvg, { board: customBoard, options: colors })
    );
    const customCount = (value: string): number => customMarkup.split(value).length - 1;

    // The background plus the two outside squares.
    expect(customCount(attribute("fill", colors.outsideColor))).toBe(3);
    expect(customCount(attribute("fill", colors.insideColor))).toBe(7);
    expect(customCount(attribute("fill", colors.connectedDotColor))).toBe(16);
    expect(customCount(attribute("stroke", colors.lineColor))).toBe(16);
    expect(customCount(attribute("stroke", colors.crossColor))).toBe(2);
    expect(customMarkup).not.toContain(attribute("stroke", LINE_COLOR));
    expect(customMarkup).not.toContain(attribute("stroke", CROSS_COLOR));

    const partialMarkup = renderToStaticMarkup(
      createElement(SlitherlinkBoardSvg, { board, options: { outsideColor: "#123456" } })
    );
    expect(partialMarkup).toContain(attribute("fill", "#123456"));
    expect(partialMarkup).toContain(attribute("fill", INSIDE_COLOR));
    expect(partialMarkup).toContain(attribute("stroke", LINE_COLOR));
    expect(partialMarkup).toContain(attribute("fill", DOT_COLOR));
  });

  it("renders a dot at every square corner", () => {
    expect(count("<circle ")).toBe(16);
    expect(count(attribute("r", DOT_SIZE / 2))).toBe(16);
    expect(count(attribute("fill", DOT_COLOR))).toBe(16);
  });

  it("uses different colors for connected and unconnected dots", () => {
    const connectedBoard = new SlitherlinkBoard(1, 1);
    connectedBoard.horEdges[0][0] = 1;
    const colors = { connectedDotColor: "#111111", unconnectedDotColor: "#222222" };
    const dotMarkup = renderToStaticMarkup(
      createElement(SlitherlinkBoardSvg, { board: connectedBoard, options: colors })
    );
    const dotCount = (value: string): number => dotMarkup.split(value).length - 1;

    expect(UNCONNECTED_DOT_COLOR).not.toBe(DOT_COLOR);
    expect(dotCount(attribute("fill", colors.connectedDotColor))).toBe(2);
    expect(dotCount(attribute("fill", colors.unconnectedDotColor))).toBe(2);
  });

  it("draws a line for every edge set to 1", () => {
    expect(count("<line ")).toBe(16);
    expect(count(attribute("stroke", LINE_COLOR))).toBe(16);
    expect(count(attribute("stroke-width", LINE_WIDTH))).toBe(16);
  });

  it("places horizontal and vertical edges along the square boundaries", () => {
    const padding = Math.max(DOT_SIZE / 2, LINE_WIDTH / 2, LINE_CLICK_WIDTH / 2) + 2;
    const squareSize = (VIEWBOX_SIZE - padding * 2) / 3;

    expect(markup).toContain(
      `<line data-edge-line="hor-0-0" x1="${padding}" y1="${padding}" x2="${padding + squareSize}" y2="${padding}"`
    );
    expect(markup).toContain(
      `<line data-edge-line="vert-0-0" x1="${padding}" y1="${padding}" x2="${padding}" y2="${padding + squareSize}"`
    );
  });

  it("renders a click target for every square and edge", () => {
    expect(count("data-square=")).toBe(9);
    expect(count("data-hor-edge=")).toBe(12);
    expect(count("data-vert-edge=")).toBe(12);
  });

  it("renders the calculated clue number on every square", () => {
    const clueValues = [...markup.matchAll(/<text[^>]*>\s*(-?\d+)\s*<\/text>/g)].map((match) => Number(match[1]));

    expect(clueValues).toEqual([3, 3, 3, 1, 2, 1, 3, 3, 3]);
    expect(count("data-clue=")).toBe(9);
    expect(count(attribute("class", "clue"))).toBe(9);
    expect(markup).toContain("user-select:none");
    expect(count(attribute("fill", CLUE_COLOR))).toBe(9);
  });

  it("hides negative clues", () => {
    const emptyBoard = new SlitherlinkBoard(2, 2);
    const clueMarkup = renderToStaticMarkup(
      createElement(SlitherlinkBoardSvg, {
        board: emptyBoard,
        clues: [
          [-1, 2],
          [0, -1],
        ],
      })
    );
    const clueValues = [...clueMarkup.matchAll(/<text[^>]*>\s*(-?\d+)\s*<\/text>/g)].map((match) => Number(match[1]));

    expect(clueValues).toEqual([2, 0]);
    expect(clueMarkup).not.toContain(attribute("data-clue", "0-0"));
    expect(clueMarkup).not.toContain(attribute("data-clue", "1-1"));
  });

  it("makes edge click areas wider than the line with 45-degree ends", () => {
    expect(LINE_CLICK_WIDTH).toBeGreaterThan(LINE_WIDTH);

    const match = /<polygon[^>]*data-hor-edge="0-0"[^>]*points="([^"]+)"/.exec(markup);
    expect(match).not.toBeNull();
    if (match === null) throw new Error("Missing horizontal edge click area");

    const points = match[1].split(" ").map((point) => point.split(",").map(Number));
    expect(points[1][0] - points[0][0]).toBe(LINE_CLICK_WIDTH / 2);
    expect(points[0][1] - points[1][1]).toBe(LINE_CLICK_WIDTH / 2);

    const ys = points.map((point) => point[1]);
    expect(Math.max(...ys) - Math.min(...ys)).toBe(LINE_CLICK_WIDTH);
  });

  it("scales the square size to the board dimensions", () => {
    const largerBoard = createBoardFromMazeGenerator(7, 7, "maze42");
    const largerMarkup = renderToStaticMarkup(createElement(SlitherlinkBoardSvg, { board: largerBoard }));
    const widthOfFirstSquare = (svgMarkup: string): number =>
      Number(/<rect[^>]*class="square-hit"[^>]*width="([^"]+)"/.exec(svgMarkup)?.[1]);

    expect(widthOfFirstSquare(largerMarkup)).toBeLessThan(widthOfFirstSquare(markup));
  });
});
