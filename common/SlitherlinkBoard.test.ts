import {
  calcClues,
  fillIn,
  INSIDE_SQUARE,
  isDotConnected,
  type Move,
  MoveKind,
  OUTSIDE_SQUARE,
  pushMove,
  SlitherlinkBoard,
  SlitherlinkBoardHelper,
  UNKNOWN_SQUARE,
} from ".";

describe("SlitherlinkBoard", () => {
  it("creates squares and edge matrices with the requested dimensions", () => {
    const board = new SlitherlinkBoard(3, 4);

    expect(board.squares).toHaveLength(3);
    for (const row of board.squares) {
      expect(row).toHaveLength(4);
      expect(row).toEqual([UNKNOWN_SQUARE, UNKNOWN_SQUARE, UNKNOWN_SQUARE, UNKNOWN_SQUARE]);
    }

    expect(board.horEdges).toHaveLength(4);
    for (const row of board.horEdges) {
      expect(row).toEqual([0, 0, 0, 0]);
    }

    expect(board.vertEdges).toHaveLength(3);
    for (const row of board.vertEdges) {
      expect(row).toEqual([0, 0, 0, 0, 0]);
    }
  });

  it("creates independent rows", () => {
    const board = new SlitherlinkBoard(2, 2);

    expect(board.squares[0]).not.toBe(board.squares[1]);
    expect(board.horEdges[0]).not.toBe(board.horEdges[1]);
    expect(board.vertEdges[0]).not.toBe(board.vertEdges[1]);

    board.squares[0][0] = INSIDE_SQUARE;
    expect(board.squares[1][0]).toBe(UNKNOWN_SQUARE);
  });

  it("supports a single-square board", () => {
    const board = new SlitherlinkBoard(1, 1);

    expect(board.squares).toEqual([[UNKNOWN_SQUARE]]);
    expect(board.horEdges).toEqual([[0], [0]]);
    expect(board.vertEdges).toEqual([[0, 0]]);
  });

  it("clones all square and edge values", () => {
    const board = new SlitherlinkBoard(2, 3);
    board.squares[0][1] = INSIDE_SQUARE;
    board.squares[1][2] = INSIDE_SQUARE;
    board.horEdges[0][0] = 1;
    board.horEdges[2][2] = 1;
    board.vertEdges[0][3] = 1;
    board.vertEdges[1][0] = 1;

    const copy = board.clone();

    expect(copy).toBeInstanceOf(SlitherlinkBoard);
    expect(copy).not.toBe(board);
    expect(copy.squares).toEqual(board.squares);
    expect(copy.horEdges).toEqual(board.horEdges);
    expect(copy.vertEdges).toEqual(board.vertEdges);
  });

  it("returns a deep clone that can be mutated without affecting the original", () => {
    const board = new SlitherlinkBoard(2, 2);
    board.squares[0][0] = INSIDE_SQUARE;
    board.horEdges[1][0] = 1;
    board.vertEdges[0][1] = 1;

    const copy = board.clone();

    expect(copy.squares).not.toBe(board.squares);
    expect(copy.horEdges).not.toBe(board.horEdges);
    expect(copy.vertEdges).not.toBe(board.vertEdges);
    for (let row = 0; row < board.squares.length; row++) {
      expect(copy.squares[row]).not.toBe(board.squares[row]);
      expect(copy.horEdges[row]).not.toBe(board.horEdges[row]);
      expect(copy.vertEdges[row]).not.toBe(board.vertEdges[row]);
    }

    copy.squares[0][0] = OUTSIDE_SQUARE;
    copy.horEdges[1][0] = 0;
    copy.vertEdges[0][1] = 0;

    expect(board.squares[0][0]).toBe(INSIDE_SQUARE);
    expect(board.horEdges[1][0]).toBe(1);
    expect(board.vertEdges[0][1]).toBe(1);
  });

  it("calculates clues by counting surrounding edges equal to 1", () => {
    const board = new SlitherlinkBoard(2, 2);
    board.horEdges[0][0] = 1;
    board.horEdges[1][0] = 1;
    board.horEdges[2][1] = 1;
    board.horEdges[2][0] = -1;
    board.vertEdges[0][0] = 1;
    board.vertEdges[0][1] = 1;
    board.vertEdges[1][2] = 1;

    const clues = [
      [4, 1],
      [1, 2],
    ];
    expect(board.calcClues()).toEqual(clues);
    expect(calcClues(board)).toEqual(clues);
  });

  it("builds a solution board with inside squares and boundary edges", () => {
    const board = SlitherlinkBoardHelper.createSolutionBoard([
      [true, false],
      [false, false],
    ]);

    expect(board.squares).toEqual([
      [INSIDE_SQUARE, OUTSIDE_SQUARE],
      [OUTSIDE_SQUARE, OUTSIDE_SQUARE],
    ]);
    expect(board.horEdges).toEqual([
      [1, 0],
      [1, 0],
      [0, 0],
    ]);
    expect(board.vertEdges).toEqual([
      [1, 1, 0],
      [0, 0, 0],
    ]);
  });

  it("detects a dot connection in each direction", () => {
    const board = new SlitherlinkBoard(2, 2);
    expect(board.isDotConnected(1, 1)).toBe(false);
    expect(isDotConnected(board, 1, 1)).toBe(false);

    board.horEdges[1][1] = 1;
    expect(board.isDotConnected(1, 1)).toBe(true);
    expect(isDotConnected(board, 2, 1)).toBe(true);
    board.horEdges[1][1] = 0;

    board.horEdges[1][0] = 1;
    expect(isDotConnected(board, 1, 1)).toBe(true);
    expect(isDotConnected(board, 0, 1)).toBe(true);
    board.horEdges[1][0] = 0;

    board.vertEdges[0][1] = 1;
    expect(isDotConnected(board, 1, 1)).toBe(true);
    expect(isDotConnected(board, 1, 0)).toBe(true);
    board.vertEdges[0][1] = 0;

    board.vertEdges[1][1] = 1;
    expect(isDotConnected(board, 1, 1)).toBe(true);
    expect(isDotConnected(board, 1, 2)).toBe(true);
  });

  it("handles corner dots, crossed edges and out-of-range coordinates", () => {
    const board = new SlitherlinkBoard(2, 2);
    board.horEdges[0][1] = 1;
    expect(isDotConnected(board, 2, 0)).toBe(true);
    expect(isDotConnected(board, 0, 0)).toBe(false);

    board.horEdges[2][1] = 1;
    expect(isDotConnected(board, 2, 2)).toBe(true);

    board.vertEdges[0][0] = -1;
    expect(isDotConnected(board, 0, 0)).toBe(false);
    board.vertEdges[0][0] = 1;
    expect(isDotConnected(board, 0, 0)).toBe(true);
    expect(isDotConnected(board, 0, 1)).toBe(true);

    expect(isDotConnected(board, -1, 0)).toBe(false);
    expect(isDotConnected(board, 3, 2)).toBe(false);
  });

  it("replaces the last move when the same square or edge is moved again", () => {
    const first: Move = { kind: MoveKind.Square, row: 1, col: 2, value: OUTSIDE_SQUARE };
    const second: Move = { ...first, value: INSIDE_SQUARE };
    const other: Move = { kind: MoveKind.Square, row: 1, col: 1, value: INSIDE_SQUARE };
    const edge: Move = { kind: MoveKind.HorEdge, row: 1, col: 2, value: 1 };

    expect(pushMove([first], second)).toEqual([second]);
    expect(pushMove([first], other)).toEqual([first, other]);
    expect(pushMove([first], edge)).toEqual([first, edge]);
  });

  it("fillIn derives edges from known squares and border sides without mutating the input", () => {
    const board = new SlitherlinkBoard(5, 5);
    board.squares[0][0] = INSIDE_SQUARE;
    board.squares[0][1] = OUTSIDE_SQUARE;

    expect(fillIn(board)).toEqual([
      { kind: MoveKind.HorEdge, row: 0, col: 0, value: 1 },
      { kind: MoveKind.VertEdge, row: 0, col: 0, value: 1 },
      { kind: MoveKind.VertEdge, row: 0, col: 1, value: 1 },
    ]);
    expect(board.horEdges[0][0]).toBe(0);
    expect(board.vertEdges[0][0]).toBe(0);
    expect(board.vertEdges[0][1]).toBe(0);
  });

  it("fillIn repeatedly propagates a known edge to a square and its new edges", () => {
    const board = new SlitherlinkBoard(2, 2);
    board.squares[0][0] = INSIDE_SQUARE;
    board.vertEdges[0][1] = 1;

    expect(fillIn(board)).toEqual([
      { kind: MoveKind.HorEdge, row: 0, col: 0, value: 1 },
      { kind: MoveKind.VertEdge, row: 0, col: 0, value: 1 },
      { kind: MoveKind.Square, row: 0, col: 1, value: OUTSIDE_SQUARE },
    ]);
  });

  it("fillIn treats a crossed edge as linking squares of the same colour", () => {
    const board = new SlitherlinkBoard(2, 2);
    board.squares[0][0] = INSIDE_SQUARE;
    board.vertEdges[0][1] = -1;

    expect(fillIn(board)).toContainEqual({
      kind: MoveKind.Square,
      row: 0,
      col: 1,
      value: INSIDE_SQUARE,
    });
  });

  it("fillIn returns no moves when nothing is forced", () => {
    const board = new SlitherlinkBoard(1, 1);
    board.squares[0][0] = OUTSIDE_SQUARE;
    expect(fillIn(board)).toEqual([]);
  });
});
