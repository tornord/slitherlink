import { checkUniqueness } from "./checkUniqueness";
import { createBoardFromMazeGenerator } from "./createBoardFromMazeGenerator";
import { randomNumberGenerator } from "./randomNumberGenerator";

export const DEFAULT_BOARD_SIZE = 5;
export const BOARD_SIZE = DEFAULT_BOARD_SIZE;
const CLUE_PROB = 0.4;

export type Puzzle = { clues: number[][]; solution: boolean[][] };

const SAVED_CLUES: Record<string, number[][]> = {
  x001: [
    [-1, -1, -1, -1, -1],
    [-1, 3, -1, -1, 2],
    [-1, -1, 2, -1, 3],
    [-1, -1, 2, 2, 1],
    [3, -1, 2, 2, 3],
  ],
  x002: [
    [3, -1, 2, -1, 3],
    [1, -1, -1, -1, -1],
    [2, -1, 2, 3, 2],
    [-1, 2, -1, -1, -1],
    [3, -1, -1, 3, 2],
  ],
};

/**
 * Generates a random maze, hides about half of its clues, then reveals
 * hidden clues one at a time until the puzzle has a unique solution.
 *
 * @param seed Seed for all puzzle randomness, or null to generate a random seed.
 * @param boardSize Width and height of the square board.
 */
export const generateUniquePuzzle = (
  seed: string | null = null,
  boardSize: number = DEFAULT_BOARD_SIZE
): Puzzle => {
  if (boardSize === DEFAULT_BOARD_SIZE && seed && SAVED_CLUES[seed]) {
    const cs = SAVED_CLUES[seed];
    const result = checkUniqueness(cs);
    if (result.status !== "unique") throw new Error("X001 clue set must have a unique solution");
    return { clues: cs.map((row) => [...row]), solution: result.solution };
  }

  const baseSeed = seed ?? Math.random().toString(36).slice(2);
  let attempt = 1;

  while (true) {
    const mazeSeed = attempt === 1 ? baseSeed : `${baseSeed}-${attempt}`;
    const random = randomNumberGenerator(mazeSeed);
    const originalClues = createBoardFromMazeGenerator(boardSize, boardSize, mazeSeed).calcClues();
    const clues = originalClues.map((row) => [...row]);
    const hidden: [number, number][] = [];

    for (let row = 0; row < boardSize; row++) {
      for (let col = 0; col < boardSize; col++) {
        if (random() > CLUE_PROB) {
          clues[row][col] = -1;
          hidden.push([row, col]);
        }
      }
    }

    let result = checkUniqueness(clues);
    while (result.status !== "unique" && hidden.length > 0) {
      const [[row, col]] = hidden.splice(Math.floor(random() * hidden.length), 1);
      clues[row][col] = originalClues[row][col];
      result = checkUniqueness(clues);
    }

    if (result.status === "unique") {
      // eslint-disable-next-line no-console
      console.log(
        `[${clues
          .map((d) => d.join(","))
          .map((d) => `[${d}]`)
          .join(",")}]`
      );
      return { clues, solution: result.solution };
    }

    // The complete clue set can still be non-unique; retry with a fresh maze.
    attempt++;
  }
};
