import { createBoardFromMazeGenerator, INSIDE_SQUARE, OUTSIDE_SQUARE } from ".";

describe("createBoardFromMazeGenerator", () => {
  it("creates a 3x3 board from a maze with derived edges", () => {
    const board = createBoardFromMazeGenerator(3, 3, "maze42");

    expect(board.squares).toEqual([
      [INSIDE_SQUARE, OUTSIDE_SQUARE, INSIDE_SQUARE],
      [INSIDE_SQUARE, INSIDE_SQUARE, INSIDE_SQUARE],
      [INSIDE_SQUARE, OUTSIDE_SQUARE, INSIDE_SQUARE],
    ]);

    // Row 0 is above square row 0; row 3 is below square row 2.
    expect(board.horEdges).toEqual([
      [1, 0, 1],
      [0, 1, 0],
      [0, 1, 0],
      [1, 0, 1],
    ]);

    // Column 0 is left of square column 0; column 3 is right of column 2.
    expect(board.vertEdges).toEqual([
      [1, 1, 1, 1],
      [1, 0, 0, 1],
      [1, 1, 1, 1],
    ]);
  });

  it("uses nRows rows and nCols columns", () => {
    const board = createBoardFromMazeGenerator(2, 4, "non-square");

    expect(board.squares).toHaveLength(2);
    expect(board.squares.every((row) => row.length === 4)).toBe(true);
    expect(board.horEdges).toHaveLength(3);
    expect(board.horEdges.every((row) => row.length === 4)).toBe(true);
    expect(board.vertEdges).toHaveLength(2);
    expect(board.vertEdges.every((row) => row.length === 5)).toBe(true);
  });
});
