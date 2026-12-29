import { DEFAULT_BOARD_SIZE, generateUniquePuzzle, type Puzzle } from "./generateUniquePuzzle";
import { checkUniqueness } from "./checkUniqueness";

const expectUniquePuzzle = (puzzle: Puzzle): void => {
  expect(puzzle.clues).toHaveLength(DEFAULT_BOARD_SIZE);
  expect(puzzle.clues.every((row) => row.length === DEFAULT_BOARD_SIZE)).toBe(true);
  expect(puzzle.solution).toHaveLength(DEFAULT_BOARD_SIZE);
  expect(puzzle.solution.every((row) => row.length === DEFAULT_BOARD_SIZE)).toBe(true);

  const result = checkUniqueness(puzzle.clues);
  expect(result.status).toBe("unique");
  if (result.status !== "unique") throw new Error("Expected a unique solution");
  expect(result.solution).toEqual(puzzle.solution);
};

describe("generateUniquePuzzle", () => {
  it("generates a unique 5x5 puzzle with a random seed when seed is null", () => {
    expectUniquePuzzle(generateUniquePuzzle(null));
  });

  it("accepts a string maze seed", () => {
    expectUniquePuzzle(generateUniquePuzzle("44"));
  });

  it("returns the fixed puzzle for seed x001", () => {
    const puzzle = generateUniquePuzzle("x001");
    expect(puzzle.clues).toEqual([
      [-1, -1, -1, -1, -1],
      [-1, 3, -1, -1, 2],
      [-1, -1, 2, -1, 3],
      [-1, -1, 2, 2, 1],
      [3, -1, 2, 2, 3],
    ]);
    expectUniquePuzzle(puzzle);
  });

  it("returns the same puzzle for the same seed", () => {
    expect(generateUniquePuzzle("44")).toEqual(generateUniquePuzzle("44"));
  });

  it("retries with another maze when a seed's full clue set is not unique", () => {
    expectUniquePuzzle(generateUniquePuzzle("uneduoscehe"));
  });

  it("supports a custom board size", () => {
    const puzzle = generateUniquePuzzle("custom-size", 6);
    expect(puzzle.clues).toHaveLength(6);
    expect(puzzle.clues.every((row) => row.length === 6)).toBe(true);
    expect(puzzle.solution).toHaveLength(6);
    expect(puzzle.solution.every((row) => row.length === 6)).toBe(true);

    const result = checkUniqueness(puzzle.clues);
    expect(result.status).toBe("unique");
  });
});
