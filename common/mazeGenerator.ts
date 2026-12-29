export const PATH_CHAR = ".";
export const WALL_CHAR = "#";

export type MazeCell = typeof PATH_CHAR | typeof WALL_CHAR;
type Point = readonly [x: number, y: number];
type Direction = readonly [dx: number, dy: number];
type StackEntry = readonly [x: number, y: number, parentX: number, parentY: number];

/**
 * Generates a maze by a seeded random walk with backtracking.
 *
 * The grid starts filled with WALL_CHAR. A walk begins at a random interior cell and
 * moves one square up, down, left or right. A new cell may only be carved if it
 * is still a wall and touches no other path cell, orthogonally or diagonally;
 * the only exceptions are the cell the walk came from and that cell's parent
 * (so corners can turn). A walk ends when it reaches the border or is trapped,
 * then the generator steps back to the last cell with a valid move and continues
 * from there. Border end-cells are revisited at the end so paths can continue
 * along the border. Generation stops when no cell can be extended.
 *
 * The same arguments always produce the same maze.
 *
 * @param width - Number of columns (cells).
 * @param height - Number of rows (cells).
 * @param seed - Seed string for the pseudo-random generator.
 * @param snug - If true, among valid moves prefer the cell with the most path
 *   cells exactly 2 squares away, which keeps walls 1 wide and avoids 2x2
 *   blocks of WALL_CHAR (a heuristic, not a guarantee). If false, pick
 *   uniformly at random among valid moves.
 * @returns The maze as lines joined by "\n", with WALL_CHAR for walls and
 *   PATH_CHAR for paths.
 *
 * @example
 * mazeGenerator(6, 6, "maze42");
 * // ".#....\n.##.#.\n....##\n#.#.#.\n#.#.#.\n..#..."
 *
 * @example
 * mazeGenerator(6, 6, "maze42", false); // plain random walk
 * // "...##.\n##....\n.###.#\n.##..#\n....##\n.##..."
 */
export function mazeGenerator(width: number, height: number, seed: string, snug = true): string {
  // Seeded PRNG: string hash -> mulberry32
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) {
    h = Math.imul(h ^ seed.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  let s = h >>> 0;
  const rand = (): number => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  const grid: MazeCell[][] = Array.from({ length: height }, () => Array<MazeCell>(width).fill(WALL_CHAR));
  const directions: readonly Direction[] = [
    [0, -1],
    [1, 0],
    [0, 1],
    [-1, 0],
  ]; // moves: no diagonals
  const inBounds = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < width && y < height;
  const isBorder = (x: number, y: number): boolean => x === 0 || y === 0 || x === width - 1 || y === height - 1;

  // New cell must be wall and touch no path cell, even diagonally,
  // except the cell we came from (px,py) and its own parent (gx,gy).
  const canStep = (x: number, y: number, px: number, py: number, gx: number, gy: number): boolean => {
    if (!inBounds(x, y) || grid[y][x] !== WALL_CHAR) return false;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx;
        const ny = y + dy;
        if ((dx === 0 && dy === 0) || !inBounds(nx, ny)) continue;
        if ((nx === px && ny === py) || (nx === gx && ny === gy)) continue;
        if (grid[ny][nx] === PATH_CHAR) return false;
      }
    }
    return true;
  };

  // Random start (interior if possible, since a border cell is an endpoint)
  const sx = width > 2 ? 1 + Math.floor(rand() * (width - 2)) : Math.floor(rand() * width);
  const sy = height > 2 ? 1 + Math.floor(rand() * (height - 2)) : Math.floor(rand() * height);
  grid[sy][sx] = PATH_CHAR;

  // Stack entries: [x, y, parentX, parentY]
  const stack: StackEntry[] = [[sx, sy, -1, -1]];
  const stopped = new Set<string>(); // border cells already used as an endpoint
  const pending: StackEntry[] = []; // border endpoints to continue from later

  // Steering: prefer the cell with the most path cells exactly 2 squares away,
  // so walls between paths stay 1 wide instead of forming 2x2 blocks.
  const score = ([cx, cy]: Point): number => {
    let n = 0;
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        if (
          Math.max(Math.abs(dx), Math.abs(dy)) === 2 &&
          inBounds(cx + dx, cy + dy) &&
          grid[cy + dy][cx + dx] === PATH_CHAR
        ) {
          n++;
        }
      }
    }
    return n;
  };

  while (stack.length > 0 || pending.length > 0) {
    if (stack.length === 0) {
      const endpoint = pending.shift();
      if (endpoint === undefined) break;
      stack.push(endpoint);
      continue;
    }
    const current = stack[stack.length - 1];
    const [x, y, px, py] = current;
    const key = `${x},${y}`;
    if (isBorder(x, y) && !stopped.has(key)) {
      stopped.add(key);
      stack.pop();
      pending.push(current); // border reached: stop, step back
      continue;
    }
    const options: Point[] = [];
    for (const [dx, dy] of directions) {
      const nx = x + dx;
      const ny = y + dy;
      if (canStep(nx, ny, x, y, px, py)) options.push([nx, ny]);
    }
    if (options.length === 0) {
      stack.pop();
      continue;
    } // trapped: step back

    let next: Point;
    if (snug) {
      next = options[0];
      let bestScore = score(next);
      let bestTieBreak = rand();
      for (let i = 1; i < options.length; i++) {
        const option = options[i];
        const optionScore = score(option);
        const tieBreak = rand();
        if (optionScore > bestScore || (optionScore === bestScore && tieBreak < bestTieBreak)) {
          next = option;
          bestScore = optionScore;
          bestTieBreak = tieBreak;
        }
      }
    } else {
      next = options[Math.floor(rand() * options.length)]; // plain random walk
    }
    const [nx, ny] = next;
    grid[ny][nx] = PATH_CHAR;
    stack.push([nx, ny, x, y]);
  }

  return grid.map((row) => row.join("")).join("\n");
}
