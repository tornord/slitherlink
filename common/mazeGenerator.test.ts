import { mazeGenerator } from ".";

const MAZE_42_SNUG = [
  ".#....",
  ".##.#.",
  "....##",
  "#.#.#.",
  "#.#.#.",
  "..#...",
].join("\n");

const MAZE_42_PLAIN = [
  "...##.",
  "##....",
  ".###.#",
  ".##..#",
  "....##",
  ".##...",
].join("\n");

describe("mazeGenerator", () => {
  it("generates the documented maze for seed maze42 with snug enabled", () => {
    expect(mazeGenerator(6, 6, "maze42")).toBe(MAZE_42_SNUG);
    expect(mazeGenerator(6, 6, "maze42", true)).toBe(MAZE_42_SNUG);
  });

  it("generates the documented maze for seed maze42 with snug disabled", () => {
    expect(mazeGenerator(6, 6, "maze42", false)).toBe(MAZE_42_PLAIN);
  });

  it("returns the same maze for the same arguments", () => {
    expect(mazeGenerator(12, 8, "repeat-me")).toBe(mazeGenerator(12, 8, "repeat-me"));
    expect(mazeGenerator(12, 8, "repeat-me", false)).toBe(mazeGenerator(12, 8, "repeat-me", false));
  });

  it("returns a maze of the requested size containing only walls and paths", () => {
    for (const snug of [true, false]) {
      const maze = mazeGenerator(9, 7, "shape", snug);
      const rows = maze.split("\n");

      expect(rows).toHaveLength(7);
      for (const row of rows) {
        expect(row).toHaveLength(9);
        expect(row).toMatch(/^[.#]+$/);
      }
    }
  });

  it("returns different mazes for different seeds", () => {
    expect(mazeGenerator(10, 10, "seedA")).not.toBe(mazeGenerator(10, 10, "seedB"));
  });

  it("supports small grids", () => {
    expect(mazeGenerator(1, 1, "tiny")).toBe(".");
    expect(mazeGenerator(2, 2, "tiny")).toBe("..\n.#");
  });
});
