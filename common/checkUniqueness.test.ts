import { check, checkUniqueness, type Grid } from ".";

type ValidGrid = { grid: Grid; clues: number[][] };

const DIRS: readonly (readonly [number, number])[] = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
];

const pad = (grid: Grid): Grid => {
  const n = grid.length;
  return Array.from({ length: n + 2 }, (_row, r) =>
    Array.from({ length: n + 2 }, (_col, c) =>
      r === 0 || c === 0 || r === n + 1 || c === n + 1 ? false : grid[r - 1][c - 1]
    )
  );
};

const cluesForGrid = (grid: Grid): number[][] => {
  const padded = pad(grid);
  return grid.map((row, r) =>
    row.map((_cell, c) => {
      let count = 0;
      for (const [dr, dc] of DIRS) {
        if (padded[r + 1 + dr][c + 1 + dc] !== padded[r + 1][c + 1]) count++;
      }
      return count;
    })
  );
};

const isConnected = (grid: Grid, value: boolean): boolean => {
  let start: [number, number] | null = null;
  let total = 0;
  for (let r = 0; r < grid.length; r++) {
    for (let c = 0; c < grid.length; c++) {
      if (grid[r][c] === value) {
        total++;
        if (start === null) start = [r, c];
      }
    }
  }
  if (start === null) return false;

  const seen = new Set<string>();
  const queue: [number, number][] = [start];
  seen.add(`${start[0]},${start[1]}`);
  for (let i = 0; i < queue.length; i++) {
    const [r, c] = queue[i];
    for (const [dr, dc] of DIRS) {
      const nr = r + dr;
      const nc = c + dc;
      if (grid[nr]?.[nc] === value && !seen.has(`${nr},${nc}`)) {
        seen.add(`${nr},${nc}`);
        queue.push([nr, nc]);
      }
    }
  }
  return seen.size === total;
};

const isValidGrid = (grid: Grid): boolean => {
  const n = grid.length;
  if (!grid.some((row) => row.some((inside) => inside))) return false;
  const padded = pad(grid);

  for (let r = 0; r < n + 1; r++) {
    for (let c = 0; c < n + 1; c++) {
      const topLeft = padded[r][c];
      const topRight = padded[r][c + 1];
      const bottomLeft = padded[r + 1][c];
      const bottomRight = padded[r + 1][c + 1];
      if (topLeft === bottomRight && topRight === bottomLeft && topLeft !== topRight) return false;
    }
  }

  return isConnected(padded, true) && isConnected(padded, false);
};

const matchesClues = (clues: number[][], solutionClues: number[][]): boolean =>
  clues.every((row, r) => row.every((clue, c) => clue < 0 || clue === solutionClues[r][c]));

const enumerateValidGrids = (n: number): ValidGrid[] => {
  const result: ValidGrid[] = [];
  const total = 1 << (n * n);
  for (let bits = 1; bits < total; bits++) {
    const grid: Grid = Array.from({ length: n }, (_row, r) =>
      Array.from({ length: n }, (_col, c) => ((bits >> (r * n + c)) & 1) === 1)
    );
    if (!isValidGrid(grid)) continue;
    result.push({ grid, clues: cluesForGrid(grid) });
  }
  return result;
};

describe("checkUniqueness", () => {
  it("returns the unique 3x3 solution for a unique clue set", () => {
    const clues = [
      [3, 3, 3],
      [1, 2, 1],
      [3, 3, 3],
    ];
    const result = checkUniqueness(clues);

    expect(result.status).toBe("unique");
    if (result.status !== "unique") throw new Error("Expected a unique solution");
    expect(result.solution).toHaveLength(3);
    expect(isValidGrid(result.solution)).toBe(true);
    expect(matchesClues(clues, cluesForGrid(result.solution))).toBe(true);
  });

  it("returns two different solutions for a non-unique clue set", () => {
    const clues = [
      [-1, 2, -1],
      [-1, 1, 3],
      [-1, -1, -1],
    ];
    const result = checkUniqueness(clues);

    expect(result.status).toBe("multiple");
    if (result.status !== "multiple") throw new Error("Expected multiple solutions");
    expect(result.solutions[0]).not.toEqual(result.solutions[1]);
    for (const solution of result.solutions) {
      expect(isValidGrid(solution)).toBe(true);
      expect(matchesClues(clues, cluesForGrid(solution))).toBe(true);
    }
  });

  it("returns none when the clues have no valid solution", () => {
    expect(checkUniqueness([[0]])).toEqual({ status: "none" });
  });

  it("treats any negative clue value as an unspecified clue", () => {
    expect(checkUniqueness([[-1]])).toEqual({ status: "unique", solution: [[true]] });
    expect(checkUniqueness([[-7]])).toEqual({ status: "unique", solution: [[true]] });
    expect(checkUniqueness([[-100]])).toEqual({ status: "unique", solution: [[true]] });
  });

  it("is also exported as check", () => {
    expect(check([[0]])).toEqual({ status: "none" });
  });

  it("agrees with a brute-force solver for sampled 2x2, 3x3 and 4x4 puzzles", () => {
    let seed = 0x5eed1234;
    const nextRandom = (): number => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const observed = new Set<string>();

    for (const n of [2, 3, 4]) {
      const valid = enumerateValidGrids(n);
      const trials = n === 4 ? 12 : 20;

      for (let trial = 0; trial < trials; trial++) {
        let clues: number[][];
        if (trial === 0) {
          // All-zero clues conflict with the required non-empty inside area.
          clues = Array.from({ length: n }, () => Array<number>(n).fill(0));
        } else if (trial % 2 === 0) {
          const base = valid[Math.floor(nextRandom() * valid.length)];
          const hideChance = 0.25 + nextRandom() * 0.5;
          clues = base.clues.map((row) => row.map((clue) => (nextRandom() < hideChance ? -1 : clue)));
        } else {
          clues = Array.from({ length: n }, () =>
            Array.from({ length: n }, () => (nextRandom() < 0.25 ? -1 : Math.floor(nextRandom() * 5)))
          );
        }

        const expected = valid.filter(({ clues: solutionClues }) => matchesClues(clues, solutionClues)).length;
        const result = checkUniqueness(clues);
        const expectedStatus = expected === 0 ? "none" : expected === 1 ? "unique" : "multiple";
        expect(result.status, JSON.stringify(clues)).toBe(expectedStatus);
        observed.add(result.status);

        if (result.status === "unique") {
          expect(isValidGrid(result.solution)).toBe(true);
          expect(matchesClues(clues, cluesForGrid(result.solution))).toBe(true);
        } else if (result.status === "multiple") {
          expect(result.solutions[0]).not.toEqual(result.solutions[1]);
          for (const solution of result.solutions) {
            expect(isValidGrid(solution)).toBe(true);
            expect(matchesClues(clues, cluesForGrid(solution))).toBe(true);
          }
        }
      }
    }

    expect(observed).toEqual(new Set(["none", "unique", "multiple"]));
  });
});
