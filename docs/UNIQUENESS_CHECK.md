# Slitherlink uniqueness checker in TypeScript

## Input and output

The input is an N×N matrix of clues, with `-1` for no clue. The output is `none`, `unique` (with the solution) or `multiple` (with two solutions).

## Representation: squares or edges?

A solution can be stored as inside/outside squares or as on/off edges. An edge is on exactly when the squares on its two sides differ.

|                        | Squares                                    | Edges                      |
| ---------------------- | ------------------------------------------ | -------------------------- |
| Variables              | N²                                         | 2N(N+1)                    |
| Shape rule             | No 2×2 checkerboard                        | Every dot has 0 or 2 edges |
| Clue rule              | Count neighbors that differ                | Count edges that are on    |
| One loop               | Inside connected **and** outside connected | Edges connected            |
| Human-style deductions | Less direct                                | Natural                    |

**Use squares for this checker.** It matches your generator, has fewer variables and keeps the shape rule simple. Edges are the better choice if you later want to grade difficulty by human solving techniques. I have not benchmarked one against the other.

## Rules for a valid grid

Surround the grid with one ring of outside squares, giving (N+2)×(N+2). Then:

1. At least one square is inside.
2. No 2×2 block is a checkerboard. Diagonal squares may share an inside or outside neighbor, but may not touch only at a corner.
3. All inside squares are connected horizontally or vertically.
4. All outside squares, including the ring, are connected too. Without this, an inside area with a hole would give two loops.

A clue is the number of the square's four neighbors whose value differs from its own.

## Algorithm

1. Create one boolean variable per square and force the ring to false.
2. Add the checkerboard and clue rules as SAT clauses. A clue involves 5 squares, so test all 32 patterns and forbid the wrong ones.
3. Solve. If an area is split, take square `a` in one part and `b` in another. Add: "if `a` and `b` both keep this value, some square bordering `a`'s part must take it too." Solve again.
4. When a valid grid is found, forbid exactly that grid.
5. Search once more. No second grid means the puzzle is unique.

The connectivity clauses never remove a valid grid, so they can stay for the second search.

## Setup

```bash
npm install logic-solver
npm install --save-dev tsx typescript
```

`logic-solver` is MiniSat compiled to JavaScript. Add a type declaration, `logic-solver.d.ts`:

```ts
declare module "logic-solver" {
  type Term = string | object;
  interface Solution {
    getTrueVars(): string[];
  }
  class Solver {
    require(t: Term): void;
    forbid(t: Term): void;
    solve(): Solution | null;
  }
  function or(terms: Term[]): object;
  function not(t: Term): Term;
  const _default: { Solver: typeof Solver; or: typeof or; not: typeof not };
  export default _default;
}
```

## checker.ts

```ts
import Logic from "logic-solver";

export type Clues = number[][]; // N x N, -1 = no clue
export type Grid = boolean[][]; // N x N, true = inside
export type Result =
  | { status: "none" }
  | { status: "unique"; solution: Grid }
  | { status: "multiple"; solutions: [Grid, Grid] };

type Cell = [number, number];
const DIRS: Cell[] = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
];

export function check(clues: Clues): Result {
  const n = clues.length;
  const size = n + 2; // one ring of outside squares
  const solver = new Logic.Solver();
  const v = (r: number, c: number) => `x${r}_${c}`;
  const lit = (r: number, c: number, value: boolean) => (value ? v(r, c) : Logic.not(v(r, c)));
  const all: Cell[] = [];
  for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) all.push([r, c]);

  // 1. The ring is outside, and at least one square is inside.
  for (const [r, c] of all) if (r === 0 || c === 0 || r === size - 1 || c === size - 1) solver.forbid(v(r, c));
  solver.require(Logic.or(all.map(([r, c]) => v(r, c))));

  // 2. No diagonal touching: forbid both 2x2 checkerboards.
  for (let r = 0; r + 1 < size; r++)
    for (let c = 0; c + 1 < size; c++)
      for (const d of [true, false])
        solver.require(Logic.or([lit(r, c, !d), lit(r + 1, c + 1, !d), lit(r, c + 1, d), lit(r + 1, c, d)]));

  // 3. Clues: rule out each of the 32 patterns with the wrong count.
  for (let r = 1; r <= n; r++)
    for (let c = 1; c <= n; c++) {
      const clue = clues[r - 1][c - 1];
      if (clue === -1) continue;
      const cells: Cell[] = [[r, c], ...DIRS.map(([a, b]): Cell => [r + a, c + b])];
      for (let mask = 0; mask < 32; mask++) {
        const bits = cells.map((_, i) => ((mask >> i) & 1) === 1);
        const changes = bits.slice(1).filter((b) => b !== bits[0]).length;
        if (changes !== clue) solver.require(Logic.or(cells.map(([y, x], i) => lit(y, x, !bits[i]))));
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
      for (let i = 0; i < comp.length; i++)
        for (const [a, b] of DIRS) {
          const y = comp[i][0] + a,
            x = comp[i][1] + b;
          if (g[y]?.[x] === value && !seen.has(v(y, x))) {
            seen.add(v(y, x));
            comp.push([y, x]);
          }
        }
      result.push(comp);
    }
    return result;
  };

  // 4. Solve, adding connectivity clauses only when a model breaks the rule.
  const nextSolution = (): Grid | null => {
    for (let s = solver.solve(); s; s = solver.solve()) {
      const on = new Set(s.getTrueVars());
      const g: Grid = Array.from({ length: size }, (_, r) => Array.from({ length: size }, (_, c) => on.has(v(r, c))));
      let valid = true;
      for (const value of [true, false]) {
        const comps = components(g, value);
        if (comps.length < 2) continue;
        valid = false;
        comps.forEach((comp, i) => {
          const [ar, ac] = comp[0];
          const [br, bc] = comps[(i + 1) % comps.length][0];
          const border = new Map<string, Cell>();
          for (const [r, c] of comp)
            for (const [a, b] of DIRS) {
              const y = r + a,
                x = c + b;
              if (g[y]?.[x] === !value) border.set(v(y, x), [y, x]);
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

  const strip = (g: Grid) => g.slice(1, -1).map((row) => row.slice(1, -1));

  const first = nextSolution();
  if (!first) return { status: "none" };
  // 5. Forbid the first solution and search again.
  solver.require(Logic.or(all.map(([r, c]) => lit(r, c, !first[r][c]))));
  const second = nextSolution();
  return second
    ? { status: "multiple", solutions: [strip(first), strip(second)] }
    : { status: "unique", solution: strip(first) };
}
```

## Usage

```ts
import { check } from "./checker";

const result = check([
  [4, -1],
  [-1, -1],
]);
console.log(result.status);
```

## Testing

Compare `check` with a brute-force solver that tries all 2^(N²) grids for N ≤ 4. Include random clue sets with no solution, one solution and several.
