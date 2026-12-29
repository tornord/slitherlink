import { INSIDE_SQUARE, OUTSIDE_SQUARE, SlitherlinkBoard } from "./SlitherlinkBoard";
import { mazeGenerator, PATH_CHAR } from "./mazeGenerator";

/**
 * Builds a Slitherlink board from a plain (non-snug) maze.
 *
 * Path cells become inside squares (1) and wall cells become outside squares
 * (0). Horizontal and vertical edges are set to 1 wherever the square value
 * changes across the edge, with cells outside the maze treated as outside (0).
 * `horEdges[0]` is the edge above the first square row; `vertEdges[r][0]` is
 * the edge left of the first square column.
 */
export function createBoardFromMazeGenerator(nRows: number, nCols: number, seed: string): SlitherlinkBoard {
  const board = new SlitherlinkBoard(nRows, nCols);
  const maze = mazeGenerator(nCols, nRows, seed, false);
  const squares = maze
    .split("\n")
    .map((row) => [...row].map((cell) => (cell === PATH_CHAR ? INSIDE_SQUARE : OUTSIDE_SQUARE)));
  board.squares = squares;

  for (let row = 0; row <= nRows; row++) {
    for (let col = 0; col < nCols; col++) {
      const above = row > 0 ? squares[row - 1][col] : OUTSIDE_SQUARE;
      const below = row < nRows ? squares[row][col] : OUTSIDE_SQUARE;
      board.horEdges[row][col] = above !== below ? 1 : 0;
    }
  }

  for (let row = 0; row < nRows; row++) {
    for (let col = 0; col <= nCols; col++) {
      const left = col > 0 ? squares[row][col - 1] : OUTSIDE_SQUARE;
      const right = col < nCols ? squares[row][col] : OUTSIDE_SQUARE;
      board.vertEdges[row][col] = left !== right ? 1 : 0;
    }
  }

  return board;
}
