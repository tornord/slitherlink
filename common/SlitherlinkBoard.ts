export const UNKNOWN_SQUARE = -1;
export const OUTSIDE_SQUARE = 0;
export const INSIDE_SQUARE = 1;

export enum MoveKind {
  Square = "Square",
  HorEdge = "HorEdge",
  VertEdge = "VertEdge",
}

export interface Move {
  kind: MoveKind;
  row: number;
  col: number;
  /** New value of this square or edge after the move. */
  value: number;
}

/**
 * Adds a move to the history. A move on the same square or edge as the
 * previous move replaces that entry's value instead of adding a new record.
 */
export function pushMove(moveHistory: Move[], move: Move): Move[] {
  const lastMove = moveHistory[moveHistory.length - 1];
  if (
    lastMove !== undefined &&
    lastMove.kind === move.kind &&
    lastMove.row === move.row &&
    lastMove.col === move.col
  ) {
    return [...moveHistory.slice(0, -1), move];
  }
  return [...moveHistory, move];
}

/**
 * A rectangular Slitherlink board.
 *
 * `squares` is the N_rows x N_cols matrix of square states: -1 = unknown,
 * 0 = outside, 1 = inside. Each edge matrix stores the edge state:
 * 0 = unknown, 1 = line, -1 = cross.
 */
export class SlitherlinkBoard {
  squares: number[][];
  /** Horizontal edges: (N_rows + 1) rows x N_cols columns. */
  horEdges: number[][];
  /** Vertical edges: N_rows rows x (N_cols + 1) columns. */
  vertEdges: number[][];

  constructor(rows: number, cols: number) {
    this.squares = Array.from({ length: rows }, () => Array<number>(cols).fill(UNKNOWN_SQUARE));
    this.horEdges = Array.from({ length: rows + 1 }, () => Array<number>(cols).fill(0));
    this.vertEdges = Array.from({ length: rows }, () => Array<number>(cols + 1).fill(0));
  }

  /** Returns a deep copy of the board; mutating it does not affect this board. */
  clone(): SlitherlinkBoard {
    const copy = new SlitherlinkBoard(this.squares.length, this.horEdges[0]?.length ?? 0);
    copy.squares = this.squares.map((row) => [...row]);
    copy.horEdges = this.horEdges.map((row) => [...row]);
    copy.vertEdges = this.vertEdges.map((row) => [...row]);
    return copy;
  }

  /** Counts the edges equal to 1 around each square. */
  calcClues(): number[][] {
    return this.squares.map((row, rowIndex) =>
      row.map((_square, colIndex) => {
        const top = this.horEdges[rowIndex][colIndex] === 1 ? 1 : 0;
        const bottom = this.horEdges[rowIndex + 1][colIndex] === 1 ? 1 : 0;
        const left = this.vertEdges[rowIndex][colIndex] === 1 ? 1 : 0;
        const right = this.vertEdges[rowIndex][colIndex + 1] === 1 ? 1 : 0;
        return top + bottom + left + right;
      })
    );
  }

  /**
   * Returns true when the dot at (x, y) has at least one connected edge.
   * (0, 0) is the top-left dot and (N, N) the bottom-right dot.
   */
  isDotConnected(x: number, y: number): boolean {
    const rows = this.squares.length;
    const cols = this.squares[0]?.length ?? 0;
    if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || x > cols || y > rows) return false;

    const up = y > 0 && this.vertEdges[y - 1][x] === 1;
    const down = y < rows && this.vertEdges[y][x] === 1;
    const left = x > 0 && this.horEdges[y][x - 1] === 1;
    const right = x < cols && this.horEdges[y][x] === 1;
    return up || down || left || right;
  }
}

/** Helpers for converting Slitherlink solver data into boards. */
export class SlitherlinkBoardHelper {
  /** Builds a board containing the solution's inside squares and boundary edges. */
  static createSolutionBoard(solution: boolean[][]): SlitherlinkBoard {
    const n = solution.length;
    const board = new SlitherlinkBoard(n, n);
    board.squares = solution.map((row) => row.map((inside) => (inside ? INSIDE_SQUARE : OUTSIDE_SQUARE)));

    for (let row = 0; row <= n; row++) {
      for (let col = 0; col < n; col++) {
        const above = row > 0 ? solution[row - 1][col] : false;
        const below = row < n ? solution[row][col] : false;
        board.horEdges[row][col] = above !== below ? 1 : 0;
      }
    }

    for (let row = 0; row < n; row++) {
      for (let col = 0; col <= n; col++) {
        const left = col > 0 ? solution[row][col - 1] : false;
        const right = col < n ? solution[row][col] : false;
        board.vertEdges[row][col] = left !== right ? 1 : 0;
      }
    }

    return board;
  }
}

/** Returns the clue for each square: the number of its surrounding edges equal to 1. */
export function calcClues(board: SlitherlinkBoard): number[][] {
  return board.calcClues();
}

/** Returns true when the dot at (x, y) has at least one connected edge. */
export function isDotConnected(board: SlitherlinkBoard, x: number, y: number): boolean {
  return board.isDotConnected(x, y);
}


/**
 * Fills in forced squares and edges by propagating what is already known.
 * Returns the resulting moves in order; the input board is not modified.
 * Outside the board is treated as an outside square.
 */
export function fillIn(board: SlitherlinkBoard): Move[] {
  const filled = board.clone();
  const rows = filled.squares.length;
  const cols = filled.squares[0]?.length ?? 0;
  const moves: Move[] = [];

  const squareAt = (row: number, col: number): number => {
    if (row < 0 || row >= rows || col < 0 || col >= cols) return OUTSIDE_SQUARE;
    return filled.squares[row][col];
  };

  let changed = true;
  while (changed) {
    changed = false;

    // Horizontal edges first.
    for (let row = 0; row <= rows; row++) {
      for (let col = 0; col < cols; col++) {
        const edge = filled.horEdges[row][col];
        const above = squareAt(row - 1, col);
        const below = squareAt(row, col);

        if (above !== UNKNOWN_SQUARE && below !== UNKNOWN_SQUARE) {
          if (edge !== 0) continue;
          const value = above === below ? 0 : 1;
          if (value !== edge) {
            filled.horEdges[row][col] = value;
            moves.push({ kind: MoveKind.HorEdge, row, col, value });
            changed = true;
          }
        } else if (edge !== 0) {
          if (above !== UNKNOWN_SQUARE && row < rows) {
            const value = edge === 1 ? 1 - above : above;
            filled.squares[row][col] = value;
            moves.push({ kind: MoveKind.Square, row, col, value });
            changed = true;
          } else if (below !== UNKNOWN_SQUARE && row > 0) {
            const value = edge === 1 ? 1 - below : below;
            filled.squares[row - 1][col] = value;
            moves.push({ kind: MoveKind.Square, row: row - 1, col, value });
            changed = true;
          }
        }
      }
    }

    // Then vertical edges.
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col <= cols; col++) {
        const edge = filled.vertEdges[row][col];
        const left = squareAt(row, col - 1);
        const right = squareAt(row, col);

        if (left !== UNKNOWN_SQUARE && right !== UNKNOWN_SQUARE) {
          if (edge !== 0) continue;
          const value = left === right ? 0 : 1;
          if (value !== edge) {
            filled.vertEdges[row][col] = value;
            moves.push({ kind: MoveKind.VertEdge, row, col, value });
            changed = true;
          }
        } else if (edge !== 0) {
          if (left !== UNKNOWN_SQUARE && col < cols) {
            const value = edge === 1 ? 1 - left : left;
            filled.squares[row][col] = value;
            moves.push({ kind: MoveKind.Square, row, col, value });
            changed = true;
          } else if (right !== UNKNOWN_SQUARE && col > 0) {
            const value = edge === 1 ? 1 - right : right;
            filled.squares[row][col - 1] = value;
            moves.push({ kind: MoveKind.Square, row, col: col - 1, value });
            changed = true;
          }
        }
      }
    }
  }

  return moves;
}
