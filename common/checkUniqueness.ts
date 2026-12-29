import Logic from "logic-solver";

export type Clues = number[][]; // N x N, negative = no clue
export type Grid = boolean[][]; // N x N, true = inside
export type Result =
  | { status: "none" }
  | { status: "unique"; solution: Grid }
  | { status: "multiple"; solutions: [Grid, Grid] };

type Cell = [number, number];

const DIRS: readonly Cell[] = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
];

/**
 * Checks how many valid Slitherlink grids satisfy the given clues.
 *
 * The grid is modelled as inside/outside squares surrounded by a ring of
 * outside squares. A valid grid is one non-empty connected inside area,
 * connected outside (including the ring), with no 2x2 checkerboard.
 */
export function checkUniqueness(clues: Clues): Result {
  const n = clues.length;
  const size = n + 2; // one ring of outside squares
  const solver = new Logic.Solver();
  const v = (r: number, c: number): string => `x${r}_${c}`;
  const lit = (r: number, c: number, value: boolean) => (value ? v(r, c) : Logic.not(v(r, c)));
  const all: Cell[] = [];
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      all.push([r, c]);
    }
  }

  // 1. The ring is outside, and at least one square is inside.
  for (const [r, c] of all) {
    if (r === 0 || c === 0 || r === size - 1 || c === size - 1) solver.forbid(v(r, c));
  }
  solver.require(Logic.or(all.map(([r, c]) => v(r, c))));

  // 2. No diagonal touching: forbid both 2x2 checkerboards.
  for (let r = 0; r + 1 < size; r++) {
    for (let c = 0; c + 1 < size; c++) {
      for (const d of [true, false]) {
        solver.require(
          Logic.or([lit(r, c, !d), lit(r + 1, c + 1, !d), lit(r, c + 1, d), lit(r + 1, c, d)])
        );
      }
    }
  }

  // 3. Clues: rule out each of the 32 patterns with the wrong count.
  for (let r = 1; r <= n; r++) {
    for (let c = 1; c <= n; c++) {
      const clue = clues[r - 1][c - 1];
      if (clue < 0) continue;
      const cells: Cell[] = [[r, c], ...DIRS.map(([a, b]): Cell => [r + a, c + b])];
      for (let mask = 0; mask < 32; mask++) {
        const bits = cells.map((_, i) => ((mask >> i) & 1) === 1);
        const changes = bits.slice(1).filter((b) => b !== bits[0]).length;
        if (changes !== clue) {
          solver.require(Logic.or(cells.map(([y, x], i) => lit(y, x, !bits[i]))));
        }
      }
    }
  }

  // Connected areas of equal value.
  const components = (g: Grid, value: boolean): Cell[][] => {
    const seen = new Set<string>();
    const result: Cell[][] = [];
    for (const [r, c] of all) {
      if (g[r][c] !== value || seen.has(v(r, c))) continue;
      seen.add(v(r, c));
      const comp: Cell[] = [[r, c]];
      for (let i = 0; i < comp.length; i++) {
        for (const [a, b] of DIRS) {
          const y = comp[i][0] + a;
          const x = comp[i][1] + b;
          if (g[y]?.[x] === value && !seen.has(v(y, x))) {
            seen.add(v(y, x));
            comp.push([y, x]);
          }
        }
      }
      result.push(comp);
    }
    return result;
  };

  // Solve, adding connectivity clauses only when a model breaks the rule.
  const nextSolution = (): Grid | null => {
    for (let s = solver.solve(); s; s = solver.solve()) {
      const on = new Set(s.getTrueVars());
      const g: Grid = Array.from({ length: size }, (_row, r) =>
        Array.from({ length: size }, (_col, c) => on.has(v(r, c)))
      );
      let valid = true;
      for (const value of [true, false]) {
        const comps = components(g, value);
        if (comps.length < 2) continue;
        valid = false;
        comps.forEach((comp, i) => {
          const [ar, ac] = comp[0];
          const [br, bc] = comps[(i + 1) % comps.length][0];
          const border = new Map<string, Cell>();
          for (const [r, c] of comp) {
            for (const [a, b] of DIRS) {
              const y = r + a;
              const x = c + b;
              if (g[y]?.[x] === !value) border.set(v(y, x), [y, x]);
            }
          }
          // If a and b both have this value, the area around a must grow.
          solver.require(
            Logic.or([
              lit(ar, ac, !value),
              lit(br, bc, !value),
              ...[...border.values()].map(([y, x]) => lit(y, x, value)),
            ])
          );
        });
      }
      if (valid) return g;
    }
    return null;
  };

  const strip = (g: Grid): Grid => g.slice(1, -1).map((row) => row.slice(1, -1));

  const first = nextSolution();
  if (!first) return { status: "none" };

  // Forbid the first solution and search again.
  solver.require(Logic.or(all.map(([r, c]) => lit(r, c, !first[r][c]))));
  const second = nextSolution();
  return second
    ? { status: "multiple", solutions: [strip(first), strip(second)] }
    : { status: "unique", solution: strip(first) };
}

export { checkUniqueness as check };
