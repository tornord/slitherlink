// @vitest-environment jsdom
import { act, createElement } from "react";
import { App, MOVE_HISTORY_STORAGE_KEY } from "./App";
import {
  BACKGROUND_COLOR,
  checkUniqueness,
  CROSS_COLOR,
  generateUniquePuzzle,
  INSIDE_COLOR,
  OUTSIDE_COLOR,
  SlitherlinkBoard,
  SOLUTION_INSIDE_COLOR,
  SOLUTION_LINE_COLOR,
} from "../common";
import { createRoot, type Root } from "react-dom/client";
import { SlitherlinkBoardSvg } from "./SlitherlinkBoardSvg";

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe("SlitherlinkBoardSvg interactions", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    window.history.replaceState(null, "", "/");
    window.localStorage.clear();
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
  });

  const attrSelector = (name: string, value: string): string => `[${name}="${value}"]`;

  const click = (selector: string): void => {
    const element = container.querySelector(selector);
    if (element === null) throw new Error(`Missing element: ${selector}`);
    act(() => {
      element.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
  };

  const button = (label: string): HTMLButtonElement => {
    const found = Array.from(container.querySelectorAll("button")).find((candidate) => candidate.textContent === label);
    if (found === undefined) throw new Error(`Missing button: ${label}`);
    return found;
  };

  const readClues = (): number[][] => {
    const clues = Array.from({ length: 5 }, () => Array<number>(5).fill(-1));
    for (const element of Array.from(container.querySelectorAll("[data-clue]"))) {
      const [row, col] = (element.getAttribute("data-clue") ?? "").split("-").map(Number);
      clues[row][col] = Number(element.textContent);
    }
    return clues;
  };

  it("cycles a square through unknown, outside and inside on click", () => {
    act(() => {
      root.render(createElement(SlitherlinkBoardSvg, { board: new SlitherlinkBoard(1, 1) }));
    });

    const square = () => container.querySelector(attrSelector("data-square", "0-0"));
    const squareFill = () => square()?.getAttribute("fill");
    expect(squareFill()).toBe(BACKGROUND_COLOR);

    click(attrSelector("data-square", "0-0"));
    expect(squareFill()).toBe(OUTSIDE_COLOR);

    click(attrSelector("data-square", "0-0"));
    expect(squareFill()).toBe(INSIDE_COLOR);

    click(attrSelector("data-square", "0-0"));
    expect(squareFill()).toBe(BACKGROUND_COLOR);
  });

  it("cycles a horizontal edge through nothing, line and red cross", () => {
    act(() => {
      root.render(createElement(SlitherlinkBoardSvg, { board: new SlitherlinkBoard(2, 2) }));
    });

    const line = () => container.querySelector(attrSelector("data-edge-line", "hor-0-0"));
    const cross = () => container.querySelector(attrSelector("data-cross", "hor-0-0"));
    expect(line()).toBeNull();
    expect(cross()).toBeNull();

    click(attrSelector("data-hor-edge", "0-0"));
    expect(line()).not.toBeNull();
    expect(cross()).toBeNull();

    click(attrSelector("data-hor-edge", "0-0"));
    expect(line()).toBeNull();
    expect(cross()).not.toBeNull();
    expect(cross()?.querySelector("line")?.getAttribute("stroke")).toBe(CROSS_COLOR);

    click(attrSelector("data-hor-edge", "0-0"));
    expect(line()).toBeNull();
    expect(cross()).toBeNull();
  });

  it("toggles vertical edges", () => {
    act(() => {
      root.render(createElement(SlitherlinkBoardSvg, { board: new SlitherlinkBoard(2, 2) }));
    });

    click(attrSelector("data-vert-edge", "1-2"));
    expect(container.querySelector(attrSelector("data-edge-line", "vert-1-2"))).not.toBeNull();
  });

  it("updates the calculated clue when an edge is clicked", () => {
    act(() => {
      root.render(createElement(SlitherlinkBoardSvg, { board: new SlitherlinkBoard(1, 1) }));
    });

    const clue = () => container.querySelector(attrSelector("data-clue", "0-0"))?.textContent;
    expect(clue()).toBe("0");

    click(attrSelector("data-hor-edge", "0-0"));
    expect(clue()).toBe("1");

    click(attrSelector("data-hor-edge", "0-0"));
    expect(clue()).toBe("0");
  });

  it("reports clicks through onBoardChange with a cloned board", () => {
    const board = new SlitherlinkBoard(2, 2);
    const changedBoards: SlitherlinkBoard[] = [];
    const handleBoardChange = (next: SlitherlinkBoard): void => {
      changedBoards.push(next);
    };

    act(() => {
      root.render(createElement(SlitherlinkBoardSvg, { board, onBoardChange: handleBoardChange }));
    });

    click(attrSelector("data-hor-edge", "1-0"));
    expect(changedBoards).toHaveLength(1);
    const changed = changedBoards[0];
    expect(changed).not.toBe(board);
    expect(changed.horEdges[1][0]).toBe(1);
    expect(board.horEdges[1][0]).toBe(0);
    expect(changed.squares).not.toBe(board.squares);
    expect(changed.squares[0]).not.toBe(board.squares[0]);
  });

  it("starts App with an empty 5x5 board, a unique clue set, and shows the solution", () => {
    act(() => {
      root.render(createElement(App));
    });

    const squares = Array.from(container.querySelectorAll("[data-square]"));
    expect(squares).toHaveLength(25);
    expect(squares.every((square) => square.getAttribute("fill") === BACKGROUND_COLOR)).toBe(true);
    expect(container.querySelectorAll("[data-edge-line], [data-cross]")).toHaveLength(0);

    const clues = readClues();
    expect(clues.flat().some((clue) => clue >= 0)).toBe(true);
    const result = checkUniqueness(clues);
    expect(result.status).toBe("unique");
    if (result.status !== "unique") throw new Error("Expected unique clues");
    const solution = result.solution;

    expect(container.querySelector("[data-solution-board]")).toBeNull();
    const showSolutionButton = button("Show solution");
    act(() => {
      showSolutionButton.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });

    const solutionContainer = container.querySelector("[data-solution-board]");
    expect(solutionContainer).not.toBeNull();
    if (solutionContainer === null) throw new Error("Missing solution board");

    const solutionSquares = Array.from(solutionContainer.querySelectorAll("[data-square]"));
    expect(solutionSquares).toHaveLength(25);
    expect(solutionSquares.map((square) => square.getAttribute("fill"))).toEqual(
      solution.flat().map((inside) => (inside ? SOLUTION_INSIDE_COLOR : BACKGROUND_COLOR))
    );

    const expectedEdges = new Set<string>();
    for (let row = 0; row <= 5; row++) {
      for (let col = 0; col < 5; col++) {
        const above = row > 0 ? solution[row - 1][col] : false;
        const below = row < 5 ? solution[row][col] : false;
        if (above !== below) expectedEdges.add(`hor-${row}-${col}`);
      }
    }
    for (let row = 0; row < 5; row++) {
      for (let col = 0; col <= 5; col++) {
        const left = col > 0 ? solution[row][col - 1] : false;
        const right = col < 5 ? solution[row][col] : false;
        if (left !== right) expectedEdges.add(`vert-${row}-${col}`);
      }
    }
    const renderedEdges = new Set(
      Array.from(solutionContainer.querySelectorAll("[data-edge-line]")).map((line) =>
        line.getAttribute("data-edge-line")
      )
    );
    expect(renderedEdges).toEqual(expectedEdges);
    expect(solutionContainer.querySelectorAll("[data-cross]")).toHaveLength(0);
    expect(solutionContainer.querySelectorAll("[data-clue]")).toHaveLength(0);
    const solutionDots = Array.from(solutionContainer.querySelectorAll("circle"));
    expect(solutionDots).toHaveLength(36);
    expect(solutionDots.every((dot) => dot.getAttribute("fill") === SOLUTION_LINE_COLOR)).toBe(true);
    expect(solutionContainer.querySelector("[data-edge-line]")?.getAttribute("stroke")).toBe(SOLUTION_LINE_COLOR);

    click(attrSelector("data-square", "0-0"));
    expect(container.querySelector(attrSelector("data-square", "0-0"))?.getAttribute("fill")).toBe(OUTSIDE_COLOR);
  });

  it("uses the seed query parameter and leaves it in the URL", () => {
    window.history.replaceState(null, "", "/?seed=abcd");
    act(() => {
      root.render(createElement(App));
    });

    expect(new URLSearchParams(window.location.search).get("seed")).toBe("abcd");
    expect(readClues()).toEqual(generateUniquePuzzle("abcd").clues);
  });

  it("adds a 4-character hex seed to the URL when missing", () => {
    window.history.replaceState(null, "", "/?foo=bar");
    act(() => {
      root.render(createElement(App));
    });

    const params = new URLSearchParams(window.location.search);
    const seed = params.get("seed");
    expect(seed).toMatch(/^[0-9a-f]{4}$/);
    if (seed === null) throw new Error("Missing generated seed");
    expect(params.get("foo")).toBe("bar");
    expect(readClues()).toEqual(generateUniquePuzzle(seed).clues);
  });

  it("undoes the last square and edge changes with the Undo button", () => {
    act(() => {
      root.render(createElement(App));
    });

    expect(button("Undo").disabled).toBe(true);
    expect(container.querySelector(attrSelector("data-square", "0-0"))?.getAttribute("fill")).toBe(BACKGROUND_COLOR);

    click(attrSelector("data-square", "0-0"));
    expect(container.querySelector(attrSelector("data-square", "0-0"))?.getAttribute("fill")).toBe(OUTSIDE_COLOR);
    expect(button("Undo").disabled).toBe(false);

    click(attrSelector("data-hor-edge", "0-0"));
    expect(container.querySelector(attrSelector("data-edge-line", "hor-0-0"))).not.toBeNull();

    act(() => {
      button("Undo").dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(container.querySelector(attrSelector("data-edge-line", "hor-0-0"))).toBeNull();
    expect(container.querySelector(attrSelector("data-square", "0-0"))?.getAttribute("fill")).toBe(OUTSIDE_COLOR);

    act(() => {
      button("Undo").dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(container.querySelector(attrSelector("data-square", "0-0"))?.getAttribute("fill")).toBe(BACKGROUND_COLOR);
    expect(button("Undo").disabled).toBe(true);
  });

  it("clears the whole move history and resets the board with the Clear button", () => {
    act(() => {
      root.render(createElement(App));
    });

    expect(button("Clear").disabled).toBe(true);
    click(attrSelector("data-square", "0-0"));
    click(attrSelector("data-hor-edge", "0-0"));
    expect(button("Clear").disabled).toBe(false);
    expect(container.querySelector(attrSelector("data-square", "0-0"))?.getAttribute("fill")).toBe(OUTSIDE_COLOR);
    expect(container.querySelector(attrSelector("data-edge-line", "hor-0-0"))).not.toBeNull();

    act(() => {
      button("Clear").dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });

    expect(container.querySelector(attrSelector("data-square", "0-0"))?.getAttribute("fill")).toBe(BACKGROUND_COLOR);
    expect(container.querySelector(attrSelector("data-edge-line", "hor-0-0"))).toBeNull();
    expect(button("Undo").disabled).toBe(true);
    expect(button("Clear").disabled).toBe(true);

    const stored = window.localStorage.getItem(MOVE_HISTORY_STORAGE_KEY);
    expect(stored).not.toBeNull();
    if (stored === null) throw new Error("Missing stored move history");
    const storedValue = JSON.parse(stored) as { moveHistory: unknown[] };
    expect(storedValue.moveHistory).toEqual([]);
  });

  it("stores moveHistory and restores the board after a reload with the same seed", () => {
    window.history.replaceState(null, "", "/?seed=beef");
    act(() => {
      root.render(createElement(App));
    });

    click(attrSelector("data-square", "0-0"));
    click(attrSelector("data-hor-edge", "0-0"));
    expect(container.querySelector(attrSelector("data-square", "0-0"))?.getAttribute("fill")).toBe(OUTSIDE_COLOR);
    expect(container.querySelector(attrSelector("data-edge-line", "hor-0-0"))).not.toBeNull();

    const stored = window.localStorage.getItem(MOVE_HISTORY_STORAGE_KEY);
    expect(stored).not.toBeNull();
    if (stored === null) throw new Error("Missing stored move history");
    const storedValue = JSON.parse(stored) as { seed: string; moveHistory: unknown[] };
    expect(storedValue.seed).toBe("beef");
    expect(storedValue.moveHistory).toHaveLength(2);

    // Simulate a page reload with the same URL seed.
    act(() => {
      root.unmount();
    });
    container.remove();
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    act(() => {
      root.render(createElement(App));
    });

    expect(container.querySelector(attrSelector("data-square", "0-0"))?.getAttribute("fill")).toBe(OUTSIDE_COLOR);
    expect(container.querySelector(attrSelector("data-edge-line", "hor-0-0"))).not.toBeNull();
    expect(button("Undo").disabled).toBe(false);

    act(() => {
      button("Undo").dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(container.querySelector(attrSelector("data-edge-line", "hor-0-0"))).toBeNull();
    act(() => {
      button("Undo").dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(container.querySelector(attrSelector("data-square", "0-0"))?.getAttribute("fill")).toBe(BACKGROUND_COLOR);
  });

  it("resets stored moveHistory when the URL seed changes", () => {
    window.history.replaceState(null, "", "/?seed=aaaa");
    act(() => {
      root.render(createElement(App));
    });
    click(attrSelector("data-square", "0-0"));
    expect(button("Undo").disabled).toBe(false);

    act(() => {
      root.unmount();
    });
    container.remove();
    window.history.replaceState(null, "", "/?seed=bbbb");
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    act(() => {
      root.render(createElement(App));
    });

    expect(container.querySelector(attrSelector("data-square", "0-0"))?.getAttribute("fill")).toBe(BACKGROUND_COLOR);
    expect(button("Undo").disabled).toBe(true);
    const stored = window.localStorage.getItem(MOVE_HISTORY_STORAGE_KEY);
    expect(stored).not.toBeNull();
    if (stored === null) throw new Error("Missing stored move history");
    const storedValue = JSON.parse(stored) as { seed: string; moveHistory: unknown[] };
    expect(storedValue.seed).toBe("bbbb");
    expect(storedValue.moveHistory).toEqual([]);
  });

  it("starts a new puzzle with a new seed and clears stored moveHistory", () => {
    window.history.replaceState(null, "", "/?seed=aaaa&foo=bar");
    act(() => {
      root.render(createElement(App));
    });
    click(attrSelector("data-square", "0-0"));
    expect(button("Undo").disabled).toBe(false);
    expect(window.localStorage.getItem(MOVE_HISTORY_STORAGE_KEY)).not.toBeNull();

    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      act(() => {
        button("New puzzle").dispatchEvent(new MouseEvent("click", { bubbles: true }));
      });
    } finally {
      consoleError.mockRestore();
    }

    expect(window.localStorage.getItem(MOVE_HISTORY_STORAGE_KEY)).toBeNull();
  });
});
