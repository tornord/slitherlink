/* eslint-disable no-console */
import { checkUniqueness, createBoardFromMazeGenerator } from "../common";

const N = 5;
const CLUE_PROB = 0.66;
const ITERATIONS = 1000;

const counts = { none: 0, unique: 0, multiple: 0 };

for (let i = 0; i < ITERATIONS; i++) {
  const seed = Math.random().toString(36).slice(2);
  const board = createBoardFromMazeGenerator(N, N, seed);
  const clues = board.calcClues();

  for (const row of clues) {
    for (let c = 0; c < row.length; c++) {
      if (Math.random() > CLUE_PROB) row[c] = -1;
    }
  }

  const result = checkUniqueness(clues);
  counts[result.status]++;
}

console.log(`Unique: ${counts.unique} of ${ITERATIONS}`);
console.log(`None: ${counts.none}, Multiple: ${counts.multiple}`);
